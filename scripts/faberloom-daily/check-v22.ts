/**
 * Verifica el registro v2.2 de FaberLoom y, cuando se pide, el acta de una ola.
 *
 * Uso: `tsx scripts/faberloom-daily/check-v22.ts [--closure <ruta.md|json>]`.
 * Sale con 0 solo si el registro y el acta, si existe, son coherentes.
 */

import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateV22Closure, validateV22Registry, type V22Closure, type V22Registry } from './v22.ts'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..', '..')

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8')) as unknown

const report = (label: string, result: { ok: boolean; issues: { code: string; message: string }[] }): boolean => {
  if (result.ok) {
    console.log(`${label}: OK`)
    return true
  }
  for (const issue of result.issues) console.error(`${label}: ${issue.code} — ${issue.message}`)
  return false
}

const main = (): number => {
  const owners = readJson(resolve(here, 'owners.json')) as { agents: Record<string, unknown> }
  const registries: readonly { readonly label: string; readonly file: string }[] = [
    { label: 'registro v2.2 E1', file: 'requirements.v22.json' },
    { label: 'registro v2.2 E2', file: 'requirements.e2.json' },
    { label: 'registro v2.2 E3', file: 'requirements.e3.json' },
    { label: 'registro v2.2 E4', file: 'requirements.e4.json' },
    { label: 'registro v2.2 E5', file: 'requirements.e5.json' },
    { label: 'registro v2.2 E6', file: 'requirements.e6.json' },
  ]
  const loaded = new Map<string, V22Registry>()
  let ok = true
  for (const entry of registries) {
    const path = resolve(here, entry.file)
    if (!existsSync(path)) {
      console.log(`${entry.label}: ausente`)
      continue
    }
    const registry = readJson(path) as V22Registry
    loaded.set(registry.entrega, registry)
    ok = report(entry.label, validateV22Registry(registry, Object.keys(owners.agents))) && ok
    // A declared test is evidence only when the path exists; a typo must fail
    // the gate instead of shipping as a plausible-looking citation.
    for (const requirement of registry.requirements) {
      if (requirement.estado !== 'demostrada') continue
      if (!existsSync(resolve(repoRoot, requirement.prueba))) {
        console.error(`${entry.label}: MISSING_TEST — ${requirement.id}: ${requirement.prueba}`)
        ok = false
      }
    }
  }

  const closureFlag = process.argv.indexOf('--closure')
  if (closureFlag >= 0) {
    const path = process.argv[closureFlag + 1]
    if (path === undefined) {
      console.error('--closure necesita una ruta')
      return 2
    }
    const closure = readJson(resolve(repoRoot, path)) as V22Closure
    const entrega = /^W6\./.test(closure.ola)
      ? 'E6'
      : /^W5\./.test(closure.ola)
        ? 'E5'
        : /^W4\./.test(closure.ola) ? 'E4' : /^W3\./.test(closure.ola) ? 'E3' : /^W2\./.test(closure.ola) ? 'E2' : 'E1'
    const registry = loaded.get(entrega)
    if (registry === undefined) {
      console.error(`acta v2.2: no hay registro para ${entrega}`)
      return 1
    }
    ok = report('acta v2.2', validateV22Closure(closure, registry.revision)) && ok
  }

  return ok ? 0 : 1
}

process.exitCode = main()
