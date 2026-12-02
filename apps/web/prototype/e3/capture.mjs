/**
 * Evidence capture for E3. It builds nothing: run the Vite build first, then this
 * script serves `dist` and writes the captures the wave's contract names.
 *
 *   cd apps/web
 *   corepack pnpm exec vite build --config prototype/e3/vite.config.ts
 *   node prototype/e3/capture.mjs
 *
 * The page mounts the real PriorityScale, SinceLastVisit, V3Menu and reference
 * components over the product tokens; it is an evidence harness, not a second
 * product surface.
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
await new Promise((done, fail) => {
  server.on('error', fail)
  server.listen(0, '127.0.0.1', done)
})
const address = server.address()
if (address === null || typeof address === 'string') throw new Error('no port')
const base = `http://127.0.0.1:${address.port}/`

const browser = await chromium.launch({ headless: true, args: ['--disable-gpu', '--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', (error) => { errors.push(String(error)) })

async function open(theme) {
  await page.goto(`${base}?theme=${theme}`, { waitUntil: 'networkidle' })
}

async function openCase(theme) {
  await page.goto(`${base}?theme=${theme}&case=p13`, { waitUntil: 'networkidle' })
}

async function shot(name) {
  await page.screenshot({ path: `${OUT}/${name}`, fullPage: false })
}

await open('light')
await shot('mesa-1440-light.png')

await page.getByRole('button', { name: 'Más acciones de la tarea' }).first().click()
await shot('mesa-1440-menu.png')
await page.keyboard.press('Escape')

await page.getByRole('button', { name: /nuevas/i }).first().click()
await shot('mesa-1440-ultima-visita.png')
await page.getByRole('button', { name: 'Volver' }).click()

await page.evaluate(() => { document.body.focus() })
let focused = false
for (let i = 0; i < 60; i += 1) {
  await page.keyboard.press('Tab')
  const label = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')
  if (label === 'Ajustar prioridad') { focused = true; break }
}
if (!focused) throw new Error('the priority trigger never took keyboard focus')
await shot('mesa-1440-foco.png')

await page.setViewportSize({ width: 1440, height: 900 })
await page.evaluate(() => { document.body.style.zoom = '2' })
await shot('mesa-1440-zoom200.png')
await page.evaluate(() => { document.body.style.zoom = '' })

await page.setViewportSize({ width: 1024, height: 768 })
await open('light')
await shot('mesa-1024-light.png')

await page.setViewportSize({ width: 390, height: 844 })
await open('light')
await shot('mesa-390-light.png')

await page.setViewportSize({ width: 1440, height: 900 })
await open('dark')
await shot('mesa-1440-dark.png')

// P13 case frame: the six zones at the sizes the contract names.
await page.setViewportSize({ width: 1440, height: 900 })
await openCase('light')
await shot('case-1440-light.png')

await page.getByRole('button', { name: 'Más acciones del caso' }).click()
await shot('case-1440-chain.png')
await page.keyboard.press('Escape')

await page.getByRole('tab', { name: 'Historial' }).click()
await shot('case-1440-history.png')
await page.getByRole('tab', { name: 'Respaldo' }).click()
await page.getByText('Dibujo').click()
await shot('case-1440-drawing.png')

await page.setViewportSize({ width: 1024, height: 768 })
await openCase('light')
await shot('case-1024-light.png')

await page.setViewportSize({ width: 390, height: 844 })
await openCase('light')
await shot('case-390-light.png')

await page.setViewportSize({ width: 1440, height: 900 })
await openCase('dark')
await shot('case-1440-dark.png')

// W3.6 · the four surfaces over the Mesa shell.
async function openW36(surface, variant, theme) {
  await page.goto(`${base}?theme=${theme}&w36=${surface}&state=${variant}`, { waitUntil: 'networkidle' })
}

await page.setViewportSize({ width: 1440, height: 900 })
await openW36('reminder', 'empty', 'light')
await shot('w36-reminder-1440-light.png')
await page.getByRole('button', { name: 'Guardar' }).click()
await shot('w36-reminder-1440-por-confirmar.png')
await page.waitForTimeout(1800)
await shot('w36-reminder-1440-confirmado.png')
await openW36('reminder', 'suspended', 'light')
await shot('w36-reminder-1440-bloqueado.png')
await openW36('reminder', 'set', 'dark')
await shot('w36-reminder-1440-dark.png')
await page.setViewportSize({ width: 390, height: 844 })
await openW36('reminder', 'empty', 'light')
await shot('w36-reminder-390-light.png')

await page.setViewportSize({ width: 1440, height: 900 })
await openW36('review', '', 'light')
await shot('w36-review-1440-light.png')
await page.getByRole('button', { name: /Fila 4/u }).click()
await shot('w36-review-1440-advertencia.png')
await page.getByRole('checkbox').check()
await page.getByRole('button', { name: 'Aprobar v1' }).click()
await shot('w36-review-1440-por-confirmar.png')
await page.waitForTimeout(1800)
await shot('w36-review-1440-aprobado.png')
await openW36('review', '', 'dark')
await shot('w36-review-1440-dark.png')
await page.setViewportSize({ width: 390, height: 844 })
await openW36('review', '', 'light')
await shot('w36-review-390-light.png')

await page.setViewportSize({ width: 1440, height: 900 })
await openW36('spaces', '', 'light')
await shot('w36-spaces-1440-light.png')
await page.getByRole('button', { name: 'Aplicar 9 filas' }).click()
await page.waitForTimeout(1800)
await shot('w36-spaces-1440-resultados.png')
await openW36('spaces', '', 'dark')
await shot('w36-spaces-1440-dark.png')
await page.setViewportSize({ width: 390, height: 844 })
await openW36('spaces', '', 'light')
await shot('w36-spaces-390-light.png')

await page.setViewportSize({ width: 1440, height: 900 })
await openW36('create', '', 'light')
await shot('w36-create-1440-light.png')
await page.getByRole('button', { name: 'Crear', exact: true }).click()
await page.waitForTimeout(1800)
await shot('w36-create-1440-creado.png')
await openW36('create', '', 'dark')
await shot('w36-create-1440-dark.png')
await page.setViewportSize({ width: 390, height: 844 })
await openW36('create', '', 'light')
await shot('w36-create-390-light.png')

// W3.2/W3.3/W3.4 · surfaces the Mesa harness does not compose.
async function openSurface(surface, theme) {
  await page.goto(`${base}?theme=${theme}&surface=${surface}`, { waitUntil: 'networkidle' })
}

await page.setViewportSize({ width: 1440, height: 900 })
await openSurface('view', 'light')
await page.getByRole('button', { name: /^Vista:/u }).click()
await shot('mesa-1440-vista.png')
await page.getByRole('dialog').evaluate((node) => { node.scrollTop = node.scrollHeight })
await shot('mesa-1440-vista-filtros.png')
await openSurface('view', 'dark')
await page.getByRole('button', { name: /^Vista:/u }).click()
await shot('mesa-1440-vista-dark.png')

await openSurface('notices', 'light')
await shot('avisos-1440-light.png')
await openSurface('notices', 'dark')
await shot('avisos-1440-dark.png')

await openSurface('mail-menu', 'light')
await page.getByRole('button', { name: 'Más acciones del correo' }).click()
await shot('correo-1440-menu.png')
await openSurface('space-menu', 'light')
await page.getByRole('button', { name: 'Más acciones del espacio' }).click()
await shot('espacio-1440-menu.png')

await openSurface('ctrlk', 'light')
await page.locator('input[type="search"], input[type="text"]').first().fill('proforma 7512')
await page.getByText('Aprobar la etapa 3', { exact: false }).first().waitFor()
await shot('ctrlk-1440-light.png')
await openSurface('ctrlk', 'dark')
await page.locator('input[type="search"], input[type="text"]').first().fill('proforma 7512')
await page.getByText('Aprobar la etapa 3', { exact: false }).first().waitFor()
await shot('ctrlk-1440-dark.png')

console.log(JSON.stringify({ errors, out: OUT }, null, 2))
await browser.close()
await new Promise((done) => { server.close(done) })
