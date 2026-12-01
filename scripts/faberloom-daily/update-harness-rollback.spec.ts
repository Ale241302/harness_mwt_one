/**
 * The rollback path of `scripts/update-harness.sh` must be exercised without a
 * Docker daemon: the script runs with an exported `docker` shell function that
 * records every call, so a real host is never touched. Covers the healthy
 * rollback, a missing `:prev` image, and a failed health check.
 */
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SCRIPT = join(ROOT, 'scripts', 'update-harness.sh')

/** Git Bash on Windows, or the system bash elsewhere. */
function bashPath(): string | undefined {
  const candidates = ['C:\\Program Files\\Git\\bin\\bash.exe', 'C:\\Program Files\\Git\\usr\\bin\\bash.exe', '/bin/bash', '/usr/bin/bash']
  return candidates.find(path => existsSync(path))
}

const bash = bashPath()

/** Build a throwaway repository root for one rollback run. */
function sandbox(): string {
  const root = mkdtempSync(join(tmpdir(), 'dsh-rollback-'))
  mkdirSync(join(root, 'scripts'), { recursive: true })
  writeFileSync(join(root, 'scripts', 'update-harness.sh'), readFileSync(SCRIPT))
  writeFileSync(join(root, 'docker-compose.yml'), 'services: {}\n')
  return root
}

/**
 * Run the rollback with the fake Docker function.
 * @param root - sandbox repository root.
 * @param behaviour - how the fake Docker answers `image inspect` and health.
 * @returns the process result plus the recorded Docker calls and release log.
 */
function rollback(root: string, behaviour: { prev: boolean; healthy: boolean }) {
  const log = join(root, 'docker.log')
  const driver = `
docker() {
  echo "$*" >> "$DOCKER_LOG"
  if [ "$1" = image ] && [ "$2" = inspect ]; then
    case "$3" in
      *:prev) ${behaviour.prev ? "echo 'sha256:prev'" : 'return 1'} ;;
      *) echo 'sha256:latest' ;;
    esac
    return 0
  fi
  if [ "$1" = exec ] && echo "$*" | grep -q curl; then
    ${behaviour.healthy ? 'return 0' : 'return 1'}
  fi
  if [ "$1" = exec ] && echo "$*" | grep -q bin-dsh; then
    echo '0.1.8-alpha.1'
    return 0
  fi
  return 0
}
export -f docker
HEALTH_TRIES=1 bash "$SANDBOX/scripts/update-harness.sh" --rollback
`
  const result = spawnSync(bash as string, ['-c', driver], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, DOCKER_LOG: log, SANDBOX: root, HEALTH_TRIES: '1' },
  })
  const releases = existsSync(join(root, 'RELEASES.tsv')) ? readFileSync(join(root, 'RELEASES.tsv'), 'utf8') : ''
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '', calls: existsSync(log) ? readFileSync(log, 'utf8') : '', releases }
}

const sandboxes: string[] = []
afterEach(() => {
  for (const root of sandboxes.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe.skipIf(bash === undefined)('update-harness rollback', () => {
  it('tags :prev as :latest, restarts the gateway, checks health, and records the rollback', () => {
    const root = sandbox()
    sandboxes.push(root)
    const result = rollback(root, { prev: true, healthy: true })

    expect(result.status).toBe(0)
    expect(result.calls).toContain('tag mwt-one-harness/gateway:prev mwt-one-harness/gateway:latest')
    expect(result.calls).toContain('compose up -d gateway')
    expect(result.stdout).toContain('Rollback completado y sano')
    expect(result.releases).toContain('\trollback')
    expect(result.releases).toContain('sha256:prev')
  })

  it('refuses to roll back without a :prev image', () => {
    const root = sandbox()
    sandboxes.push(root)
    const result = rollback(root, { prev: false, healthy: true })

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('no hay imagen :prev')
    expect(result.calls).not.toContain('compose up -d gateway')
  })

  it('fails when the rolled-back gateway does not pass the health check', () => {
    const root = sandbox()
    sandboxes.push(root)
    const result = rollback(root, { prev: true, healthy: false })

    expect(result.status).not.toBe(0)
    expect(result.stdout).toContain('no pasó el health check')
    expect(result.releases).not.toContain('\trollback')
  })

  it('never revives permissions: the rollback path only retags and restarts', () => {
    const root = sandbox()
    sandboxes.push(root)
    const result = rollback(root, { prev: true, healthy: true })
    expect(result.calls).not.toContain('grant')
    expect(result.calls).not.toContain('access')
  })
})
