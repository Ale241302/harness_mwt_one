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
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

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

await page.goto(`${base}?vacia=1`, { waitUntil: 'load' })
await page.waitForSelector('nav[aria-label="Cola"]', { timeout: 20_000 })
await page.getByText('Proforma PF 7512-2026 v2', { exact: false }).first().click()
await page.waitForSelector('[data-case-frame]', { timeout: 20_000 })
await page.waitForTimeout(1000)
await page.screenshot({ path: join(OUT, 'mesa-real-case-empty.png'), fullPage: true })
console.log('EMPTY CASE', await page.evaluate(() => ({
  missingMarkers: (document.body.innerText.match(/no disponible/g) ?? []).length,
  approveButtons: [...document.querySelectorAll('button')].filter(button => button.textContent?.startsWith('Aprobar la etapa')).length,
})))

await browser.close()
server.close()
console.log('captures written to', OUT)
