/**
 * Verifica el registro v2.2 de FaberLoom y, cuando se pide, el acta de una ola.
 *
 * Uso: `tsx scripts/faberloom-daily/check-v22.ts [--closure <ruta.md|json>]`.
 * Sale con 0 solo si el registro y el acta, si existe, son coherentes.
 */

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateV22Closure, validateV22Registry, type V22Closure, type V22Registry } from './v22.ts'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '..', '..')

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T

const report = (label: string, result: { ok: boolean; issues: { code: string; message: string }[] }): boolean => {
  if (result.ok) {
    console.log(`${label}: OK`)
    return true
  }
  for (const issue of result.issues) console.error(`${label}: ${issue.code} — ${issue.message}`)
  return false
}

const main = (): number => {
  const registry = readJson<V22Registry>(resolve(here, 'requirements.v22.json'))
  const owners = readJson<{ agents: Record<string, unknown> }>(resolve(here, 'owners.json'))

  let ok = report('registro v2.2', validateV22Registry(registry, Object.keys(owners.agents)))

  const closureFlag = process.argv.indexOf('--closure')
  if (closureFlag >= 0) {
    const path = process.argv[closureFlag + 1]
    if (path === undefined) {
      console.error('--closure necesita una ruta')
      return 2
    }
    const closure = readJson<V22Closure>(resolve(repoRoot, path))
    ok = report('acta v2.2', validateV22Closure(closure, registry.revision)) && ok
  }

  return ok ? 0 : 1
}

process.exitCode = main()
