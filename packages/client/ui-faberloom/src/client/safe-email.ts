/**
 * Email HTML is data, never a document with authority.
 *
 * The reader paints sender HTML in a sandboxed frame. The sandbox already stops
 * scripts, forms and top-level navigation, but it does not stop the frame from
 * *fetching* remote images, styles, fonts or nested frames, and it lets an anchor
 * navigate the frame itself. This module makes the document inert before it is
 * handed to `srcDoc`: interactive elements and handlers are gone, only inlined
 * `data:` images survive, links lose their destination, and a Content-Security
 * Policy inside the document blocks every other request.
 */

/** What the frame may still load: the images already inlined as `data:` URLs. */
const EMAIL_CSP = [
  "default-src 'none'",
  'img-src data:',
  "style-src 'unsafe-inline'",
  'font-src data:',
  'media-src data:',
  "frame-src 'none'",
  "object-src 'none'",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
].join('; ')

/** Elements that can act, load a plugin, or replace the document. */
const REMOVED_ELEMENTS = new Set([
  'script', 'base', 'link', 'object', 'embed', 'iframe', 'frame', 'frameset',
  'form', 'input', 'button', 'textarea', 'select', 'option', 'optgroup',
  'video', 'audio', 'source', 'track', 'applet',
])

/** Attributes that carry an action or a second document. */
const REMOVED_ATTRIBUTES = new Set([
  'srcdoc', 'formaction', 'action', 'target', 'ping', 'background',
])

/**
 * Whether a URL is an inlined resource the frame may keep.
 * @param value - `src` or `srcset` value from the sender's HTML.
 * @returns whether it is a `data:` URL.
 */
function isInlineUrl(value: string): boolean {
  return /^\s*data:/iu.test(value)
}

/**
 * Absolute http(s) image addresses one sender document references, in order,
 * without duplicates. A relative address is resolved against the document's own
 * `base`, or against the base the caller supplies (the sender's domain).
 * @param html - the sender's HTML.
 * @param base - absolute base for relative addresses, when one is known.
 * @returns each remote address once.
 */
export function emailRemoteImages(html: string, base: string | null = null): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const origin = base ?? emailBaseUrl(html)
  const seen = new Set<string>()
  for (const image of [...doc.documentElement.querySelectorAll('img')]) {
    const absolute = absoluteSource(imageSource(image), origin)
    if (absolute === null || seen.has(absolute)) continue
    seen.add(absolute)
  }
  return [...seen]
}

/**
 * Swap the remote sources for the images the Host already fetched, so the frame
 * paints them from `data:` URLs under its own policy. A relative source uses the
 * same resolution as {@link emailRemoteImages}.
 * @param html - the sender's HTML.
 * @param images - fetched bytes keyed by the address the document carried.
 * @param base - absolute base for relative addresses, when one is known.
 * @returns the document with every resolved source inlined.
 */
export function resolveEmailImages(
  html: string,
  images: ReadonlyMap<string, string>,
  base: string | null = null,
): string {
  if (images.size === 0) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const origin = base ?? emailBaseUrl(html)
  for (const image of [...doc.documentElement.querySelectorAll('img')]) {
    const absolute = absoluteSource(imageSource(image), origin)
    const inlined = absolute === null ? undefined : images.get(absolute)
    if (inlined === undefined) continue
    image.setAttribute('src', inlined)
    // The frame may not keep a remote candidate beside the inlined source.
    image.removeAttribute('srcset')
  }
  return doc.documentElement.outerHTML
}

/** Leftmost labels that already name a service host, so `www.` is not prepended. */
const SERVICE_HOST_HEADS = new Set(['mail', 'smtp', 'cdn', 'static', 'img', 'images', 'assets', 'api', 'app', 'web', 'portal'])

/**
 * The same address on the alternate host: `www.` added when the name has no
 * service label, or removed when it starts with `www.`. Legacy sites commonly
 * serve an image on only one of the two and redirect the other to a page.
 * @param source - absolute image address.
 * @returns the alternate address, or null when there is none to try.
 */
export function alternateImageHost(source: string): string | null {
  try {
    const url = new URL(source)
    const labels = url.hostname.split('.')
    if (labels.length < 2) return null
    if (labels[0] === 'www') {
      url.hostname = labels.slice(1).join('.')
      return url.toString()
    }
    if (SERVICE_HOST_HEADS.has(labels[0] ?? '')) return null
    url.hostname = `www.${url.hostname}`
    return url.toString()
  } catch { return null }
}

/**
 * Absolute base the sender's document declares, when it carries one. The `base`
 * element is removed before paint, so relative addresses are resolved here
 * first instead of being dropped. A relative base (for example `/app/`) is
 * resolved against the fallback the caller supplies.
 * @param html - the sender's HTML.
 * @param fallback - absolute origin a relative base resolves against.
 * @returns the base, or null when it cannot be made absolute.
 */
export function emailBaseUrl(html: string, fallback: string | null = null): string | null {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const href = doc.querySelector('base[href]')?.getAttribute('href')?.trim() ?? ''
  if (href.length === 0) return null
  if (/^https?:\/\//iu.test(href)) return href
  if (href.startsWith('//')) return `https:${href}`
  if (fallback === null) return null
  try { return new URL(href, fallback).toString() } catch { return null }
}

/** The address one image element means: its `src`, or the first `srcset` candidate. */
function imageSource(image: HTMLImageElement): string {
  const source = image.getAttribute('src')?.trim() ?? ''
  if (source.length > 0) return source
  const first = (image.getAttribute('srcset') ?? '').split(',')[0]?.trim() ?? ''
  return first.split(/\s+/u)[0] ?? ''
}

/**
 * Absolute http(s) address one document reference means, or null when it cannot
 * be resolved without reaching the network.
 * @param source - `src` or `srcset` candidate from the sender's HTML.
 * @param base - absolute base for a relative address.
 * @returns the absolute address, or null.
 */
function absoluteSource(source: string, base: string | null): string | null {
  const value = source.trim()
  if (value.length === 0 || value.startsWith('cid:')) return null
  if (/^https?:\/\//iu.test(value)) return value
  if (value.startsWith('//')) return `https:${value}`
  if (base === null) return null
  try {
    const resolved = new URL(value, base)
    return resolved.protocol === 'http:' || resolved.protocol === 'https:' ? resolved.toString() : null
  } catch { return null }
}

/**
 * Make one sender document inert.
 *
 * Parsing and serializing keeps legitimate markup (tables, inline styles,
 * inlined images) while removing everything that can act or reach the network.
 * @param html - the sender's HTML, already carrying inlined `cid:` images.
 * @returns a document safe to hand to a sandboxed `srcdoc`.
 */
export function sanitizeEmailHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  for (const element of [...doc.documentElement.querySelectorAll('*')]) {
    const tag = element.tagName.toLowerCase()
    if (tag === 'html' || tag === 'head' || tag === 'body') continue
    if (tag === 'meta' && element.getAttribute('http-equiv')?.toLowerCase() === 'refresh') {
      element.remove()
      continue
    }
    if (REMOVED_ELEMENTS.has(tag)) {
      element.remove()
      continue
    }
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase()
      if (name.startsWith('on') || REMOVED_ATTRIBUTES.has(name)) {
        element.removeAttribute(attribute.name)
        continue
      }
      if ((name === 'src' || name === 'srcset' || name === 'poster') && !isInlineUrl(attribute.value)) {
        element.removeAttribute(attribute.name)
      }
      if (name === 'href' && !attribute.value.trim().startsWith('#')) {
        // A link may not navigate the frame to a page the policy did not allow.
        element.removeAttribute('href')
      }
    }
  }
  const head = doc.head
  // A source the Host could not fetch is removed; hiding the element keeps the
  // frame from painting the browser's broken-image icon in its place.
  const style = doc.createElement('style')
  style.textContent = 'img:not([src]),img[src=""]{display:none}'
  head.prepend(style)
  const policy = doc.createElement('meta')
  policy.setAttribute('http-equiv', 'Content-Security-Policy')
  policy.setAttribute('content', EMAIL_CSP)
  head.prepend(policy)
  const charset = doc.createElement('meta')
  charset.setAttribute('charset', 'utf-8')
  head.prepend(charset)
  return `<!doctype html>${doc.documentElement.outerHTML}`
}
