// Web e2e: the v3 Mesa over the assembled product. It boots the real FaberLoom
// rows in the shipped Web composition, seeds work through the real board
// service, and proves the E3 surface the unit lanes cannot: the list, the case
// as its own screen, the card menu, the Vista popover, the phone layout, and the
// one-click approval reaching APROBADO. Draft iteration and effect dispatch are
// exercised at the board service layer (`board-iteration`, `board-effects`);
// the v3 P13 screen does not expose those controls, so this file no longer drives
// them through a UI they were removed from.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Browser, Page } from 'playwright'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, expect, it, onTestFailed } from 'vitest'
import { launchWebScaffold, watchConsole, type WebScaffold } from './scaffold.ts'
import { connectFreshWorkspace, newEnglishPage, saveFailureShot } from './support.ts'
import type { FaberLoomBoard, FaberLoomBoardItemId } from '@deepseek-ai/dsh-faberloom-board'
import { DECLARED_CHECKS } from '@deepseek-ai/dsh-faberloom-board'

const OVERLAY = fileURLToPath(new URL('./mesa-panel.overlay.yml', import.meta.url))
const BUNDLE = fileURLToPath(new URL('../../../packages/bundle/faberloom-app/package.json', import.meta.url))
const CAPTURES = fileURLToPath(new URL('../../../docs/scratch/faberloom-daily-work/evidence/W3/captures/', import.meta.url))
const CAPTURES_W4 = fileURLToPath(new URL('../../../docs/scratch/faberloom-daily-work/evidence/W4/captures/', import.meta.url))
const TITLE = 'PF 9001-2026 - Cuenta Demo'
const LONG_ACCOUNT = 'Distribuidora de Cuentas Largas S.A. - Honduras - cuenta con nombre largo'

/**
 * Mount the confirmation controls a deployment supplies. Without them the board
 * refuses a proforma approval with CHECK_UNAVAILABLE (ADR-003); every control
 * reports ok so the single approve control takes the one-click path.
 */
function mountChecks(board: FaberLoomBoard): void {
  for (const definition of DECLARED_CHECKS['proforma'] ?? []) {
    board.registerCheck('proforma', definition.id, async () => ({
      status: 'ok' as const,
      source: 'e2e.source',
      sourceVersion: '1',
      checkedAt: new Date().toISOString(),
      fields: [],
    }), { class: definition.class })
  }
}

describe('web e2e: WorkLoom Mesa', () => {
  let scaffold: WebScaffold
  let browser: Browser
  let page: Page
  let tripwire: ReturnType<typeof watchConsole>
  let board: FaberLoomBoard
  const actor = { id: 'e2e@mwt.one', companyId: 'mwt' }
  let itemId: FaberLoomBoardItemId

  beforeAll(async () => {
    mkdirSync(CAPTURES, { recursive: true })
    mkdirSync(CAPTURES_W4, { recursive: true })
    scaffold = await launchWebScaffold({
      extraOverlayPath: OVERLAY,
      extraInstallAnchors: [BUNDLE],
    })
    board = (scaffold.ctx as unknown as { faberloomBoard: FaberLoomBoard }).faberloomBoard
    mountChecks(board)
    const item = await board.submit(actor, {
      runId: 'run-pf-9001',
      idempotencyKey: 'pf-9001-2026',
      businessKey: 'PF 9001-2026',
      title: TITLE,
      summary: 'Proforma DDP, 100 pares, USD 1.000,00, crédito 30 días.',
      evidence: ['OC 9001', 'PO 9001', 'PF 9001-2026'],
      artifactType: 'proforma',
      accountRef: 'Cuenta Demo',
      // Declaring the effect is what makes the stage OFFERED instead of BLOCKED:
      // the decision carries exactly one approve action.
      content: {
        // E4: the certainty record the producer writes once; the screen reads
        // it and never recomputes the number on open.
        _caseP13Certainty: {
          percent: 82,
          basePercent: 82,
          tone: 'measured',
          version: 'certainty-v1',
          reasons: 'historial 12 decisiones · cobertura 90 % · fórmula certainty-v1',
          adjustment: null,
        },
        _approvalEffects: [{
          id: 'mail-out',
          kind: 'mail.send',
          label: 'Correo a Calzados Serra Alta',
          recipient: 'Calzados Serra Alta',
          reversible: true,
          written: 'Renglón en el log del expediente 7412-2026',
        }],
      },
    })
    itemId = item.id
    await board.setSeverity(actor, item.id, 'HIGH', 'HUMAN')

    // A second item whose account name is long enough to widen the Vista
    // popover if the filter selects do not ellipsize.
    const longItem = await board.submit(actor, {
      runId: 'run-pf-9005',
      idempotencyKey: 'pf-9005-2026',
      businessKey: 'PF 9005-2026',
      title: 'PF 9005-2026 - Cuenta larga',
      summary: 'Proforma DDP, 10 pares, USD 100,00.',
      evidence: ['OC 9005', 'PF 9005-2026'],
      artifactType: 'proforma',
      accountRef: LONG_ACCOUNT,
      // A prepared proposal declares its piece; the case frame is its screen.
      content: {
        from: LONG_ACCOUNT,
        subject: 'Proforma PF 9005-2026',
        language: 'es',
      },
    })
    await board.setSeverity(actor, longItem.id, 'LOW', 'HUMAN')

    // A critical item so the scope chip has something to narrow to.
    const criticalItem = await board.submit(actor, {
      runId: 'run-pf-9007',
      idempotencyKey: 'pf-9007-2026',
      businessKey: 'PF 9007-2026',
      title: 'PF 9007-2026 - Critico',
      summary: 'Proforma DDP, 5 pares, USD 50,00.',
      evidence: ['OC 9007', 'PF 9007-2026'],
      artifactType: 'proforma',
      accountRef: 'Cuenta Demo',
    })
    await board.setSeverity(actor, criticalItem.id, 'CRITICAL', 'HUMAN')

    browser = await chromium.launch()
    page = await newEnglishPage(browser)
    tripwire = watchConsole(page)
    await page.goto(scaffold.authenticatedUrl, { waitUntil: 'load' })
    await page.waitForSelector('[class*="frame"]', { timeout: 30_000 })
    await connectFreshWorkspace(page, scaffold.workspaceCwd)
  }, 180_000)

  afterAll(async () => {
    await browser?.close()
    await scaffold?.close()
  })

  /** Reach the Mesa from wherever the app currently is. */
  async function openQueue(): Promise<void> {
    // A drawer or a sheet can leave a modal mask over the rail; dismiss it first.
    const mask = page.locator('[class*="mask"]').first()
    if (await mask.isVisible().catch(() => false)) {
      // Clicking the backdrop is the user's gesture that closes a drawer.
      await mask.click({ position: { x: 4, y: 4 } }).catch(() => undefined)
      await mask.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => undefined)
    }
    const back = page.getByRole('button', { name: /← (My items|Lo mío)/u })
    if (await back.count() > 0) {
      await back.first().click()
    } else {
      const board = page.getByRole('button', { name: /Work bench|Mesa de trabajo/u }).first()
      // The left rail groups panels in accordions; the Mesas row lives under
      // "Work" and is hidden until that group opens.
      if (!(await board.isVisible().catch(() => false))) {
        const workGroup = page.locator('button[aria-expanded="false"]')
          .filter({ hasText: /^\s*(Work|Trabajo)\s*\d*\s*$/u })
        if (await workGroup.count() > 0) await workGroup.first().click()
      }
      await board.click()
    }
    // The Mesa remembers the last view; forcing the priority view is what
    // restores the queue rail after any other view.
    const viewButton = page.locator('button').filter({ hasText: /^(View|Vista):/u }).first()
    await viewButton.waitFor({ timeout: 20_000 })
    const label = (await viewButton.innerText()).trim()
    if (!/By priority|Por prioridad/u.test(label)) {
      await viewButton.click()
      const dialog = page.getByRole('dialog')
      await dialog.evaluate(node => { node.scrollTop = 0 })
      // A controlled radio: the gesture on its label changes the view and the
      // catalog closes, so wait for the queue instead of a checked state.
      await dialog.getByText(/By priority|Por prioridad/u).first().click()
      await page.keyboard.press('Escape').catch(() => undefined)
    }
    await page.waitForSelector('nav[aria-label="Queue"], nav[aria-label="Cola"]', { timeout: 20_000 })
  }

  /** Open one item in its own screen and wait for the case frame. */
  async function openCase(title: string): Promise<void> {
    await openQueue()
    await page.getByText(title, { exact: false }).first().click()
    await page.waitForSelector('[data-case-frame], [data-zone="1"]', { timeout: 20_000 })
  }

  it('lists one card per work with its account', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-list'))
    await openQueue()
    // The first board read can land after the nav mounts; wait for both seeded
    // titles instead of counting an empty rail.
    await page.getByText(TITLE, { exact: false }).first().waitFor({ timeout: 45_000 })
    await page.getByText('PF 9005-2026', { exact: false }).first().waitFor({ timeout: 45_000 })
    await page.getByText('PF 9007-2026', { exact: false }).first().waitFor({ timeout: 45_000 })
    const cards = page.locator('nav[aria-label="Queue"] ol > li, nav[aria-label="Cola"] ol > li')
    await expect.poll(async () => await cards.count(), { timeout: 20_000 }).toBe(3)
    expect(await page.getByText(TITLE, { exact: false }).count()).toBeGreaterThan(0)
    expect(await page.getByText('Cuenta Demo', { exact: false }).count()).toBeGreaterThan(0)
    // The list reads the same store the seed wrote: it is not fixture data.
    const stored = await board.get(actor, itemId)
    expect(stored.title).toBe(TITLE)
    expect(stored.state).toBe('PENDIENTE_CRITERIO')
    await page.screenshot({ path: join(CAPTURES, 'app-real-list.png') })
  }, 120_000)

  it('filters the queue from the scope chips', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-scope-filter'))
    await openQueue()
    const cards = page.locator('nav[aria-label="Queue"] ol > li, nav[aria-label="Cola"] ol > li')
    const critical = page.getByRole('button', { name: /Critical: |Críticos: /u }).first()
    await critical.click()
    await expect.poll(async () => await cards.count(), { timeout: 20_000 }).toBe(1)
    await expect.poll(async () => await page.getByText('PF 9001-2026', { exact: false }).count())
      .toBe(0)
    await expect.poll(async () => await page.getByText('PF 9007-2026', { exact: false }).count())
      .toBeGreaterThan(0)
    // The same chip clears the filter it set.
    await critical.click()
    await expect.poll(async () => await cards.count(), { timeout: 20_000 }).toBe(3)
  }, 120_000)

  it('opens the case as its own screen and returns with the link', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-case'))
    await openCase(TITLE)
    // The case owns the screen: the Mesa counters and the visit banner are gone.
    expect(await page.getByText('Since your last visit', { exact: false }).count()).toBe(0)
    expect(await page.locator('[data-case-decide]').count()).toBe(1)
    // E4: the certainty needle reads the stored record, not a recomputation.
    await page.getByText('82 %').first().waitFor({ state: 'visible', timeout: 20_000 })
    await page.screenshot({ path: join(CAPTURES_W4, 'aguja.png') })
    await page.screenshot({ path: join(CAPTURES, 'app-real-case.png') })
    await page.getByRole('button', { name: '← My items' }).first().click()
    await page.waitForSelector('nav[aria-label="Queue"], nav[aria-label="Cola"]', { timeout: 20_000 })
    expect(await page.locator('[data-case-frame]').count()).toBe(0)
  }, 120_000)

  it('stacks each property label over its control', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-properties'))
    // The critical item declares no prepared piece, so it opens the classic
    // detail: the one that shows the labeled property row.
    await openCase('PF 9007-2026')
    const stacked = await page.evaluate(() => {
      const container = document.querySelector('[class*="mesaProperties"]')
      if (container === null) return null
      return [...container.querySelectorAll(':scope > label')].map((label) => {
        const caption = label.querySelector('span')
        const control = label.querySelector('select, input')
        if (caption === null || control === null) return { caption: null, stacked: false }
        const top = caption.getBoundingClientRect()
        const below = control.getBoundingClientRect()
        return { caption: caption.textContent, stacked: below.top >= top.bottom - 1 }
      })
    })
    expect(stacked).not.toBeNull()
    expect(stacked!.length).toBeGreaterThan(0)
    // A label beside its select reads as one run-on line and hides where each
    // field starts, so every caption must sit above its control.
    expect(stacked!.filter(entry => !entry.stacked).map(entry => entry.caption)).toEqual([])
  }, 120_000)

  it('opens the card menu inside the viewport and returns focus on Escape', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-menu'))
    await openQueue()
    const trigger = page.getByRole('button', { name: 'More task actions' }).first()
    await trigger.click()
    await page.waitForSelector('[role="menu"]', { timeout: 10_000 })
    const fit = await page.evaluate(() => {
      const menu = document.querySelector('[role="menu"]')
      if (menu === null) return null
      const rect = menu.getBoundingClientRect()
      return {
        right: Math.round(rect.right),
        viewport: window.innerWidth,
        height: Math.round(rect.height),
      }
    })
    expect(fit).not.toBeNull()
    expect(fit!.right).toBeLessThanOrEqual(fit!.viewport)
    expect(fit!.height).toBeGreaterThan(0)
    await page.keyboard.press('Escape')
    await page.waitForSelector('[role="menu"]', { state: 'detached', timeout: 10_000 })
    await expect.poll(async () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? ''))
      .toBe('More task actions')
  }, 120_000)

  it('keeps the Vista popover inside its width with a long account name', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-vista'))
    await openQueue()
    await page.locator('button').filter({ hasText: /^(View|Vista):/u }).first().click()
    await page.waitForSelector('[role="dialog"]', { timeout: 10_000 })
    const vista = await page.evaluate(() => {
      const popover = document.querySelector('[role="dialog"]')
      if (popover === null) return null
      const rect = popover.getBoundingClientRect()
      const selects = [...popover.querySelectorAll('select')]
      return {
        // `overflow-x: clip` means there is no horizontal scroll container even
        // when a long option widens scrollWidth.
        overflowX: getComputedStyle(popover).overflowX,
        right: Math.round(rect.right),
        viewport: window.innerWidth,
        clippedSelects: selects.filter(select => select.scrollWidth > select.clientWidth + 1).length,
      }
    })
    expect(vista).not.toBeNull()
    // With `overflow: clip auto` the computed cross-axis is `hidden`; either way
    // there is no horizontal scroll container.
    expect(['clip', 'hidden']).toContain(vista!.overflowX)
    expect(vista!.right).toBeLessThanOrEqual(vista!.viewport)
    expect(vista!.clippedSelects).toBe(0)
    await page.keyboard.press('Escape')
  }, 120_000)

  it('approves the offered stage from its single filled control', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-decide'))
    await openCase(TITLE)
    await page.waitForSelector('[data-case-frame]', { timeout: 20_000 })
    const decide = page.locator('[data-case-decide]')
    const approve = decide.getByRole('button', { name: /Approve stage|Aprobar la etapa/u })
    expect(await approve.count()).toBe(1)
    // The board will only accept the approval that names the reviewed
    // fingerprint; prove the projection the screen reads carries it.
    const view = (scaffold.ctx as unknown as {
      faberloomView: { caseP13: (id: string) => Promise<{ decision: { fingerprint?: string | null } } | undefined> }
    }).faberloomView
    const projection = await view.caseP13(String(itemId))
    expect(projection?.decision.fingerprint).toBeTruthy()
    // Exactly one filled control in the whole frame, and it is this one.
    expect(await page.locator('[data-case-frame] button[data-variant="primary"]').count()).toBe(1)
    await approve.click()
    // This seed reports every confirmation control as ok, so the single click
    // takes the direct approval path. A dialog would mean a difference was found.
    const confirm = page.getByRole('button', { name: /^(Confirm|Confirmar)$/u })
    if (await confirm.count() > 0) await confirm.first().click()
    await expect.poll(async () => (await board.get(actor, itemId)).state, { timeout: 20_000 })
      .toBe('APROBADO')
  }, 120_000)

  it('keeps the case usable at 390 px without horizontal overflow', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-390'))
    // The first item is approved by now; the second one keeps the queue usable.
    await openCase('PF 9005-2026')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false)
    expect(await page.locator('[data-case-decide]').count()).toBe(1)
    await page.screenshot({ path: join(CAPTURES, 'app-real-390.png') })
    expect(tripwire.pageErrors).toEqual([])
    await page.setViewportSize({ width: 1600, height: 1000 })
    // At 390 the rail is a drawer with a modal mask; close it before the next
    // scenario asks for the rail.
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }, 120_000)

/** WCAG contrast over the text the product panel paints (the shell logotype is a mark). */
async function panelContrast(): Promise<{ read: number; failures: string[] }> {
  return page.evaluate(() => {
    const parse = (value: string) => {
      const match = (value ?? '').match(/rgba?\(([^)]+)\)/u)
      if (match === null) return null
      const parts = (match[1] ?? '').split(/[ ,/]+/u).filter(Boolean).map(Number)
      if (parts.length < 3 || parts.some(Number.isNaN)) return null
      const [r = 0, g = 0, b = 0, a = 1] = parts
      return { r, g, b, a }
    }
    const luminance = ({ r, g, b }: { r: number; g: number; b: number }) => {
      const channel = (value: number) => {
        const c = value / 255
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    }
    const blend = (front: { r: number; g: number; b: number; a: number }, back: { r: number; g: number; b: number; a: number }) => ({
      r: front.r * front.a + back.r * (1 - front.a),
      g: front.g * front.a + back.g * (1 - front.a),
      b: front.b * front.a + back.b * (1 - front.a),
      a: 1,
    })
    const backgroundOf = (element: Element) => {
      let node: Element | null = element
      const stack: { r: number; g: number; b: number; a: number }[] = []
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
    const ratio = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) => {
      const values = [luminance(a), luminance(b)].sort((x, y) => y - x)
      return ((values[0] ?? 0) + 0.05) / ((values[1] ?? 0) + 0.05)
    }
    const root = document.querySelector('main') ?? document.body
    const failures: string[] = []
    let read = 0
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const seen = new Set<Element>()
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
      if (value < (large ? 3 : 4.5)) failures.push(`${text.slice(0, 40)} ${value.toFixed(2)}`)
    }
    return { read, failures: failures.slice(0, 10) }
  })
}

  it('measures contrast and 200 % zoom on the assembled panel', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-measure'))
    await openQueue()
    const audit = await panelContrast()
    expect(audit.read).toBeGreaterThan(20)
    expect(audit.failures).toEqual([])

    // 200 % of a 1440-wide window is the 720-wide layout.
    await page.setViewportSize({ width: 720, height: 1000 })
    await page.waitForTimeout(400)
    const zoom = await page.evaluate(() => {
      const main = document.querySelector('main') ?? document.body
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        outside: [...main.querySelectorAll('button, a, input, select')].filter((node) => {
          const rect = node.getBoundingClientRect()
          return rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1)
        }).length,
      }
    })
    expect(zoom.overflow).toBe(false)
    expect(zoom.outside).toBe(0)

    // 390: the card menu is the phone bottom sheet V3_10 draws.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForTimeout(400)
    await page.locator('main button[aria-haspopup="menu"]').first().click()
    await page.waitForTimeout(300)
    const sheet = await page.evaluate(() => {
      const menu = document.querySelector('[role="menu"]')
      if (menu === null) return null
      const rect = menu.getBoundingClientRect()
      return {
        fixedBottom: Math.abs(window.innerHeight - rect.bottom) < 2,
        fullWidth: Math.abs(rect.width - document.documentElement.clientWidth) < 2,
        title: menu.querySelector('p')?.textContent ?? '',
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }
    })
    await page.screenshot({ path: join(CAPTURES, 'app-real-390-menu.png') })
    // Restore the viewport before asserting, so a failure never leaves the next
    // scenario at 390 with the sheet open.
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.waitForTimeout(300)
    expect(sheet).not.toBeNull()
    expect(sheet?.fixedBottom).toBe(true)
    expect(sheet?.fullWidth).toBe(true)
    expect((sheet?.title ?? '').trim().length).toBeGreaterThan(0)
    expect(sheet?.overflow).toBe(false)
    expect(tripwire.pageErrors).toEqual([])
  }, 120_000)

  it('offers no Review together view and pans the list sideways when its columns need room', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-list-pan'))
    await openQueue()
    await page.getByRole('button', { name: 'View: By priority' }).first().click()
    const dialog = page.getByRole('dialog')
    const views = await dialog.getByRole('radio')
      .evaluateAll(nodes => nodes.map(node => (node as HTMLInputElement).value))
    expect(views).not.toContain('revisar')

    await page.setViewportSize({ width: 1024, height: 900 })
    await dialog.getByRole('radio', { name: /^List/u })
      .evaluate(node => (node as HTMLInputElement).click())
    await page.waitForSelector('table', { timeout: 20_000 })
    await page.waitForTimeout(300)
    const pan = await page.evaluate(() => {
      const table = document.querySelector('table')
      const scroller = table?.parentElement ?? null
      if (scroller === null) return null
      scroller.scrollLeft = scroller.scrollWidth
      return { client: scroller.clientWidth, scroll: scroller.scrollWidth, left: scroller.scrollLeft }
    })
    expect(pan).not.toBeNull()
    // The seven columns keep their content width; the card owns the pan.
    expect(pan?.scroll ?? 0).toBeGreaterThan(pan?.client ?? 0)
    expect(pan?.left ?? 0).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false)
    await page.setViewportSize({ width: 1600, height: 1000 })
    await page.screenshot({ path: join(CAPTURES, 'app-real-list.png') })
  }, 120_000)

  it('creates a task from the Mesa entry through the real board', async () => {
    onTestFailed(() => saveFailureShot(page, 'web-e2e-mesa-create'))
    await openQueue()
    await page.getByRole('button', { name: 'New task' }).first().click()
    const sheet = page.getByRole('dialog')
    await sheet.getByLabel('Title', { exact: true }).fill('PF 9006-2026 - Cuenta Demo')
    await sheet.getByRole('button', { name: 'Create', exact: true }).click()
    await sheet.getByText('created once', { exact: false }).waitFor({ timeout: 20_000 })
    await page.keyboard.press('Escape')
    await openQueue()
    await page.getByText('PF 9006-2026 - Cuenta Demo', { exact: false }).first().waitFor({ timeout: 20_000 })
  }, 120_000)
})
