import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const OUT = fileURLToPath(new URL('../../../../.artifacts/real-board/', import.meta.url))
mkdirSync(OUT, { recursive: true })
const user = process.env.FABERLOOM_USER?.trim()
const pass = process.env.FABERLOOM_PASS?.trim()
if (!user || !pass) throw new Error('credentials')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
page.on('pageerror', (error) => { errors.push(String(error)) })
try {
  await page.goto('https://faberloom.ai/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('textbox', { name: /Usuario o correo/u }).fill(user)
  await page.getByRole('textbox', { name: /Contraseña/u }).fill(pass)
  await page.getByRole('button', { name: /^Entrar$/u }).click()
  await page.waitForSelector('nav[aria-label="Paneles"]', { timeout: 30_000 })
  const tools = page.getByRole('button', { name: /^Herramientas/u })
  if (await tools.count() > 0 && (await tools.getAttribute('aria-expanded')) !== 'true') await tools.click()
  await page.getByRole('button', { name: 'Conexiones', exact: true }).first().click()
  await page.getByText('Entre espacios', { exact: true }).waitFor({ timeout: 30_000 })
  await page.waitForTimeout(600)
  await page.screenshot({ path: join(OUT, 'e6-connections.png') })
  await page.getByText('Pedir conexión', { exact: true }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(OUT, 'e6-request.png') })
  await page.getByText('Recursos exportables', { exact: true }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(OUT, 'e6-resources.png') })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, 'e6-connections-390.png') })
  console.log(`ERRORS ${JSON.stringify(errors)}`)
  console.log('E6 CAPTURE OK')
} finally {
  await browser.close()
}
