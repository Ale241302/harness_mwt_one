/**
 * The address guard every sender-supplied link passes before this deployment
 * connects to it: the one table of loopback, private, link-local, CGNAT,
 * multicast, and reserved ranges, the resolve-every-answer check, the pinned
 * request whose socket goes to the checked address, and the streaming body
 * bound.
 *
 * Two consumers act on someone else's behalf and share this module: the mail
 * reader in `dsh-faberloom-view` (`emailImage`, which paints an inline image)
 * and the model tool in `dsh-tool-faberloom` (`faberloom_mail_download`, which
 * saves a link). Keeping the table here is what stops the two checks from
 * drifting apart. The host allow/deny policy for configured connections lives in
 * `egress.ts`; this module answers a different question — where the resolved
 * address actually is.
 * @module @deepseek-ai/dsh-faberloom-connections/src/egress-address
 */

import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { lookup as dnsLookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import type { IncomingHttpHeaders } from 'node:http'
import type { Readable } from 'node:stream'

/** Addresses that must never be reached on behalf of a sender-supplied link. */
const BLOCKED = new BlockList()
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  BLOCKED.addSubnet(network, prefix, 'ipv4')
}
for (const [network, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  BLOCKED.addSubnet(network, prefix, 'ipv6')
}

/** One address the resolver answered with. */
export interface ResolvedAddress {
  /** Literal IPv4 or IPv6 address. */
  readonly address: string
  /** IP family, as `dns.lookup` reports it. */
  readonly family: number
}

/** A response head, before its body is read. */
export interface PinnedResponse {
  /** HTTP status. */
  readonly status: number
  /** Response headers. */
  readonly headers: IncomingHttpHeaders
  /** Body stream, bounded by the caller. */
  readonly body: Readable
}

/** Whether an address literal belongs to a range a sender-supplied link may not reach. */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 0) return true
  if (family === 6) {
    // An IPv4-mapped literal inherits the IPv4 verdict; Node's BlockList would
    // match the whole mapped range against every IPv4 address.
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/iu.exec(address)
    if (mapped?.[1] !== undefined) return isBlockedAddress(mapped[1])
    return BLOCKED.check(address, 'ipv6')
  }
  return BLOCKED.check(address, 'ipv4')
}

/**
 * Resolve a host once and refuse the request when any answer is private.
 * Checking every answer, not only the first, keeps a DNS answer set from hiding
 * a loopback entry behind a public one. An address literal is checked without
 * being resolved.
 * @param hostname - host to resolve.
 * @param resolve - resolver seam; production uses the system resolver.
 * @returns the checked address the connection is pinned to.
 * @throws when the host is a blocked literal, does not resolve, or answers with any blocked address.
 */
export async function publicAddress(
  hostname: string,
  resolve: (hostname: string) => Promise<readonly ResolvedAddress[]> = hostname => dnsLookup(hostname, { all: true, order: 'verbatim' }),
): Promise<ResolvedAddress> {
  // A WHATWG URL keeps the brackets of an IPv6 literal; `isIP` does not.
  const host = hostname.replace(/^\[|\]$/gu, '')
  if (isIP(host) !== 0) {
    if (isBlockedAddress(host)) throw new Error('faberloom: the address points at a private address')
    return { address: host, family: isIP(host) }
  }
  const answers = await resolve(hostname)
  if (answers.length === 0) throw new Error('faberloom: the address host did not resolve')
  for (const answer of answers) {
    if (isBlockedAddress(answer.address)) throw new Error('faberloom: the address host resolves to a private address')
  }
  const first = answers[0]
  if (first === undefined) throw new Error('faberloom: the address host did not resolve')
  return first
}

/**
 * Open one request whose socket goes to the checked address, not to a fresh DNS
 * answer. The URL still supplies `Host` and the TLS server name.
 * @param url - absolute http(s) address.
 * @param address - the address {@link publicAddress} approved.
 * @param options - method, headers, and the abort signal bounding the request.
 * @returns the response head and body stream.
 */
export function pinnedRequest(
  url: URL,
  address: ResolvedAddress,
  options: { readonly method?: string; readonly headers: Record<string, string>; readonly signal: AbortSignal },
): Promise<PinnedResponse> {
  return new Promise((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const request = send(url, {
      method: options.method ?? 'GET',
      signal: options.signal,
      headers: options.headers,
      lookup: (_hostname, options, callback) => {
        // Node's happy-eyeballs resolver asks for every address at once; a
        // single address answer would be read as an empty list.
        if ((options as { readonly all?: boolean }).all === true) {
          callback(null, [{ address: address.address, family: address.family }], address.family)
          return
        }
        callback(null, address.address, address.family)
      },
    }, (response) => {
      resolve({ status: response.statusCode ?? 0, headers: response.headers, body: response })
    })
    request.on('error', reject)
    request.end()
  })
}

/**
 * Read a body, refusing the moment it passes the bound.
 * @param body - response stream.
 * @param max - largest accepted byte count.
 * @returns the complete body.
 * @throws when the body exceeds `max` bytes.
 */
export async function readLimited(body: Readable, max: number): Promise<Buffer> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of body) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
    total += bytes.length
    if (total > max) {
      body.destroy()
      throw new Error(`faberloom: the address answered more than ${String(max)} bytes`)
    }
    chunks.push(bytes)
  }
  return Buffer.concat(chunks, total)
}
