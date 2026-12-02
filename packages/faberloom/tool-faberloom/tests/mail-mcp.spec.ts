import { describe, expect, it } from 'vitest'
import { mailMcpFallback, mailMcpServers } from '../src/mail-mcp.ts'

describe('mail MCP detection', () => {
  it('ignores names outside the mcp namespace and tools that are not mail', () => {
    expect(mailMcpServers(['skills', 'mcp__hostinger__webhooks_list', 'mcp__hostinger__messages_search'])).toEqual([
      { server: 'hostinger', tools: ['mcp__hostinger__messages_search'] },
    ])
  })

  it('ignores a name that carries no server separator', () => {
    expect(mailMcpServers(['mcp__messages_search'])).toEqual([])
  })

  it('groups several mail tools under their server, sorted', () => {
    expect(mailMcpServers([
      'mcp__Hostinger-email__messages_search',
      'mcp__Hostinger-email__folders_list',
      'mcp__Hostinger-email__webhooks_list',
    ])).toEqual([{
      server: 'Hostinger-email',
      tools: ['mcp__Hostinger-email__folders_list', 'mcp__Hostinger-email__messages_search'],
    }])
  })

  it('leaves other errors untouched', () => {
    expect(mailMcpFallback('faberloom: timeout', [])).toBeUndefined()
  })

  it('names the server and its tools when the mailbox lives in an MCP', () => {
    const message = mailMcpFallback('faberloom: no hay un buzón IMAP configurado', ['mcp__Hostinger-email__messages_search'])
    expect(message).toContain('vive en el MCP "Hostinger-email"')
    expect(message).toContain('mcp__Hostinger-email__messages_search')
    expect(message).toContain('no la reintentes')
  })

  it('asks for a connection when the account has no mail MCP', () => {
    const message = mailMcpFallback('faberloom: no hay un buzón IMAP configurado', [])
    expect(message).toContain('no tiene un MCP de correo conectado')
    expect(message).toContain('Conexiones')
  })
})
