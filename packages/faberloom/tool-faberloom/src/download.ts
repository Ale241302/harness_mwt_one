/**
 * Fetch one sender-supplied mail link for `faberloom_mail_download`.
 *
 * A mail body is untrusted input, so the address is never handed to a fetch
 * client that resolves and connects on its own: the host is resolved here, every
 * address is checked against the private, loopback, link-local, multicast and
 * reserved ranges, and the connection is pinned to the checked address with the
 * original `Host` and TLS server name. A redirect repeats the whole check.
 *
 * The body is bounded while it streams, so a server that never ends or a
 * `content-length` that lies cannot exhaust the process.
 *
 * @module @deepseek-ai/dsh-tool-faberloom/download
 */

import { writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { IncomingHttpHeaders } from 'node:http'
import type { Readable } from 'node:stream'
import {
  isBlockedAddress,
  pinnedRequest,
  publicAddress,
  readLimited,
  type ResolvedAddress,
} from '@deepseek-ai/dsh-faberloom-connections/src/egress-address.ts'

// Re-exported so this module's consumers and tests keep one import path; the
// table and the resolve-every-answer rule live in the shared egress guard.
export { isBlockedAddress, publicAddress, readLimited, type ResolvedAddress }

/** Largest body one mail link may write, in bytes. */
export const MAIL_DOWNLOAD_MAX_BYTES = 20 * 1024 * 1024

/** Whole-operation bound, redirects included. */
export const MAIL_DOWNLOAD_TIMEOUT_MS = 30_000

/** Redirects followed before the chain is refused. */
export const MAIL_DOWNLOAD_MAX_REDIRECTS = 5

/** User agent a browser-like download uses; some CDNs answer 403 without one. */
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

/** A response head, before its body is read. */
export interface DownloadResponse {
  /** HTTP status. */
  readonly status: number
  /** Response headers. */
  readonly headers: IncomingHttpHeaders
  /** Body stream, bounded by the caller. */
  readonly body: Readable
}

/** Network seams a test replaces; production uses the real resolver and HTTP client. */
export interface DownloadDeps {
  /** Resolve a hostname to every address it answers with. */
  readonly resolve: (hostname: string) => Promise<readonly ResolvedAddress[]>
  /** Open one request pinned to a checked address. */
  readonly send: (url: URL, address: ResolvedAddress, signal: AbortSignal) => Promise<DownloadResponse>
}

/** Parse an absolute http(s) address or refuse it. */
function httpUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw new Error('faberloom: the link is not a URL')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('faberloom: only http(s) links can be downloaded')
  }
  return url
}

/** Open one request whose socket goes to the checked address, not to a fresh DNS answer. */
function sendPinned(url: URL, address: ResolvedAddress, signal: AbortSignal): Promise<DownloadResponse> {
  return pinnedRequest(url, address, {
    signal,
    headers: { accept: '*/*', 'user-agent': USER_AGENT },
  })
}

/** One header value as a string, or undefined. */
function header(headers: IncomingHttpHeaders, name: string): string | undefined {
  const value = headers[name]
  return Array.isArray(value) ? value[0] : value
}

/** A file name safe to join under the download folder. */
export function safeDownloadName(value: string): string {
  const name = basename(value.replace(/\\/gu, '/'))
    .replace(/[<>:"/\\|?*\u0000-\u001f]/gu, '_')
    .replace(/^\.+$/u, '')
    .trim()
  if (name.length === 0) return 'descarga'
  return name.length > 120 ? name.slice(0, 120) : name
}

/**
 * Write a download under a free name. `wx` refuses any existing entry, so a
 * pre-placed symlink in the folder can never be followed or overwritten.
 * @param dir - existing download folder.
 * @param name - sanitized file name.
 * @param bytes - body to write.
 * @returns the path written.
 */
export function writeUniqueFile(dir: string, name: string, bytes: Buffer): string {
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  for (let attempt = 1; attempt <= 100; attempt += 1) {
    const candidate = join(dir, attempt === 1 ? name : `${stem} (${String(attempt)})${extension}`)
    try {
      writeFileSync(candidate, bytes, { flag: 'wx' })
      return candidate
    } catch (error: unknown) {
      if (!(error instanceof Error) || (error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
  }
  throw new Error('faberloom: no free file name was available for the download')
}

/** The last path segment of a URL, decoded when possible. */
function nameFromUrl(href: string): string {
  try {
    return decodeURIComponent(new URL(href).pathname.split('/').filter(Boolean).pop() ?? '')
  } catch {
    return ''
  }
}

/**
 * Download one mail link under the public-address and size rules.
 * @param raw - absolute http(s) link from a message body.
 * @param deps - network seams; production resolves and sends for real.
 * @returns the bounded body, its media type, and the address that answered.
 */
export async function downloadMailLink(
  raw: string,
  deps: Partial<DownloadDeps> = {},
): Promise<{ bytes: Buffer; mediaType: string; finalUrl: string; name: string }> {
  const resolve = deps.resolve
  const send = deps.send ?? sendPinned
  let url = httpUrl(raw)
  for (let hop = 0; hop <= MAIL_DOWNLOAD_MAX_REDIRECTS; hop += 1) {
    const address = await publicAddress(url.hostname, resolve)
    const response = await send(url, address, AbortSignal.timeout(MAIL_DOWNLOAD_TIMEOUT_MS))
    if (response.status >= 300 && response.status < 400) {
      const location = header(response.headers, 'location')
      response.body.destroy()
      if (location === undefined) throw new Error('faberloom: the link redirects without a destination')
      url = httpUrl(new URL(location, url).href)
      continue
    }
    if (response.status < 200 || response.status >= 300) {
      response.body.destroy()
      throw new Error(`faberloom: the link answered HTTP ${String(response.status)}`)
    }
    const declared = Number(header(response.headers, 'content-length'))
    if (Number.isFinite(declared) && declared > MAIL_DOWNLOAD_MAX_BYTES) {
      response.body.destroy()
      throw new Error(`faberloom: the link answered more than ${String(MAIL_DOWNLOAD_MAX_BYTES)} bytes`)
    }
    const bytes = await readLimited(response.body, MAIL_DOWNLOAD_MAX_BYTES)
    const mediaType = (header(response.headers, 'content-type') ?? '').split(';')[0]?.trim().toLowerCase()
    return {
      bytes,
      mediaType: mediaType === undefined || mediaType.length === 0 ? 'application/octet-stream' : mediaType,
      finalUrl: url.href,
      name: safeDownloadName(nameFromUrl(url.href)),
    }
  }
  throw new Error('faberloom: the link redirects too many times')
}
