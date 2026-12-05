/**
 * Real-board evidence over https://faberloom.ai. Reads only: it signs in with
 * the operator's own credentials (never committed), opens the shipped panels,
 * measures load, contrast, zoom and the phone layout, and writes captures.
 *
 *   $env:FABERLOOM_USER="…"; $env:FABERLOOM_PASS="…"
 *   node apps/web/prototype/real-board/capture.mjs
 *
 * The credentials stay in the process environment; this file carries none.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

// Captures carry real client data: they stay in the gitignored .artifacts tree.
const OUT = fileURLToPath(new URL('../../../../.artifacts/real-board/', import.meta.url))
mkdirSync(OUT, { recursive: true })

const user = process.env.FABERLOOM_USER?.trim()
const pass = process.env.FABERLOOM_PASS?.trim()
if (!user || !pass) throw new Error('set FABERLOOM_USER and FABERLOOM_PASS')

const BASE = 'https://faberloom.ai/'

/** WCAG contrast over painted text, same rule as the harness audit. */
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
      const c = value / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    }
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  }
  const blend = (front, back) => ({
    r: front.r * front.a + back.r * (1 - front.a),
    g: front.g * front.a + back.g * (1 - front.a),
    b: front.b * front.a + back.b * (1 - front.a),
    a: 1,
  })
  const backgroundOf = (element) => {
    let node = element
    let stack = []
    while (node instanceof Element) {
      const color = parse(getComputedStyle(node).backgroundColor)
      if (color !== null && color.a > 0) {
        stack.push(color)
        if (color.a >= 0.999) break
      }
      node = node.parentElement
    }
    let base = { r: 255, g: 255, b: 255, a: 1 }
    for (const layer of stack.reverse()) base = blend(layer, base)
    return base
  }
  const ratio = (a, b) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (light + 0.05) / (dark + 0.05)
  }
  const failures = []
  let read = 0
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const seen = new Set()
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? ''
    if (text.length === 0) continue
    const element = node.parentElement
    if (element === null || seen.has(element)) continue
    seen.add(element)
    const style = getComputedStyle(element)
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue
    const color = parse(style.color)
    if (color === null) continue
    const rect = element.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) continue
    const back = backgroundOf(element)
    const value = ratio(blend(color, back), back)
    read += 1
    const size = Number.parseFloat(style.fontSize)
    const weight = Number(style.fontWeight) || 400
    const large = size >= 24 || (size >= 18.66 && weight >= 700)
    if (value < (large ? 3 : 4.5)) failures.push({ text: text.slice(0, 60), value: Number(value.toFixed(2)) })
  }
  return { read, failureCount: failures.length, failures: failures.slice(0, 12) }
}

/** Open the Work group and one of its panels by accessible name. */
async function openPanel(page, name) {
  const group = page.getByRole('button', { name: /^Trabajo/u })
  if (await group.count() > 0 && (await group.getAttribute('aria-expanded')) !== 'true') await group.click()
  await page.getByRole('button', { name, exact: true }).first().click()
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
const errors = []
page.on('pageerror', (error) => { errors.push(String(error)) })
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text().slice(0, 240)) })

try {
  // 1. Sign in.
  await page.goto(BASE, { waitUntil: 'domcontentloaded' })
  await page.getByRole('textbox', { name: /Usuario o correo/u }).fill(user)
  await page.getByRole('textbox', { name: /Contraseña/u }).fill(pass)
  await page.getByRole('button', { name: /^Entrar$/u }).click()
  await page.waitForSelector('nav[aria-label="Paneles"], [role="navigation"][aria-label="Paneles"]', { timeout: 30_000 })

  // 2. Mesa: time from the click to the first queue card.
  const t0 = Date.now()
  await openPanel(page, 'Mesa de trabajo')
  await page.waitForSelector('nav[aria-label="Cola"] ol > li', { timeout: 45_000 })
  const loadMs = Date.now() - t0
  const mesa = await page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Cola"]')
    return {
      cards: nav?.querySelectorAll('ol > li').length ?? 0,
      total: nav?.querySelector('div span:last-child')?.textContent ?? null,
      emptyClaim: document.body.innerText.includes('Nada espera tu criterio'),
    }
  })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, 'real-board-mesa.png'), fullPage: false })
  console.log('REAL MESA', JSON.stringify({ loadMs, ...mesa }))
  console.log('CONTRAST APP MESA', JSON.stringify(await page.evaluate(contrastAudit)))

  // 3. Case as its own screen.
  await page.getByRole('button', { name: /^Revisar$/u }).first().click()
  await page.waitForSelector('[data-case-frame], [data-zone="1"]', { timeout: 30_000 })
  await page.waitForTimeout(800)
  await page.screenshot({ path: join(OUT, 'real-board-case.png'), fullPage: false })
  console.log('CONTRAST APP CASE', JSON.stringify(await page.evaluate(contrastAudit)))
  await page.getByRole('button', { name: /Lo mío|Volver/u }).first().click().catch(() => undefined)
  await page.waitForTimeout(600)

  // Real pieces: the first case shows what the projection declares. Production
  // items may carry no piece content at all, which is the finding, not a failure.
  await page.waitForSelector('nav[aria-label="Cola"] ol > li', { timeout: 30_000 })
  await page.locator('nav[aria-label="Cola"] ol > li').first().locator('button').first().click()
  const opened = await page.waitForSelector('[data-case-frame], [data-zone="1"]', { timeout: 6_000 }).then(() => true).catch(() => false)
  if (opened) {
    const piece = await page.evaluate(() => {
      const node = document.querySelector('[data-piece]')
      const text = node?.innerText ?? ''
      const certainty = document.body.innerText.match(/Certeza[^\n]*\n[^\n]*/u)
      return {
        variant: node?.getAttribute('data-piece') ?? null,
        lines: text.split('\n').filter(line => line.trim().length > 0).slice(0, 3),
        certainty: certainty?.[0]?.replace(/\n/u, ' · ') ?? null,
      }
    })
    console.log('REAL PIECE', JSON.stringify(piece))
    await page.getByRole('button', { name: /Lo mío|Volver/u }).first().click().catch(() => undefined)
    await page.waitForTimeout(500)
  } else {
    console.log('REAL PIECE', JSON.stringify({ opened: false }))
  }

  // Vista modes under measure, the space groups' width, and the list's
  // horizontal pan. Read-only: every mode opens and the reader comes back.
  try {
    await page.waitForSelector('nav[aria-label="Cola"] ol > li', { timeout: 30_000 })
    await page.getByRole('button', { name: /^Vista:/u }).first().click()
    const vista = page.getByRole('dialog')
    const views = await vista.getByRole('radio').evaluateAll(nodes =>
      nodes.map(node => node.value))
    console.log('REAL VIEWS', JSON.stringify(views))
    await vista.getByRole('radio', { name: /Por espacio/u }).evaluate(node => node.click())
    await page.waitForSelector('nav[aria-label="Sin espacio"], nav[aria-label^="Sin "], section[aria-label]', { timeout: 20_000 })
    await page.waitForTimeout(800)
    console.log('REAL SPACE WIDTH', JSON.stringify(await page.evaluate(() => {
      const queue = document.querySelector('nav[aria-label="Sin espacio"]')
        ?? document.querySelector('section[aria-label] nav[aria-label]')
      const group = queue?.closest('section') ?? null
      const container = group?.parentElement ?? null
      return {
        group: group === null ? null : Math.round(group.getBoundingClientRect().width),
        container: container === null ? null : Math.round(container.getBoundingClientRect().width),
      }
    })))
    await page.screenshot({ path: join(OUT, 'real-board-space.png'), fullPage: false })

    await page.setViewportSize({ width: 1100, height: 960 })
    await page.getByRole('button', { name: /^Vista:/u }).first().click()
    await page.getByRole('dialog').getByRole('radio', { name: /^Lista/u }).evaluate(node => node.click())
    await page.waitForSelector('table', { timeout: 20_000 })
    await page.waitForTimeout(600)
    console.log('REAL LIST PAN', JSON.stringify(await page.evaluate(() => {
      const table = document.querySelector('table')
      const scroller = table?.parentElement ?? null
      if (scroller === null) return { found: false }
      const before = scroller.scrollLeft
      scroller.scrollLeft = scroller.scrollWidth
      return {
        found: true,
        client: scroller.clientWidth,
        scroll: scroller.scrollWidth,
        pans: scroller.scrollWidth > scroller.clientWidth,
        before,
        after: scroller.scrollLeft,
      }
    })))
    await page.screenshot({ path: join(OUT, 'real-board-list.png'), fullPage: false })
    await page.setViewportSize({ width: 1440, height: 960 })
    await page.getByRole('button', { name: /^Vista:/u }).first().click()
    await page.getByRole('dialog').getByRole('radio', { name: /Por prioridad/u }).evaluate(node => node.click())
    await page.waitForTimeout(600)
    const confirmSpaces = page.getByRole('button', { name: /Confirmar espacios/u })
    if (await confirmSpaces.count() > 0) {
      await confirmSpaces.first().click()
      await page.waitForTimeout(800)
      await page.screenshot({ path: join(OUT, 'real-board-batch.png'), fullPage: false })
      await page.keyboard.press('Escape')
      await page.waitForTimeout(400)
    }

    // F08: the recovery list is a read, so opening it never changes the queue.
    await page.getByRole('button', { name: /^Vista:/u }).first().click()
    await page.getByRole('dialog').getByRole('radio', { name: /^Archivados/u }).evaluate(node => node.click())
    await page.waitForTimeout(4000)
    console.log('REAL ARCHIVED', JSON.stringify(await page.evaluate(() => {
      const list = document.querySelector('ul[aria-label="Archivados"]')
      const empty = [...document.querySelectorAll('p')].some(node => node.textContent?.includes('No hay nada archivado'))
      const pending = [...document.querySelectorAll('p')].some(node => node.textContent === 'Cargando…')
      return { list: list !== null, rows: list === null ? 0 : list.children.length, empty, pending }
    })))
    await page.screenshot({ path: join(OUT, 'real-board-archivados.png'), fullPage: false })
    await page.getByRole('button', { name: /^Vista:/u }).first().click()
    await page.getByRole('dialog').getByRole('radio', { name: /Por prioridad/u }).evaluate(node => node.click())
    await page.waitForTimeout(400)
  } catch (error) {
    console.log('REAL VIEWS', JSON.stringify({ error: String(error).slice(0, 140) }))
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined)
    await page.waitForTimeout(1500)
    await openPanel(page, 'Mesa de trabajo').catch(() => undefined)
    await page.waitForTimeout(1500)
  }

  // 4. Zoom 200 % and phone, on the assembled app.
  await page.setViewportSize({ width: 720, height: 1000 })
  await page.waitForTimeout(400)
  console.log('ZOOM 200', JSON.stringify(await page.evaluate(() => ({
    horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
    controlsOutside: [...document.querySelectorAll('button, a, input, select')]
      .filter((node) => {
        const rect = node.getBoundingClientRect()
        return rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1)
      })
      .map((node) => `${node.tagName.toLowerCase()}:${(node.getAttribute('aria-label') ?? node.textContent ?? '').trim().slice(0, 40)}`),
  }))))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, 'real-board-390.png'), fullPage: false })
  await page.evaluate(() => {
    const trigger = [...document.querySelectorAll('button[aria-haspopup="menu"]')][0]
    trigger?.click()
  })
  await page.waitForTimeout(400)
  const sheetInfo = await page.evaluate(() => {
    const menu = document.querySelector('[role="menu"]')
    if (menu === null) return null
    const rect = menu.getBoundingClientRect()
    return {
      opened: true,
      fixedBottom: Math.abs(window.innerHeight - rect.bottom) < 2,
      width: Math.round(rect.width),
      viewportWidth: window.innerWidth,
      title: menu.querySelector('p')?.textContent ?? null,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
    }
  })
  await page.screenshot({ path: join(OUT, 'real-board-390-menu.png'), fullPage: false })
  console.log('PHONE', JSON.stringify(sheetInfo))
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1440, height: 960 })

  // 5. Correo: row menu and thread header.
  await page.waitForTimeout(500)
  const emails = page.getByRole('button', { name: /^Emails/u })
  if (await emails.count() > 0 && (await emails.getAttribute('aria-expanded')) !== 'true') await emails.click()
  await page.getByRole('button', { name: /^Correo$/u }).first().click()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(OUT, 'real-board-correo.png'), fullPage: false })
  console.log('CONTRAST APP CORREO', JSON.stringify(await page.evaluate(contrastAudit)))

  // 6. Espacio.
  await openPanel(page, 'Espacios')
  await page.waitForTimeout(800)
  await page.locator('main').getByRole('button', { name: /^Muito Work$/u }).first().click()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: join(OUT, 'real-board-espacio.png'), fullPage: false })
  console.log('CONTRAST APP ESPACIO', JSON.stringify(await page.evaluate(contrastAudit)))

  // 7. Ctrl+K over the Mesa.
  await openPanel(page, 'Mesa de trabajo')
  await page.waitForTimeout(800)
  await page.keyboard.press('Control+k')
  await page.waitForSelector('[role="dialog"][aria-label="Buscar y llegar"]', { timeout: 15_000 })
  await page.getByRole('combobox', { name: 'Buscar y llegar' }).fill('proforma')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: join(OUT, 'real-board-ctrlk.png'), fullPage: false })
  console.log('CONTRAST APP CTRLK', JSON.stringify(await page.evaluate(contrastAudit)))

  // 8. The case's floating chat: it opens over the case with the item's
  // declared context. Last step, so a float that stays open cannot disturb the
  // earlier captures.
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await openPanel(page, 'Mesa de trabajo')
  // The Mesa remembers Foco: return to the queue before asking for a card.
  const backToQueue = page.getByRole('button', { name: /Lo mío/u })
  if (await backToQueue.count() > 0) await backToQueue.first().click().catch(() => undefined)
  await page.waitForSelector('nav[aria-label="Cola"] ol > li', { timeout: 30_000 })
  await page.getByRole('button', { name: /^Revisar$/u }).first().click()
  await page.waitForSelector('[data-case-frame], [data-zone="1"]', { timeout: 30_000 })
  const caseChat = page.getByRole('button', { name: /^Chat del pedido$/u })
  await caseChat.first().waitFor({ timeout: 20_000 }).catch(() => undefined)
  await page.waitForTimeout(800)
  if (await caseChat.count() === 0) {
    console.log('REAL CASE CHAT', JSON.stringify({ found: false }))
  } else {
    await caseChat.first().click()
    await page.waitForTimeout(9000)
    await page.screenshot({ path: join(OUT, 'real-board-case-chat.png'), fullPage: false })
    console.log('REAL CASE CHAT', JSON.stringify(await page.evaluate(() => {
      const conversation = [...document.querySelectorAll('section, aside, div')]
        .filter(node => (node.innerText ?? '').startsWith('Conversación'))
        .sort((a, b) => (a.innerText ?? '').length - (b.innerText ?? '').length)[0]
      const text = conversation?.innerText ?? ''
      return {
        opened: conversation !== undefined,
        seeded: text.includes('Cuenta:'),
        staleMailCard: text.includes('Vincúlalo para que su conversación'),
        header: text.split('\n').slice(0, 5).join(' | '),
      }
    })))
  }

  console.log('ERRORS', JSON.stringify(errors.slice(0, 8)))
} finally {
  await browser.close()
}
console.log('real-board captures written to', OUT)
