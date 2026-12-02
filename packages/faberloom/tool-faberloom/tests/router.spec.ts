import { createServer, type Server } from 'node:http'
import { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { apply, type Config } from '../src/index.ts'

/** One tools/call the fake MWT MCP received. */
interface MwtCall {
  readonly tenant: string
  readonly tool: string
}

/**
 * A minimal MCP Streamable HTTP server: initialize, initialized, tools/call.
 * Only `expediente_buscar` carries data, and only for tenant `ent2`.
 */
function fakeMwt(calls: MwtCall[]): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk: Buffer) => { body += chunk.toString('utf8') })
    req.on('end', () => {
      const message = JSON.parse(body) as { id?: number; method?: string; params?: { name?: string } }
      const tenant = String(req.headers['x-mwt-client-id'] ?? '')
      if (message.method === 'initialize') {
        res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 's1' })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { protocolVersion: '2024-11-05', capabilities: {}, serverInfo: { name: 'fake', version: '1' } } }))
        return
      }
      if (message.method === 'notifications/initialized') {
        res.writeHead(202)
        res.end()
        return
      }
      if (message.method === 'tools/call') {
        const tool = message.params?.name ?? ''
        calls.push({ tenant, tool })
        const data = tool === 'expediente_buscar' && tenant === 'ent2' ? [{ expediente: 'EXP-1' }] : []
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id, result: { content: [{ type: 'text', text: JSON.stringify(data) }] } }))
        return
      }
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ jsonrpc: '2.0', id: message.id ?? null, error: { code: -32601, message: 'unknown method' } }))
    })
  })
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo
      resolve({ server, url: `http://127.0.0.1:${String(address.port)}/mcp` })
    })
  })
}

const servers: Server[] = []

afterEach(() => {
  for (const server of servers.splice(0)) server.close()
})

interface CapturedTool {
  readonly name: string
  readonly execute: (args: never) => Promise<never>
  readonly output: { render: (args: never, value: never) => readonly { type: string; text?: string }[] }
}

/** Boot the product tools over a stub tool registry and capture the definitions. */
function harness(config: Config, services: Record<string, unknown> = {}, mailTools: readonly string[] = []): Map<string, CapturedTool> {
  const registered = new Map<string, CapturedTool>()
  const ctx = {
    tools: {
      register: (definition: CapturedTool) => {
        registered.set(definition.name, definition)
        return () => {}
      },
      schemas: () => mailTools.map(name => ({ name })),
    },
    get: (name: string) => services[name],
  }
  apply(ctx as never, config)
  return registered
}

const CONFIG: Omit<Config, 'mcpUrl'> = {
  ownerId: 'multi@muitowork.com',
  role: 'admin',
  companyId: 'ent1',
  companyIds: ['ent1', 'ent2'],
  readOnly: false,
  mcpGatewayKey: 'fake-key',
}

describe('faberloom multi-company router', () => {
  it('lists the user companies with the active one marked', async () => {
    const calls: MwtCall[] = []
    const fake = await fakeMwt(calls)
    servers.push(fake.server)
    const tools = harness({ ...CONFIG, mcpUrl: fake.url })
    const companies = tools.get('faberloom_companies')
    expect(companies).toBeDefined()
    const result = await companies!.execute({} as never) as unknown as { companies: { id: string; active: boolean }[] }
    expect(result.companies).toEqual([
      { id: 'ent1', active: true },
      { id: 'ent2', active: false },
    ])
  })

  it('calls one MWT tool against another company of the user', async () => {
    const calls: MwtCall[] = []
    const fake = await fakeMwt(calls)
    servers.push(fake.server)
    const tools = harness({ ...CONFIG, mcpUrl: fake.url })
    const call = tools.get('faberloom_mwt_call')
    expect(call).toBeDefined()
    const result = await call!.execute({ company: 'ent2', tool: 'expediente_buscar', arguments: { q: 'EXP' } } as never) as unknown as { company: string; result: unknown }
    expect(result.company).toBe('ent2')
    expect(result.result).toEqual([{ expediente: 'EXP-1' }])
    expect(calls).toEqual([{ tenant: 'ent2', tool: 'expediente_buscar' }])
  })

  it('refuses a company that does not belong to the user', async () => {
    const calls: MwtCall[] = []
    const fake = await fakeMwt(calls)
    servers.push(fake.server)
    const tools = harness({ ...CONFIG, mcpUrl: fake.url })
    const call = tools.get('faberloom_mwt_call')
    await expect(call!.execute({ company: 'ent3', tool: 'expediente_buscar' } as never)).rejects.toThrow('no es una empresa de este usuario')
    expect(calls).toHaveLength(0)
  })

  it('finds which company holds the data with one fan-out', async () => {
    const calls: MwtCall[] = []
    const fake = await fakeMwt(calls)
    servers.push(fake.server)
    const tools = harness({ ...CONFIG, mcpUrl: fake.url })
    const find = tools.get('faberloom_mwt_find')
    expect(find).toBeDefined()
    const result = await find!.execute({ tool: 'expediente_buscar', arguments: { q: 'EXP' } } as never) as unknown as {
      foundIn: string
      results: { company: string; found: boolean; data: unknown }[]
    }
    expect(result.foundIn).toBe('ent2')
    expect(result.results.map(entry => [entry.company, entry.found])).toEqual([['ent1', false], ['ent2', true]])
    expect(calls.map(call => call.tenant).sort()).toEqual(['ent1', 'ent2'])
  })

  it('reports when no company returns data', async () => {
    const calls: MwtCall[] = []
    const fake = await fakeMwt(calls)
    servers.push(fake.server)
    const tools = harness({ ...CONFIG, mcpUrl: fake.url })
    const find = tools.get('faberloom_mwt_find')
    const result = await find!.execute({ tool: 'otra_tool' } as never) as unknown as { foundIn: string }
    expect(result.foundIn).toBe('')
  })

  it('renders the routed payload, not a summary that hides it', async () => {
    const calls: MwtCall[] = []
    const fake = await fakeMwt(calls)
    servers.push(fake.server)
    const tools = harness({ ...CONFIG, mcpUrl: fake.url })

    const call = tools.get('faberloom_mwt_call')!
    const callResult = await call.execute({ company: 'ent2', tool: 'expediente_buscar' } as never)
    const callText = call.output.render({} as never, callResult)[0]?.text ?? ''
    expect(callText).toContain('EXP-1')

    const find = tools.get('faberloom_mwt_find')!
    const findResult = await find.execute({ tool: 'expediente_buscar' } as never)
    const findText = find.output.render({} as never, findResult)[0]?.text ?? ''
    expect(findText).toContain('ent2')
    expect(findText).toContain('EXP-1')
  })

  it('renders the mailbox envelopes with date, from, and subject', async () => {
    const inbound = {
      searchMailbox: async () => ({
        messages: [
          { uid: 12, messageId: '<a@b>', from: 'cliente@eguisa.example', subject: 'Orden de compra 4711', date: 'Tue, 18 Sep 2026 10:00:00 +0000' },
        ],
        connectionId: 'conn-1',
        complete: true,
        scanned: 1,
        total: 1,
        matched: 1,
      }),
    }
    const tools = harness({ ...CONFIG, mcpUrl: 'http://127.0.0.1:1/mcp' }, { faberloomInbound: inbound })
    const search = tools.get('faberloom_mail_search')
    expect(search).toBeDefined()
    const result = await search!.execute({ query: 'compra' } as never)
    const text = search!.output.render({} as never, result)[0]?.text ?? ''
    expect(text).toContain('cliente@eguisa.example')
    expect(text).toContain('Orden de compra 4711')
    expect(text).toContain('18 Sep 2026')
    expect((result as { messages: { connectionId: string }[] }).messages[0]?.connectionId).toBe('conn-1')
  })

  it('warns when the search only covered a window of the mailbox', async () => {
    const inbound = {
      searchMailbox: async () => ({
        messages: [],
        connectionId: 'conn-1',
        complete: false,
        scanned: 200,
        total: 1500,
        matched: 0,
      }),
    }
    const tools = harness({ ...CONFIG, mcpUrl: 'http://127.0.0.1:1/mcp' }, { faberloomInbound: inbound })
    const search = tools.get('faberloom_mail_search')
    const result = await search!.execute({ query: 'factura' } as never)
    const text = search!.output.render({} as never, result)[0]?.text ?? ''
    expect(text).toContain('200 de 1500')
    expect(text).toContain('más antiguas')
  })

  it('names the connected mail MCP when the account has no IMAP', async () => {
    const inbound = {
      searchMailbox: async () => { throw new Error('faberloom: no hay un buzón IMAP configurado; añádelo en Conexiones') },
    }
    const tools = harness(
      { ...CONFIG, mcpUrl: 'http://127.0.0.1:1/mcp' },
      { faberloomInbound: inbound },
      ['mcp__Hostinger-email__messages_search', 'mcp__Hostinger-email__folders_list'],
    )
    const search = tools.get('faberloom_mail_search')
    await expect(search!.execute({ query: 'allan' } as never)).rejects.toThrow(
      /vive en el MCP "Hostinger-email": usá mcp__Hostinger-email__folders_list, mcp__Hostinger-email__messages_search/,
    )
  })

  it('asks for a mail connection when no IMAP and no mail MCP exist', async () => {
    const inbound = {
      searchMailbox: async () => { throw new Error('faberloom: no hay un buzón IMAP configurado; añádelo en Conexiones') },
    }
    const tools = harness({ ...CONFIG, mcpUrl: 'http://127.0.0.1:1/mcp' }, { faberloomInbound: inbound })
    const search = tools.get('faberloom_mail_search')
    await expect(search!.execute({ query: 'allan' } as never)).rejects.toThrow(/no tiene un MCP de correo conectado/)
  })
})
