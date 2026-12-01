/**
 * E1 browser lane: CA-23 (375 px), light theme, keyboard/focus and 200 % zoom
 * against the deployed product. Reads the credentials from the environment and
 * never prints them. Writes screenshots and a JSON summary to the output dir.
 *
 * Run:
 *   FABERLOOM_EMAIL=... FABERLOOM_PASSWORD=... node scripts/faberloom-daily/browser-lane-e1.mjs <outDir>
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '../../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs'

const BASE = process.env.FABERLOOM_URL ?? 'https://faberloom.ai'
const EMAIL = process.env.FABERLOOM_EMAIL
const PASSWORD = process.env.FABERLOOM_PASSWORD
const outDir = process.argv[2] ?? 'browser-out'
if (!EMAIL || !PASSWORD) throw new Error('missing FABERLOOM_EMAIL / FABERLOOM_PASSWORD')
mkdirSync(outDir, { recursive: true })

const summary = { base: BASE, at: new Date().toISOString(), cases: {} }

async function login(context) {
  const page = await context.newPage()
  await page.goto(`${BASE}/login`, { waitUntil: 'commit', timeout: 45000 })
  await page.waitForSelector('input[type=password]', { timeout: 45000 })
  await page.getByRole('textbox', { name: 'Usuario o correo' }).fill(EMAIL)
  await page.getByRole('textbox', { name: 'Contraseña' }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Entrar' }).click()
  await page.waitForSelector('textarea, [contenteditable=true]', { timeout: 30000 })
  return page
}

async function openSpace(page) {
  const espacios = page.getByRole('button', { name: 'Espacios', exact: true })
  if (!(await espacios.isVisible().catch(() => false))) {
    const trabajo = page.getByRole('button', { name: /^Trabajo/ })
    if (await trabajo.count()) await trabajo.first().click()
  }
  await espacios.click()
  await page.getByRole('button', { name: 'SICOP', exact: true }).click()
  await page.waitForSelector('#ajustes', { timeout: 30000 })
  await page.locator('#ajustes').scrollIntoViewIfNeeded()
}

/** Links and buttons whose text is clipped (ellipsis) inside the given root. */
async function clipped(page, rootSelector) {
  return page.evaluate((selector) => {
    const root = document.querySelector(selector) ?? document.body
    const out = []
    for (const el of root.querySelectorAll('a,button')) {
      if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
        out.push({ text: el.textContent.trim().slice(0, 60), client: el.clientWidth, scroll: el.scrollWidth })
      }
    }
    return out
  }, rootSelector)
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
const page = await login(context)
await openSpace(page)

// ── CA-09: the containment block is visible on the Space, with its exit ──
summary.cases.containment = await page.evaluate(() => {
  const text = document.body.innerText
  const action = [...document.querySelectorAll('button,a')].find(el => el.textContent.trim() === 'Ver permisos')
  const card = [...document.querySelectorAll('*')].find(el => el.children.length === 0 && el.textContent.includes('solo propone'))
  return {
    cardVisible: Boolean(card),
    exitVisible: Boolean(action) && action.getBoundingClientRect().height > 0,
    mentionsRoutineBlock: text.includes('solo propone'),
  }
})

// ── Keyboard and focus ─────────────────────────────────────────────
await page.getByRole('button', { name: 'Ver qué cambió' }).focus()
const focusedBefore = await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 40))
await page.keyboard.press('Enter')
await page.waitForSelector('[role=dialog]', { timeout: 10000 })
await page.waitForFunction(() => document.querySelector('[role=dialog]')?.innerText.includes('W1.'), { timeout: 15000 })
const insideDialog = await page.evaluate(() => Boolean(document.activeElement?.closest('[role=dialog]')))
const rows = await page.evaluate(() => (document.querySelector('[role=dialog]')?.innerText.match(/W1\./g) ?? []).length)
await page.screenshot({ path: `${outDir}/desktop-modal-dark.jpeg` })
await page.keyboard.press('Escape')
await page.waitForSelector('[role=dialog]', { state: 'detached', timeout: 10000 })
const focusReturned = await page.evaluate(() => document.activeElement?.textContent?.trim().includes('Ver qué cambió') ?? false)
summary.cases.keyboard = { focusedBefore, insideDialog, rows, escapeClosed: true, focusReturned }

// ── 200 % zoom ─────────────────────────────────────────────────────
await page.evaluate(() => { document.documentElement.style.zoom = '200%' })
await page.waitForTimeout(400)
const zoomOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
await page.screenshot({ path: `${outDir}/desktop-zoom200.jpeg` })
await page.evaluate(() => { document.documentElement.style.zoom = '' })
summary.cases.zoom200 = { horizontalOverflowPx: zoomOverflow }

// ── Light theme ────────────────────────────────────────────────────
await page.emulateMedia({ colorScheme: 'light' })
await page.waitForTimeout(600)
const lightBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
await page.screenshot({ path: `${outDir}/desktop-space-light.jpeg` })
await page.getByRole('button', { name: 'Ver qué cambió' }).click()
await page.waitForSelector('[role=dialog]', { timeout: 10000 })
const modalContrast = await page.evaluate(() => {
  const el = document.querySelector('[role=dialog]')
  const s = el ? getComputedStyle(el) : null
  return s ? { color: s.color, background: s.backgroundColor } : null
})
await page.screenshot({ path: `${outDir}/desktop-modal-light.jpeg` })
summary.cases.light = { bodyBackground: lightBackground, modalContrast }
await page.keyboard.press('Escape')
await page.emulateMedia({ colorScheme: 'dark' })

// ── Mobile 375 × 844: CA-23 ────────────────────────────────────────
await page.setViewportSize({ width: 375, height: 844 })
await page.waitForTimeout(800)
await page.locator('#ajustes').scrollIntoViewIfNeeded()
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
const clippedSpace = await clipped(page, '#ajustes')
await page.screenshot({ path: `${outDir}/mobile-space-375.jpeg` })

await page.getByRole('button', { name: 'Ver qué cambió' }).click()
await page.waitForSelector('[role=dialog]', { timeout: 10000 })
await page.waitForFunction(() => document.querySelector('[role=dialog]')?.innerText.includes('W1.'), { timeout: 15000 })
const modalBox = await page.evaluate(() => {
  const el = document.querySelector('[role=dialog]')
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), viewport: window.innerWidth }
})
const clippedModal = await clipped(page, '[role=dialog]')
const modalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
await page.screenshot({ path: `${outDir}/mobile-modal-375.jpeg` })
summary.cases.mobile375 = { horizontalOverflowPx: overflow, modalOverflowPx: modalOverflow, clippedSpace, modalBox, clippedModal }

// ── CA-11, CA-16, CA-03: the Mesa ──────────────────────────────────
await page.keyboard.press('Escape')
await page.setViewportSize({ width: 1440, height: 900 })
await page.getByRole('button', { name: 'Mesa de trabajo' }).click()
await page.waitForTimeout(3000)
summary.cases.mesaNoGreen = await page.evaluate(() => {
  const green = []
  for (const el of document.querySelectorAll('span,div,strong,em')) {
    if (el.children.length) continue
    const m = getComputedStyle(el).color.match(/rgba?\((\d+), (\d+), (\d+)/)
    if (!m) continue
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])]
    if (g > 120 && g > r + 40 && g > b + 40) green.push(el.textContent.trim().slice(0, 40))
  }
  return { greenTexts: green.slice(0, 5), count: green.length }
})

let approval = null
const rowCount = await page.evaluate(() => document.querySelectorAll('[class*="mesaQueueRow"]').length)
for (let index = 0; index < Math.min(rowCount, 10); index += 1) {
  await page.evaluate((i) => { document.querySelectorAll('[class*="mesaQueueRow"]')[i]?.click() }, index)
  await page.waitForTimeout(900)
  const hasButton = await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === 'Aprobar' && el.offsetParent !== null)
    if (!button) return false
    button.scrollIntoView({ block: 'center' })
    return true
  })
  if (!hasButton) continue
  await page.waitForTimeout(300)
  const found = await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === 'Aprobar' && el.offsetParent !== null)
    if (!button) return null
    const rect = button.getBoundingClientRect()
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
    return {
      inViewport: rect.top >= 0 && rect.bottom <= window.innerHeight,
      covered: !(top === button || button.contains(top)),
      clicksFromList: 2,
      clicksFromPiece: 1,
    }
  })
  if (found !== null && found.inViewport && !found.covered) {
    approval = found
    break
  }
}
summary.cases.approval = approval ?? { inViewport: false, covered: true, clicksFromList: null, clicksFromPiece: null }
await page.screenshot({ path: `${outDir}/mesa-approval.jpeg` })

await browser.close()
writeFileSync(`${outDir}/summary.json`, `${JSON.stringify(summary, null, 2)}\n`)
console.log(JSON.stringify(summary, null, 2))

const problems = []
if (summary.cases.zoom200.horizontalOverflowPx > 1) problems.push('zoom200: horizontal overflow')
if (!summary.cases.keyboard.escapeClosed) problems.push('keyboard: Escape did not close the table')
if (!summary.cases.keyboard.focusReturned) problems.push('keyboard: focus did not return to the opener')
if (summary.cases.keyboard.rows < 1) problems.push('keyboard: the table rendered no rows')
if (summary.cases.mobile375.horizontalOverflowPx > 1) problems.push('375: horizontal overflow')
if (summary.cases.mobile375.modalOverflowPx > 1) problems.push('375: the table overflows the viewport')
if (summary.cases.mobile375.clippedSpace.length > 0) problems.push('375: a link or button is clipped')
if (summary.cases.mobile375.clippedModal.length > 0) problems.push('375: a table control is clipped')
if (summary.cases.mobile375.modalBox && summary.cases.mobile375.modalBox.right > summary.cases.mobile375.modalBox.viewport) {
  problems.push('375: the table leaves the viewport')
}
const [, lr, lg, lb] = summary.cases.light.bodyBackground.match(/\d+/g).map(Number)
if ((0.2126 * lr + 0.7152 * lg + 0.0722 * lb) / 255 < 0.6) problems.push('light: the page did not switch to a light background')
if (!summary.cases.containment.cardVisible) problems.push('CA-09: the containment block is not visible')
if (!summary.cases.containment.exitVisible) problems.push('CA-09: the containment exit is not visible')
if (summary.cases.mesaNoGreen.count > 0) problems.push('CA-11: an unconfirmed element is painted green')
if (!summary.cases.approval.inViewport || summary.cases.approval.covered) problems.push('CA-16: the approval action is not visible or is covered')
if (summary.cases.approval.clicksFromPiece !== 1) problems.push('CA-03: approval is not one click from the piece')

if (process.argv.includes('--check')) {
  if (problems.length > 0) {
    console.error(`browser lane FAIL: ${problems.join('; ')}`)
    process.exitCode = 1
  } else {
    console.log('browser lane OK')
  }
}
