/**
 * Captures of the real Mesa page. Build first:
 *   cd apps/web
 *   corepack pnpm exec vite build --config prototype/mesa-real/vite.config.ts
 *   node prototype/mesa-real/capture.mjs
 */
import { createServer } from 'node:http'
import { createReadStream, existsSync, mkdirSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const DIST = fileURLToPath(new URL('./dist', import.meta.url))
const OUT = fileURLToPath(new URL('../../../../docs/scratch/faberloom-daily-work/evidence/W3/captures', import.meta.url))
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}
if (!existsSync(join(DIST, 'index.html'))) throw new Error('build the harness first')
mkdirSync(OUT, { recursive: true })

const server = createServer((request, response) => {
  const requested = decodeURIComponent((request.url ?? '/').split('?')[0] ?? '/')
  const relative = normalize(requested === '/' ? 'index.html' : requested.replace(/^\/+/, ''))
  const target = resolve(DIST, relative)
  if (!target.startsWith(resolve(DIST)) || !existsSync(target)) {
    response.writeHead(404)
    response.end('not found')
    return
  }
  response.writeHead(200, { 'content-type': TYPES[extname(target)] ?? 'application/octet-stream' })
  createReadStream(target).pipe(response)
})
await new Promise((done) => { server.listen(0, '127.0.0.1', done) })
const base = `http://127.0.0.1:${server.address().port}/index.html`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
const errors = []
page.on('pageerror', (error) => { errors.push(String(error)) })
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text().slice(0, 300)) })

/**
 * WCAG contrast over the text the page actually paints: each single-text-node
 * element is compared against the nearest opaque background. Gradients and
 * translucent surfaces are out of scope; the report says how many were read.
 */
function contrastAudit() {
  const parse = (value) => {
    const match = (value ?? '').match(/rgba?\(([^)]+)\)/u)
    if (match === null) return null
    const parts = match[1].split(/[ ,/]+/u).filter(Boolean).map(Number)
    if (parts.length < 3 || parts.some(Number.isNaN)) return null
    return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 }
  }
  const luminance = ({ r, g, b }) => {
    const channel = (value) => {
      const scaled = value / 255
      return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4
    }
    return (0.2126 * channel(r)) + (0.7152 * channel(g)) + (0.0722 * channel(b))
  }
  const backgroundOf = (element) => {
    let node = element
    while (node !== null) {
      const color = parse(getComputedStyle(node).backgroundColor)
      if (color !== null && color.a > 0.5) return color
      node = node.parentElement
    }
    return { r: 255, g: 255, b: 255, a: 1 }
  }
  const failures = []
  let read = 0
  for (const element of document.querySelectorAll('p,span,strong,h1,h2,h3,button,label,a,li,td,th')) {
    const onlyText = element.childNodes.length === 1 && element.firstChild?.nodeType === 3
    const content = onlyText ? (element.textContent ?? '').trim() : ''
    if (content.length < 3) continue
    const style = getComputedStyle(element)
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue
    const foreground = parse(style.color)
    if (foreground === null) continue
    read += 1
    const background = backgroundOf(element)
    const high = Math.max(luminance(foreground), luminance(background))
    const low = Math.min(luminance(foreground), luminance(background))
    const ratio = (high + 0.05) / (low + 0.05)
    const size = Number.parseFloat(style.fontSize)
    const bold = Number(style.fontWeight) >= 700
    const large = size >= 24 || (bold && size >= 18.66)
    const need = large ? 3 : 4.5
    if (ratio < need) {
      failures.push({
        text: content.slice(0, 70),
        ratio: Math.round(ratio * 100) / 100,
        need,
        size,
        tag: element.tagName,
        className: String(element.className).slice(0, 48),
      })
    }
  }
  return { read, failures: failures.slice(0, 12), failureCount: failures.length }
}

await page.goto(base, { waitUntil: 'load' })
try {
  await page.waitForSelector('nav[aria-label="Cola"]', { timeout: 30_000 })
} catch (error) {
  await page.screenshot({ path: join(OUT, 'mesa-real-boot.png'), fullPage: true })
  console.log('BODY', (await page.locator('body').innerText()).slice(0, 800))
  console.log('ERRORS', JSON.stringify(errors.slice(0, 8)))
  throw error
}
await page.waitForTimeout(1200)
await page.screenshot({ path: join(OUT, 'mesa-real-list.png'), fullPage: true })

const structure = await page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Cola"]')
  const rail = nav?.parentElement ?? null
  return {
    cards: nav?.querySelectorAll('ol > li').length ?? 0,
    railWidth: Math.round(rail?.getBoundingClientRect().width ?? 0),
    cardRadius: nav === null ? null : getComputedStyle(nav.querySelector('ol > li > div')).borderRadius,
    strayScores: document.querySelectorAll('[class*="mesaPriorityScore"]').length,
    caseBeforeOpening: document.querySelector('[data-case-frame]') !== null,
    horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
  }
})
console.log('STRUCTURE', JSON.stringify(structure))
console.log('CONTRAST LIST', JSON.stringify(await page.evaluate(contrastAudit)))

// A real keyboard walk: ten Tabs from the page start, recording where focus
// lands. A control that is skipped or a trap shows up here, not in a capture.
const tabOrder = []
await page.evaluate(() => { document.body.focus() })
for (let index = 0; index < 10; index += 1) {
  await page.keyboard.press('Tab')
  tabOrder.push(await page.evaluate(() => {
    const element = document.activeElement
    if (element === null) return 'none'
    const label = element.getAttribute('aria-label') ?? element.textContent ?? ''
    return `${element.tagName}:${label.trim().replace(/\s+/gu, ' ').slice(0, 40)}`
  }))
}
console.log('TAB ORDER', JSON.stringify(tabOrder))

// 720 CSS px is what a 1440 px window shows at 200% browser zoom: the layout
// has to reflow without losing a control or overflowing sideways.
await page.setViewportSize({ width: 720, height: 450 })
await page.waitForTimeout(500)
await page.screenshot({ path: join(OUT, 'mesa-real-zoom200.png'), fullPage: true })
console.log('ZOOM 200', await page.evaluate(() => ({
  viewport: window.innerWidth,
  horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
  controlsOutside: [...document.querySelectorAll('button, a, input, select')]
    .filter((control) => {
      const rect = control.getBoundingClientRect()
      return rect.width > 0 && (rect.left < -1 || rect.right > window.innerWidth + 1)
    }).length,
})))
await page.setViewportSize({ width: 1600, height: 1000 })
await page.waitForTimeout(500)

await page.getByRole('button', { name: 'Más acciones de la tarea' }).first().click()
await page.waitForSelector('[role="menu"]', { timeout: 10_000 })
await page.waitForTimeout(400)
await page.screenshot({ path: join(OUT, 'mesa-real-menu.png'), fullPage: true })
console.log('MENU FIT', await page.evaluate(() => {
  const menu = document.querySelector('[role="menu"]')
  if (menu === null) return null
  const rect = menu.getBoundingClientRect()
  return {
    right: Math.round(rect.right),
    viewport: window.innerWidth,
    fitsHorizontally: rect.right <= window.innerWidth,
    height: Math.round(rect.height),
    scrollable: menu.scrollHeight > menu.clientHeight,
  }
}))
// The reassign catalogue folds its long tail and the agents the reader cannot
// pick; open both disclosures to capture and measure the expanded menu.
const moreAgents = page.getByRole('menuitem', { name: /Otros agentes/u })
await moreAgents.first().waitFor({ timeout: 10_000 }).catch(() => undefined)
if (await moreAgents.count() > 0) {
  await moreAgents.first().click()
  const unavailable = page.getByRole('menuitem', { name: /No disponibles/u })
  if (await unavailable.count() > 0) await unavailable.first().click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(OUT, 'mesa-real-menu-agents.png'), fullPage: true })
  console.log('MENU REASSIGN', await page.evaluate(() => {
    const menu = document.querySelector('[role="menu"]')
    if (menu === null) return null
    const rect = menu.getBoundingClientRect()
    return {
      right: Math.round(rect.right),
      viewport: window.innerWidth,
      height: Math.round(rect.height),
      scrollable: menu.scrollHeight > menu.clientHeight,
      disclosures: [...menu.querySelectorAll('[aria-expanded]')].length,
    }
  }))
  console.log('CONTRAST MENU', JSON.stringify(await page.evaluate(contrastAudit)))
}
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

await page.getByRole('button', { name: 'Vista: Por prioridad' }).first().click()
await page.waitForSelector('[role="dialog"]', { timeout: 10_000 })
await page.waitForTimeout(300)
await page.screenshot({ path: join(OUT, 'mesa-real-vista.png'), fullPage: true })
console.log('VISTA POPOVER', await page.evaluate(() => {
  const pop = document.querySelector('[role="dialog"]')
  if (pop === null) return null
  return {
    horizontalOverflow: pop.scrollWidth > pop.clientWidth,
    width: Math.round(pop.getBoundingClientRect().width),
    right: Math.round(pop.getBoundingClientRect().right),
    viewport: window.innerWidth,
  }
}))
console.log('CONTRAST VISTA', JSON.stringify(await page.evaluate(contrastAudit)))
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

// Review together: the sheet over the live projection.
await page.getByRole('button', { name: 'Vista: Por prioridad' }).first().click()
await page.waitForSelector('[role="dialog"]', { timeout: 10_000 })
await page.getByRole('radio', { name: /Revisar juntos/u })
  .evaluate(node => node.click())
await page.waitForSelector('[data-zone="summary"], [data-empty="true"]', { timeout: 20_000 })
await page.waitForTimeout(500)
await page.screenshot({ path: join(OUT, 'mesa-real-review.png') })
console.log('CONTRAST REVIEW', JSON.stringify(await page.evaluate(contrastAudit)))
await page.keyboard.press('Escape')
await page.waitForTimeout(400)

// Create from an entry: the sheet's fields and its blocked/due notes.
await page.getByRole('button', { name: 'Nueva tarea' }).first().click()
await page.waitForSelector('[data-zone="form"]', { timeout: 10_000 })
await page.waitForTimeout(400)
await page.screenshot({ path: join(OUT, 'mesa-real-create.png'), fullPage: true })
console.log('CONTRAST CREATE', JSON.stringify(await page.evaluate(contrastAudit)))
await page.keyboard.press('Escape')
await page.waitForTimeout(400)
await page.getByText('Proforma PF 7512-2026 v2', { exact: false }).first().click()
await page.waitForSelector('[data-case-frame]', { timeout: 20_000 })
await page.waitForTimeout(1200)
await page.screenshot({ path: join(OUT, 'mesa-real-case.png'), fullPage: true })
console.log('CARD CLICK FOCUS', await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 140) ?? 'none'))

await page.getByRole('button', { name: '← Lo mío' }).first().click()
await page.waitForSelector('nav[aria-label="Cola"]', { timeout: 20_000 })
await page.getByRole('button', { name: 'Revisar', exact: true }).first().click()
await page.waitForSelector('[data-case-decide]', { timeout: 20_000 })
await page.waitForTimeout(1200)
await page.screenshot({ path: join(OUT, 'mesa-real-decide.png'), fullPage: true })
console.log('REVISAR FOCUS', await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 160) ?? 'none'))
console.log('ERRORS', JSON.stringify(errors.slice(0, 6)))

await page.getByRole('button', { name: '← Lo mío' }).first().click()
await page.waitForSelector('nav[aria-label="Cola"]', { timeout: 20_000 })
await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(800)
await page.screenshot({ path: join(OUT, 'mesa-real-390.png'), fullPage: true })
console.log('MOBILE OVERFLOW', await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth))

// The phone keeps Decidir fixed at the foot. A full-page capture paints a fixed
// box once, over whatever is at that scroll offset, so the honest evidence is
// the viewport at the top and at the end, plus the measured gap between the
// last in-flow content and the bar.
await page.getByText('Proforma PF 7512-2026 v2', { exact: false }).first().click()
await page.waitForSelector('[data-case-frame]', { timeout: 20_000 })
await page.waitForTimeout(800)
await page.screenshot({ path: join(OUT, 'mesa-real-390-case.png') })
console.log('MOBILE CASE BAR', await page.evaluate(() => {
  const bar = document.querySelector('[data-case-decide]')
  const frame = document.querySelector('[data-case-frame]')
  if (bar === null || frame === null) return null
  const barRect = bar.getBoundingClientRect()
  let lastBottom = 0
  for (const element of frame.querySelectorAll('p, span, strong, li, h1, h2, h3, button')) {
    if (bar.contains(element)) continue
    if ((element.textContent ?? '').trim().length === 0) continue
    const rect = element.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) continue
    lastBottom = Math.max(lastBottom, rect.bottom)
  }
  return {
    barHeight: Math.round(barRect.height),
    barTop: Math.round(barRect.top),
    lastContentBottom: Math.round(lastBottom),
    overlapsNow: lastBottom > barRect.top + 1,
    viewport: window.innerHeight,
  }
}))
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
await page.waitForTimeout(500)
await page.screenshot({ path: join(OUT, 'mesa-real-390-case-bottom.png') })
console.log('MOBILE CASE END', await page.evaluate(() => {
  const bar = document.querySelector('[data-case-decide]')
  const frame = document.querySelector('[data-case-frame]')
  if (bar === null || frame === null) return null
  const barRect = bar.getBoundingClientRect()
  let lastBottom = 0
  for (const element of frame.querySelectorAll('p, span, strong, li, h1, h2, h3, button')) {
    if (bar.contains(element)) continue
    if ((element.textContent ?? '').trim().length === 0) continue
    const rect = element.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) continue
    lastBottom = Math.max(lastBottom, rect.bottom)
  }
  return {
    hiddenPx: Math.round(Math.max(0, lastBottom - barRect.top)),
    lastContentBottom: Math.round(lastBottom),
    barTop: Math.round(barRect.top),
  }
}))
console.log('CONTRAST CASE', JSON.stringify(await page.evaluate(contrastAudit)))
await page.setViewportSize({ width: 1600, height: 1000 })

await page.goto(`${base}?vacia=1`, { waitUntil: 'load' })
// The Mesa remembers the last view, and the phone pass left a case open. Return
// to the queue when the restored view is Foco, then open the empty case.
await page.waitForSelector('[data-case-frame], nav[aria-label="Cola"]', { timeout: 30_000 })
const vaciaBack = page.getByRole('button', { name: '← Lo mío' })
if (await vaciaBack.count() > 0) await vaciaBack.first().click()
await page.waitForSelector('nav[aria-label="Cola"]', { timeout: 30_000 })
await page.getByText('Proforma PF 7512-2026 v2', { exact: false }).first().click()
await page.waitForSelector('[data-case-frame]', { timeout: 20_000 })
await page.waitForTimeout(1000)
await page.screenshot({ path: join(OUT, 'mesa-real-case-empty.png'), fullPage: true })
console.log('EMPTY CASE', await page.evaluate(() => ({
  missingMarkers: (document.body.innerText.match(/no disponible/g) ?? []).length,
  approveButtons: [...document.querySelectorAll('button')].filter(button => button.textContent?.startsWith('Aprobar la etapa')).length,
})))

// The same screen in the other color scheme. Tokens carry both modes, so a
// component that hard-codes a dark value fails the contrast read here.
await page.setViewportSize({ width: 1600, height: 1000 })
await page.goto(`${base}?theme=dark`, { waitUntil: 'load' })
await page.waitForSelector('[data-case-frame], nav[aria-label="Cola"]', { timeout: 30_000 })
const darkBack = page.getByRole('button', { name: '← Lo mío' })
if (await darkBack.count() > 0) await darkBack.first().click()
await page.waitForSelector('nav[aria-label="Cola"]', { timeout: 30_000 })
await page.waitForTimeout(800)
await page.screenshot({ path: join(OUT, 'mesa-real-list-dark.png'), fullPage: true })
console.log('CONTRAST LIST DARK', JSON.stringify(await page.evaluate(contrastAudit)))
await page.getByText('Proforma PF 7512-2026 v2', { exact: false }).first().click()
await page.waitForSelector('[data-case-frame]', { timeout: 20_000 })
await page.waitForTimeout(800)
await page.screenshot({ path: join(OUT, 'mesa-real-case-dark.png'), fullPage: true })
console.log('CONTRAST CASE DARK', JSON.stringify(await page.evaluate(contrastAudit)))

// The first read: the panel paints the placeholder rail, never "nothing awaits".
await page.goto(`${base}?cargando=1`, { waitUntil: 'load' })
await page.waitForSelector('[aria-busy="true"]', { timeout: 30_000 })
await page.waitForTimeout(400)
await page.screenshot({ path: join(OUT, 'mesa-real-loading.png'), fullPage: true })
console.log('FIRST READ', await page.evaluate(() => {
  const busy = document.querySelector('[aria-busy="true"]')
  return {
    busy: busy !== null,
    emptyClaim: document.body.innerText.includes('Nada espera tu criterio'),
    label: busy?.textContent?.includes('Cargando la Mesa') ?? false,
    slots: [...document.querySelectorAll('nav[aria-label], [role="listitem"]')].length,
  }
}))
console.log('CONTRAST LOADING', JSON.stringify(await page.evaluate(contrastAudit)))

await browser.close()
server.close()
console.log('captures written to', OUT)
