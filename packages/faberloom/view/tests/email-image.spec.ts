/**
 * Inline mail images: the address is untrusted, so the host is resolved and
 * every answer checked before any connection, and the socket is pinned to the
 * checked address. A public host that resolves to loopback is refused, a private
 * literal is refused without resolving, and a redirect repeats the check.
 */
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FaberLoomViewService } from '../src/index.ts'
import { fetchEmailImage, type EmailImageDeps, type EmailImageResult } from '../src/email-image.ts'
import {
  publicAddress,
  type PinnedResponse,
  type ResolvedAddress,
} from '@deepseek-ai/dsh-faberloom-connections/src/egress-address.ts'

const OWNER = 'owner@muitowork.com'

/** The address a public content host answers with. */
const PUBLIC = { address: '93.184.216.34', family: 4 }

/** The smallest context the service needs to resolve its owner identity. */
function service(): FaberLoomViewService {
  const ctx = {
    reflect: { provide: () => {} },
    effect: () => () => {},
    on: () => () => {},
    logger: { warn: vi.fn(), info: vi.fn() },
    get: () => undefined,
  } as never
  return new FaberLoomViewService(ctx, { ownerId: OWNER, role: 'admin', readOnly: false, anydoc: false })
}

/** One response head with a body made of the given chunks. */
function response(status: number, headers: Record<string, string>, chunks: readonly (readonly number[])[] = []): PinnedResponse {
  return { status, headers, body: Readable.from(chunks.map(chunk => Uint8Array.from(chunk))) }
}

/** The production resolver with a fixed DNS answer, so no test reaches a real resolver. */
function resolver(answer: readonly ResolvedAddress[] = [PUBLIC]): EmailImageDeps['resolve'] {
  return async hostname => publicAddress(hostname, async () => answer)
}

/** Seams that answer every host with one public address unless the test says otherwise. */
function deps(overrides: Partial<EmailImageDeps> = {}): EmailImageDeps {
  return { resolve: resolver(), send: async () => response(200, { 'content-type': 'image/png' }, [[1, 2, 3]]), ...overrides }
}

const servers: ReturnType<typeof createServer>[] = []

afterEach(() => {
  vi.restoreAllMocks()
  for (const server of servers.splice(0)) server.close()
})

describe('fetchEmailImage', () => {
  it('returns the bytes of a public host and sends the request to the checked address', async () => {
    const send = vi.fn(async (_url: URL, _address: ResolvedAddress, _signal: AbortSignal) => response(200, { 'content-type': 'image/png; charset=binary' }, [[1, 2, 3]]))
    const result = await fetchEmailImage('https://img.example/a.png', deps({ send }))
    expect(result).toEqual<EmailImageResult>({ mediaType: 'image/png', dataBase64: 'AQID' })
    expect(send.mock.calls[0]?.[0].href).toBe('https://img.example/a.png')
    expect(send.mock.calls[0]?.[1]).toEqual(PUBLIC)
    expect(send.mock.calls[0]?.[2]).toBeInstanceOf(AbortSignal)
  })

  it('refuses a public host that resolves to a private address and never connects', async () => {
    const send = vi.fn()
    await expect(fetchEmailImage('https://img.example/a.png', deps({
      resolve: resolver([{ address: '127.0.0.1', family: 4 }]),
      send,
    }))).rejects.toThrow('resolves to a private address')
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses a private literal without resolving it', async () => {
    const send = vi.fn()
    await expect(fetchEmailImage('https://127.0.0.1/a.png', deps({ send })))
      .rejects.toThrow('private address')
    await expect(fetchEmailImage('http://[::1]/a.png', deps({ send })))
      .rejects.toThrow('private address')
    expect(send).not.toHaveBeenCalled()
  })

  it('repeats the whole check on a redirect and refuses a private target', async () => {
    const send = vi.fn(async () => response(302, { location: 'http://10.0.0.5/a.png' }))
    await expect(fetchEmailImage('https://img.example/a.png', deps({ send })))
      .rejects.toThrow('private address')
    expect(send).toHaveBeenCalledOnce()
  })

  it('follows a public redirect and reports a chain that never ends', async () => {
    const redirecting = vi.fn(async () => response(302, { location: '/again.png' }))
    await expect(fetchEmailImage('https://img.example/a.png', deps({ send: redirecting })))
      .rejects.toThrow('redirects too many times')
    expect(redirecting).toHaveBeenCalledTimes(6)

    const send = vi.fn(async (url: URL) => url.pathname.endsWith('/final.png')
      ? response(200, { 'content-type': 'image/gif' }, [[9]])
      : response(307, { location: '/final.png' }))
    await expect(fetchEmailImage('https://img.example/a.png', deps({ send })))
      .resolves.toMatchObject({ mediaType: 'image/gif', dataBase64: 'CQ==' })
  })

  it('refuses a redirect without a destination, a non-image, an empty body, and an error status', async () => {
    await expect(fetchEmailImage('https://img.example/a.png', deps({ send: async () => response(301, {}) })))
      .rejects.toThrow('redirected without a destination')

    await expect(fetchEmailImage('https://img.example/a.png', deps({
      send: async () => response(200, { 'content-type': 'text/html' }, [[1]]),
    }))).rejects.toThrow('not an image')

    await expect(fetchEmailImage('https://img.example/a.png', deps({
      send: async () => response(200, { 'content-type': 'image/png' }),
    }))).rejects.toThrow('empty or larger')

    await expect(fetchEmailImage('https://img.example/missing.png', deps({
      send: async () => response(404, { 'content-type': 'image/png' }),
    }))).rejects.toThrow('answered 404')

    await expect(fetchEmailImage('https://img.example/a.png', deps({
      send: async () => response(200, { 'content-type': 'image/png', 'content-length': String(5_000_000) }),
    }))).rejects.toThrow('empty or larger')
  })

  it('connects to the checked address, not to a fresh DNS answer', async () => {
    // The URL names a host that does not resolve here; only the pinned address
    // can reach the local server, so a client that resolved again would fail.
    const server = createServer((_request, reply) => {
      reply.writeHead(200, { 'content-type': 'image/png' })
      reply.end(Uint8Array.from([7, 8]))
    })
    servers.push(server)
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (address === null || typeof address === 'string') throw new Error('the test server has no port')
    const result = await fetchEmailImage(`http://pin.example:${String(address.port)}/a.png`, {
      resolve: async () => ({ address: '127.0.0.1', family: 4 }),
    })
    expect(result).toEqual({ mediaType: 'image/png', dataBase64: 'Bwg=' })
  })
})

describe('emailImage remote', () => {
  it('refuses before any network call when the address is not an image URL', async () => {
    const view = service()
    await expect(view.emailImage('no-es-una-url')).rejects.toThrow('not a URL')
    await expect(view.emailImage('ftp://img.example/a.png')).rejects.toThrow('only http and https')
  })
})
