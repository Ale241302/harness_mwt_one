/**
 * Fetch one inline image of a mail body for `emailImage`.
 *
 * The address comes from the sender's HTML, so it is never handed to a client
 * that resolves and connects on its own: the host is resolved through the shared
 * egress guard, every answer is checked against the blocked ranges, and the
 * socket is pinned to the checked address with the original `Host` and TLS
 * server name. A redirect repeats the whole check.
 *
 * The body is bounded while it streams and the whole chain runs under one
 * deadline, so a server that never ends cannot hold the reader.
 * @module @deepseek-ai/dsh-faberloom-view/src/email-image
 */

import {
  pinnedRequest,
  publicAddress,
  readLimited,
  type PinnedResponse,
  type ResolvedAddress,
} from '@deepseek-ai/dsh-faberloom-connections/src/egress-address.ts'

/** Largest image the mail reader inlines through the Host, in bytes. */
export const EMAIL_IMAGE_MAX_BYTES = 4_000_000

/** Milliseconds the Host waits for one remote image before giving up. */
export const EMAIL_IMAGE_TIMEOUT_MS = 8_000

/** Redirects followed before the chain is refused. */
export const EMAIL_IMAGE_MAX_REDIRECTS = 5

/** Network seams a test replaces; production uses the real resolver and HTTP client. */
export interface EmailImageDeps {
  /** Resolve the host to the checked address it answers with. */
  readonly resolve: (hostname: string) => Promise<ResolvedAddress>
  /** Open one request pinned to a checked address. */
  readonly send: (url: URL, address: ResolvedAddress, signal: AbortSignal) => Promise<PinnedResponse>
}

/** The bytes the reader paints and the type they declared. */
export interface EmailImageResult {
  /** Declared media type, always `image/*`. */
  readonly mediaType: string
  /** Image bytes, base64 encoded. */
  readonly dataBase64: string
}

/** One response header as a string, or undefined. */
function header(headers: PinnedResponse['headers'], name: string): string | undefined {
  const value = headers[name]
  return Array.isArray(value) ? value[0] : value
}

/** Parse an absolute http(s) image address or refuse it. */
function imageUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('faberloom: the image address is not a URL')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('faberloom: only http and https images are fetched')
  }
  return url
}

/** The browser-like headers an image fetch sends; some CDNs answer 403 without them. */
function imageHeaders(url: URL): Record<string, string> {
  return {
    accept: 'image/*',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
    referer: `${url.origin}/`,
  }
}

/**
 * Fetch one mail image under the public-address, type, and size rules.
 * @param source - absolute address the sender's HTML carried.
 * @param deps - network seams; production resolves and sends for real.
 * @returns the image bytes and their declared media type.
 */
export async function fetchEmailImage(source: string, deps: Partial<EmailImageDeps> = {}): Promise<EmailImageResult> {
  let url = imageUrl(source)
  const resolve = deps.resolve ?? (hostname => publicAddress(hostname))
  const send = deps.send ?? ((target, address, signal) => pinnedRequest(target, address, { signal, headers: imageHeaders(target) }))
  const deadline = Date.now() + EMAIL_IMAGE_TIMEOUT_MS
  for (let hop = 0; hop <= EMAIL_IMAGE_MAX_REDIRECTS; hop += 1) {
    const address = await resolve(url.hostname)
    const response = await send(url, address, AbortSignal.timeout(Math.max(1, deadline - Date.now())))
    if (response.status >= 300 && response.status < 400) {
      const target = header(response.headers, 'location')
      response.body.destroy()
      if (target === undefined) throw new Error('faberloom: the image redirected without a destination')
      url = imageUrl(new URL(target, url).href)
      continue
    }
    if (response.status < 200 || response.status >= 300) {
      response.body.destroy()
      throw new Error(`faberloom: the image answered ${String(response.status)}`)
    }
    const declared = Number(header(response.headers, 'content-length'))
    if (Number.isFinite(declared) && declared > EMAIL_IMAGE_MAX_BYTES) {
      response.body.destroy()
      throw new Error('faberloom: the image is empty or larger than the reader accepts')
    }
    const mediaType = (header(response.headers, 'content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
    if (!mediaType.startsWith('image/')) {
      response.body.destroy()
      throw new Error('faberloom: the address is not an image')
    }
    const bytes = await readLimited(response.body, EMAIL_IMAGE_MAX_BYTES)
    if (bytes.byteLength === 0) throw new Error('faberloom: the image is empty or larger than the reader accepts')
    return { mediaType, dataBase64: bytes.toString('base64') }
  }
  throw new Error('faberloom: the image redirects too many times')
}
