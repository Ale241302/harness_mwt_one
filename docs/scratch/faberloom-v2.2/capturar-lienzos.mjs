/**
 * Captura los lienzos de la propuesta de pantallas sin depender de un servidor
 * externo: levanta un servidor estático local, abre cada `.dc.html` en Chromium
 * con viewport 1440 × 900 y escribe una captura del viewport y otra de la
 * página completa. No usa la aplicación: los datos son los del lienzo.
 *
 * Run:
 *   node docs/scratch/faberloom-v2.2/capturar-lienzos.mjs <carpeta> <salida> F06 F19 ...
 */
import { createServer } from 'node:http'
import { createReadStream, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { chromium } from '../../../node_modules/.pnpm/playwright@1.61.1/node_modules/playwright/index.mjs'

const dir = resolve(process.argv[2] ?? '.')
const outDir = resolve(process.argv[3] ?? 'capturas')
const ids = process.argv.slice(4)
if (ids.length === 0) throw new Error('pasá al menos un id de lienzo')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
}

const server = createServer((request, response) => {
  const path = join(dir, decodeURIComponent(request.url.split('?')[0]))
  if (!path.startsWith(dir)) return response.writeHead(403).end()
  try {
    if (!statSync(path).isFile()) return response.writeHead(404).end()
  } catch {
    return response.writeHead(404).end()
  }
  response.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' })
  createReadStream(path).pipe(response)
})

await new Promise((done) => server.listen(0, '127.0.0.1', done))
const base = `http://127.0.0.1:${server.address().port}`
mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
const page = await context.newPage()
const errors = []
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`${page.url()} :: ${message.text()}`)
})
page.on('pageerror', (error) => errors.push(`${page.url()} :: ${error.message}`))

const summary = []
for (const id of ids) {
  const url = `${base}/SP_${id}.dc.html`
  await page.goto(url, { waitUntil: 'load' })
  await page.waitForTimeout(600)
  // Un correo real del lienzo no entra a la evidencia: se sustituye antes de capturar.
  const sanitized = await page.evaluate(() => {
    const pattern = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const nodes = []
    while (walker.nextNode()) nodes.push(walker.currentNode)
    let count = 0
    for (const node of nodes) {
      node.nodeValue = node.nodeValue.replace(pattern, (email) => {
        if (email.endsWith('.example')) return email
        count += 1
        return 'cuenta@ejemplo.test'
      })
    }
    return count
  })
  const title = await page.title()
  const text = await page.evaluate(() => document.body.innerText.length)
  await page.screenshot({ path: join(outDir, `${id}-1440x900.png`) })
  await page.screenshot({ path: join(outDir, `${id}-completo.png`), fullPage: true })
  const size = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }))
  summary.push({ id, title, textChars: text, width: size.w, height: size.h, sanitized })
  console.log(`${id} ok ${size.w}x${size.h} ${text} chars, correos saneados: ${sanitized}`)
}

await browser.close()
server.close()

writeFileSync(
  join(outDir, 'capturas.json'),
  JSON.stringify({ at: new Date().toISOString(), viewport: '1440x900', lienzos: summary, consoleErrors: errors }, null, 2),
)
console.log(`errores de consola: ${errors.length}`)
