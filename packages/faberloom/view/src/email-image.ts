/**
 * Fetch one remote image a message body references, so the sandboxed reader can
 * paint it from a `data:` URL instead of asking the sender's server, or the
 * browser over https, for it.
 *
 * The address rules are the mail guard's: resolve, refuse any private answer,
 * pin the connection, repeat the check on every redirect. The answer must also
 * declare an image type and fit the reader's budget.
 *
 * @module @deepseek-ai/dsh-faberloom-view/email-image
 */

import { fetchPublicResource } from '@deepseek-ai/dsh-faberloom-inbound'
import type { PublicFetchDeps } from '@deepseek-ai/dsh-faberloom-inbound'
import type { FaberLoomEmailImage } from './types.ts'

/** Largest image the mail reader inlines through the Host, in bytes. */
export const EMAIL_IMAGE_MAX_BYTES = 4_000_000

/** Milliseconds the Host waits for one remote image before giving up. */
export const EMAIL_IMAGE_TIMEOUT_MS = 8_000

/** Headers a browser-like image request carries; the request sends no cookies. */
const IMAGE_HEADERS = {
  // Image CDNs commonly answer 403 to a client that sends neither a browser user
  // agent nor a referer.
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
} as const

/** PNG signature the file itself starts with. */
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/**
 * Media type the bytes themselves declare. Legacy mail templates are often
 * served as `application/octet-stream`, and refusing those leaves the reader
 * with a broken image instead of the logo the sender attached.
 * @param bytes - the fetched body.
 * @returns the image media type, or null when the bytes are not a known image.
 */
function sniffImageType(bytes: Buffer): string | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png'
  if (bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg'
  const header = bytes.subarray(0, 6).toString('latin1')
  if (header === 'GIF87a' || header === 'GIF89a') return 'image/gif'
  if (bytes.length >= 12
    && bytes.subarray(0, 4).toString('latin1') === 'RIFF'
    && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  if (bytes.length >= 2 && bytes.subarray(0, 2).toString('latin1') === 'BM') return 'image/bmp'
  const text = bytes.subarray(0, 512).toString('utf8').trimStart().toLowerCase()
  if (text.startsWith('<svg') || (text.startsWith('<?xml') && text.includes('<svg'))) return 'image/svg+xml'
  return null
}

/**
 * Fetch the bytes of one remote image referenced by a message body.
 * @param source - absolute address the sender's HTML carried.
 * @param deps - network seams; production resolves and sends for real.
 * @returns the image bytes and their declared media type.
 */
export async function fetchEmailImage(
  source: string,
  deps: Partial<PublicFetchDeps> = {},
): Promise<FaberLoomEmailImage> {
  const resource = await fetchPublicResource(source, {
    maxBytes: EMAIL_IMAGE_MAX_BYTES,
    timeoutMs: EMAIL_IMAGE_TIMEOUT_MS,
    noun: 'image',
    accept: 'image/*',
    headers: IMAGE_HEADERS,
  }, deps)
  if (resource.bytes.byteLength === 0) throw new Error('faberloom: the image is empty')
  const mediaType = resource.mediaType.startsWith('image/')
    ? resource.mediaType
    : sniffImageType(resource.bytes)
  if (mediaType === null) throw new Error('faberloom: the address is not an image')
  return { mediaType, dataBase64: resource.bytes.toString('base64') }
}
