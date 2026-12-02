/**
 * Faberloom · gateway de autenticación y supervisor de dsh por usuario.
 *
 * - Valida email/password contra la consola MWT.ONE (/api/auth/login/).
 * - Arranca y supervisa un proceso `dsh` aislado por usuario (DSH_HOME propio).
 * - Inyecta la identidad del usuario en el MCP de la consola por headers.
 * - Proxya todo (HTTP + WebSocket) al dsh del usuario autenticado.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

import express from 'express'
import httpProxy from 'http-proxy'

import { createBoardPool, installBoardApi } from './board-api.mjs'
import { installMirrorRoute } from './mirror-route.mjs'
import { installLlmProxy, LLM_RATE_LIMIT_PER_MIN } from './llm-proxy.mjs'
import { mcpRateLimitError } from './rate-limits.mjs'
import { trustProxyHops } from './trust-proxy.mjs'
import { installDesktopMcpBridge } from './desktop-mcp-route.mjs'
import { repairWorkspaceOrder } from './workspace-registry.mjs'
import {
  adoptHomeOwnership,
  assignTenantUid,
  readTenantUidTable,
  uidForHomeId,
  writeTenantUidTable,
} from './tenant-uids.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Lee un secreto desde `<NAME>_FILE` (Docker secret / archivo montado) y, si no
// existe, desde `<NAME>` en el entorno. Los secretos nunca se escriben en los
// archivos de parche por usuario: allí se referencian como `!!js process.env.*`.
function readSecret(name) {
  const file = process.env[`${name}_FILE`]
  if (file) {
    try {
      return fs.readFileSync(file, 'utf8').trim()
    } catch (err) {
      console.error(`[gateway] FATAL: no se pudo leer ${name}_FILE (${file}): ${err.message}`)
      process.exit(1)
    }
  }
  return process.env[name] || ''
}

/**
 * Whether the local shell sandbox can confine commands. The base profile's
 * Linux chain is bubblewrap then Landlock; the Landlock launcher is not shipped
 * in this image, so only bubblewrap is probed. A failed probe (missing binary or
 * a host that blocks unprivileged user namespaces) yields `danger-full-access`,
 * which the profile accepts without a backend.
 * @returns `workspace-write` when the sandbox works, otherwise `danger-full-access`.
 */
function detectSandboxMode() {
  try {
    const probe = spawnSync('bwrap', [
      '--ro-bind', '/', '/', '--dev', '/dev', '--unshare-pid', '--proc', '/proc', '--die-with-parent', '--', 'true',
    ], { timeout: 5000, stdio: 'ignore' })
    if (probe.status === 0) return 'workspace-write'
  } catch { /* sin bwrap usable: se usa ejecución sin confinar */ }
  return 'danger-full-access'
}

// ── Presentación de tools (Code Mode) ─────────────────────────────────
// El bundle base monta `tools` sin config, así que el modo por defecto es
// `native`. Un piloto recibe en su parche una fila `tools` con `mode: both`
// (tools nativas y registro PTC) o `ptc` (solo PTC); `HARNESS_TOOLS_MODE_USERS`
// limita el cambio a los correos nombrados y vacío lo aplica a todos.
const TOOLS_MODES = new Set(['native', 'both', 'ptc'])

/**
 * Valida `HARNESS_TOOLS_MODE`. Sin valor el modo es `native`; un valor
 * desconocido falla en vez de degradar en silencio.
 * @param {string | undefined} value - valor leído del entorno.
 * @returns {'native' | 'both' | 'ptc'} el modo validado.
 */
function parseToolsMode(value) {
  const mode = String(value ?? '').trim().toLowerCase()
  if (mode.length === 0) return 'native'
  if (!TOOLS_MODES.has(mode)) {
    throw new Error(`HARNESS_TOOLS_MODE no válido: '${String(value)}' (valores: native, both, ptc)`)
  }
  return mode
}

/**
 * Lista de pilotos de `HARNESS_TOOLS_MODE_USERS`: correos separados por comas,
 * sin distinción de mayúsculas ni de espacios alrededor. Lista vacía = todos.
 * @param {string | undefined} value - valor leído del entorno.
 * @returns {Set<string>} correos normalizados a minúsculas.
 */
function parseToolsModeUsers(value) {
  return new Set(
    String(value ?? '')
      .split(',')
      .map(entry => entry.trim().toLowerCase())
      .filter(entry => entry.length > 0),
  )
}

/**
 * Modo de presentación de tools de un usuario: el del despliegue salvo que haya
 * lista de pilotos y el usuario no esté en ella.
 * @param {string} email - correo autenticado.
 * @param {'native' | 'both' | 'ptc'} mode - modo del despliegue.
 * @param {Set<string>} pilots - correos del piloto; vacío = todos.
 * @returns {'native' | 'both' | 'ptc'} modo que recibe el parche del usuario.
 */
function toolsModeFor(email, mode, pilots) {
  if (pilots.size === 0) return mode
  return pilots.has(String(email ?? '').trim().toLowerCase()) ? mode : 'native'
}

// ── OCR de adjuntos ───────────────────────────────────────────────────
// `FABERLOOM_OCR` elige el camino de OCR de `tool-faberloom` y `faberloom-view`
// y viaja en su fila `ocr`. Los binarios locales están en la imagen, así que
// sin valor el despliegue usa `local`. `ANYDOC_OCR` es otra palanca: solo
// gobierna el camino `hosted` de anydoc.
const OCR_MODES = new Set(['off', 'local', 'hosted'])

/**
 * Valida `FABERLOOM_OCR`. Sin valor el modo es `local`; un valor desconocido
 * falla en vez de dejar a los módulos con un OCR que nadie pidió.
 * @param {string | undefined} value - valor leído del entorno.
 * @returns {'off' | 'local' | 'hosted'} el modo validado.
 */
function parseFaberloomOcr(value) {
  const mode = String(value ?? '').trim().toLowerCase()
  if (mode.length === 0) return 'local'
  if (!OCR_MODES.has(mode)) {
    throw new Error(`FABERLOOM_OCR no válido: '${String(value)}' (valores: off, local, hosted)`)
  }
  return mode
}

/**
 * Fila `tools` del parche. `native` devuelve la cadena vacía: ese usuario
 * conserva el parche del bundle base sin un solo byte distinto.
 * @param {'native' | 'both' | 'ptc'} mode - modo resuelto del usuario.
 * @returns {string} bloque YAML, o cadena vacía en `native`.
 */
function renderToolsEntry(mode) {
  if (mode === 'native') return ''
  // La jaula se escribe como `nodeExecutable` solo cuando el despliegue tiene
  // una. Sin `PTC_JAIL` el arranque solo llega aquí con el aislamiento por uid
  // activo, y entonces el runtime usa su `process.execPath`: el programa corre
  // con el uid del inquilino y el kernel, no bwrap, es quien lo separa de los
  // demás homes.
  const lines = [
    '- id: tools',
    '  config:',
    `    mode: ${yamlScalar(mode)}`,
  ]
  if (cfg.ptcJail.length > 0) {
    lines.push(
      '- id: ptc-runtime',
      '  config:',
      `    nodeExecutable: ${yamlScalar(cfg.ptcJail)}`,
    )
  }
  return lines.join('\n')
}

const cfg = {
  port: Number(process.env.PORT || 8080),
  consolaApi: (process.env.CONSOLA_API_BASE || 'https://consola.mwt.one/api').replace(/\/+$/, ''),
  publicHost: process.env.PUBLIC_HOST || 'harness.mwt.one',
  deepseekKey: readSecret('DEEPSEEK_API_KEY'),
  // Claves de los proveedores multi-modelo de llm-pi-ai. Se resuelven aquí
  // (env o `<NAME>_FILE`) y se pasan al dsh hijo, que las lee por su
  // referencia `apiKeyEnv` en cada request. La clave propia de un agente en el
  // harness siempre gana sobre esta clave de despliegue.
  openaiKey: readSecret('OPENAI_API_KEY'),
  anthropicKey: readSecret('ANTHROPIC_API_KEY'),
  googleKey: readSecret('GOOGLE_API_KEY'),
  // `kimi` es el plan de código (api.kimi.com/coding); `moonshotai`, la
  // plataforma Moonshot (api.moonshot.ai). Productos distintos, claves distintas.
  kimiKey: readSecret('KIMI_API_KEY'),
  moonshotKey: readSecret('MOONSHOT_API_KEY'),
  dataDir: process.env.DATA_DIR || '/data/users',
  dshBasePort: Number(process.env.DSH_BASE_PORT || 3100),
  dshBin: process.env.DSH_BIN || 'dsh',
  // The harness profile to launch per user. `faberloom` is this build's own
  // profile (base + web-app + the native product-module bundle).
  dshProfile: process.env.DSH_PROFILE || 'faberloom',
  mcpUrl: process.env.MWT_MCP_URL || 'http://consola-mwt-one-mcp:8765/mcp',
  mcpGatewayKey: readSecret('MWT_MCP_GATEWAY_KEY'),
  // MCP de SICOP (contratación pública de Costa Rica). Público y sin auth: se
  // monta para todos los usuarios salvo que SICOP_MCP_URL quede vacío.
  sicopUrl: process.env.SICOP_MCP_URL ?? 'https://sicop.vlinte.work/mcp',
  mcpClientId: process.env.MWT_MCP_CLIENT_ID || '',
  // E2 · fijar X-MWT-Client-ID con la única empresa del usuario si tiene una sola.
  mcpClientIdFromUser: process.env.MWT_MCP_CLIENT_ID_FROM_USER !== '0',
  // FaberLoom · MCP propio (espacios) por usuario.
  faberloomUrl: process.env.FABERLOOM_MCP_URL || '',
  faberloomGatewayKey: readSecret('FABERLOOM_GATEWAY_KEY'),
  // Espejo de producto: la credencial con la que el gateway habla con el servidor
  // MCP del propietario para leer y escribir sus filas. Sin ella la ruta responde
  // 503 y el cliente local no se activa, para que el espejo nunca sea un no-op mudo.
  mirrorKey: readSecret('FABERLOOM_MIRROR_KEY'),
  sessionSecret: readSecret('SESSION_SECRET'),
  // Sesión del gateway (la del harness dura 30 días por defecto).
  cookieName: 'hgate',
  cookieTtlMs: Number(process.env.SESSION_TTL_MS || 12 * 60 * 60 * 1000),
  dshReadyTimeoutMs: Number(process.env.DSH_READY_TIMEOUT_MS || 120000),
  // Modo estático (solo pruebas locales): usa un dsh ya en marcha en vez
  // de arrancar procesos hijos.
  staticDshPort: process.env.STATIC_DSH_PORT ? Number(process.env.STATIC_DSH_PORT) : 0,
  staticDshToken: process.env.STATIC_DSH_TOKEN || '',
  // E1 · límites por instancia dsh (aplicados con prlimit / NODE_OPTIONS).
  maxOldSpaceMb: Number(process.env.DSH_MAX_OLD_SPACE_MB || 1024),
  nofileLimit: Number(process.env.DSH_NOFILE_LIMIT || 8192),
  cpuLimitS: Number(process.env.DSH_CPU_LIMIT_S || 0),
  // Memoria de agente (TencentDB Agent Memory). Cuando está activa, cada dsh
  // enruta su modelo por el proxy del stack de memoria con la identidad del
  // usuario; el proxy inyecta L2/L3 y guarda L0.
  memoryEnabled: process.env.MEMORY_ENABLED === '1',
  memoryCoreUrl: (process.env.MEMORY_CORE_URL || 'http://memory-core:8420').replace(/\/+$/, ''),
  memoryProxyUrl: (process.env.MEMORY_PROXY_URL || 'http://proxy:8096').replace(/\/+$/, ''),
  memoryAdminKey: readSecret('MEMORY_ADMIN_KEY'),
  memoryServiceId: process.env.MEMORY_SERVICE_ID || 'default',
  memoryAgentName: process.env.MEMORY_AGENT_NAME || 'Asistente MWT',
  memoryGatewayKey: process.env.MEMORY_GATEWAY_KEY || 'local',
  memoryLimit: Number(process.env.MEMORY_LIMIT || 50),
  memoryTimeoutMs: Number(process.env.MEMORY_TIMEOUT_MS || 10000),
  // context-mode: servidor MCP de contexto (sandbox de ejecución + base FTS5).
  // Se arranca por usuario con su DSH_HOME como proyecto y almacenamiento.
  contextModeEnabled: process.env.CONTEXT_MODE_ENABLED !== '0',
  contextModeEntry: process.env.CONTEXT_MODE_ENTRY || '/usr/local/lib/node_modules/context-mode/start.mjs',
  contextModeTimeoutMs: Number(process.env.CONTEXT_MODE_TIMEOUT_MS || 120000),
  // Catálogo de skills del MCP: un directorio por rol con <skill>/SKILL.md.
  skillsCatalogRoot: process.env.SKILLS_CATALOG_ROOT || '/opt/skills-catalog',
  // Skills curadas compartidas por todos los roles (ECC + propias).
  skillsSharedRoot: process.env.SKILLS_SHARED_ROOT || '/opt/skills-shared',
  // Edicion global de los agentes base, compartida por todos los usuarios del
  // despliegue; vive en el volumen persistente, fuera del home de cada usuario.
  globalAgentsFile: process.env.GLOBAL_AGENTS_FILE || '/data/shared/faberloom-global-agents.json',
  // Edicion global de las skills del catalogo (Admin/CEO), cargada por todos.
  globalSkillsRoot: process.env.GLOBAL_SKILLS_ROOT || '/data/shared/skills',
  // Presets de agente nativos (ECC) sembrados en el home del usuario.
  agentsSharedRoot: process.env.AGENTS_SHARED_ROOT || '/opt/agents-shared',
  // Proveedor/modelo de los agentes sembrados. La API key NUNCA va en el repo:
  // se lee de la variable de entorno que aquí se nombra (por defecto
  // DEEPSEEK_API_KEY) y se guarda por agente, sin devolverse nunca en una lectura.
  agentProvider: process.env.FABERLOOM_AGENT_PROVIDER || 'deepseek-official',
  // `deepseek-flash` es el id de proveedor de "DeepSeek V4.1 Flash".
  agentModel: process.env.FABERLOOM_AGENT_MODEL || 'deepseek-flash',
  agentApiKeyEnv: process.env.FABERLOOM_AGENT_API_KEY_ENV || 'DEEPSEEK_API_KEY',
  // Modo de sandbox del shell para cada dsh. `workspace-write` confina los
  // comandos a su directorio de trabajo, pero en Linux exige un backend usable
  // (bubblewrap o Landlock). Muchos hosts (Ubuntu 24.04 con AppArmor) bloquean
  // los user namespaces no privilegiados, así que se detecta una vez y, si no
  // hay backend, se cae a `danger-full-access` (el dsh ya corre aislado dentro
  // de este contenedor). DSH_PERMISSION_MODE fuerza un valor explícito.
  dshPermissionMode: process.env.DSH_PERMISSION_MODE || detectSandboxMode(),
  // Ejecutable que enjaula cada corrida de `run_code`; vacío = PTC sin jaula,
  // y entonces el arranque aborta si el modo pide Code Mode.
  ptcJail: process.env.PTC_JAIL || '',
  // Cadencia del despachador persistente de rutinas (una pasada cada N ms).
  dispatcherIntervalMs: Number(process.env.DISPATCHER_INTERVAL_MS || 60000),
  // Receptor de correo: sondeo del IMAP del usuario (desactivado por defecto
  // hasta que el usuario configure una conexion valida en Conexiones).
  inboundEnabled: process.env.INBOUND_ENABLED === '1',
  inboundIntervalMs: Number(process.env.INBOUND_INTERVAL_MS || 300000),
  inboundMailbox: process.env.INBOUND_MAILBOX || 'INBOX',
  // Ingesta de adjuntos de correo: convierte xlsx/pdf/docx a Markdown con el
  // conversor `anydoc` y lo guarda como memoria del espacio. Activa por
  // defecto; ANYDOC_ENABLED=0 la apaga. El OCR de PDFs escaneados queda en
  // `reject` (se omiten) salvo ANYDOC_OCR=hosted con firecrawl key.
  anydocEnabled: process.env.ANYDOC_ENABLED !== '0',
  anydocOcr: process.env.ANYDOC_OCR || 'reject',
  anydocApiKey: process.env.FIRECRAWL_API_KEY || '',
  // Plazo de una espera de rutina antes de pasar a revision (24 h por defecto).
  waitTimeoutMs: Number(process.env.WAIT_TIMEOUT_MS || 86400000),
  // Cadencia del espejo del lado servido: recibe del escritorio y deja que el
  // despachador local ejecute lo que llegue. El escritorio empuja al cambiar.
  mirrorIntervalMs: Number(process.env.MIRROR_INTERVAL_MS || 120000),
  // M1 · rate limit de /mcp (peticiones por minuto por IP cliente).
  mcpRateLimitPerMin: Number(process.env.MCP_RATE_LIMIT_PER_MIN || 120),
  // M6 · rate limit de login por cuenta (además del de nginx por IP).
  loginRateLimitPerMin: Number(process.env.LOGIN_RATE_LIMIT_PER_MIN || 12),
  // M4 · cadencia del refresco del índice de tokens (ms).
  tokenIndexRefreshMs: Number(process.env.MCP_TOKEN_INDEX_REFRESH_MS || 300000),
}

// Estado durable del aprovisionamiento de memoria (identidad por usuario).
// Vive junto a los DSH_HOME para sobrevivir recreates del contenedor.
const DATA_DIR = cfg.dataDir
cfg.memoryStateFile = process.env.MEMORY_STATE_FILE || path.join(path.dirname(DATA_DIR), 'memory-users.json')
// M1 · índice token→owner y fuentes del healthcheck ampliado (M9).
cfg.mcpTokenIndexFile = process.env.MCP_TOKEN_INDEX_FILE || path.join(path.dirname(DATA_DIR), 'mcp-token-index.json')
cfg.forkShaFile = process.env.DSH_FORK_SHA_FILE || '/opt/dsh/.fork-sha'
cfg.backupStatusFile = process.env.BACKUP_STATUS_FILE || '/opt/mwt/harness_backup_status.txt'
cfg.manifestFile = process.env.MANIFEST_FILE || path.join(__dirname, '..', 'MANIFEST.md')

if (!cfg.sessionSecret) {
  console.error('[gateway] FATAL: SESSION_SECRET no está definido')
  process.exit(1)
}

// ── Aislamiento por uid de inquilino ──────────────────────────────────
// Con `HARNESS_TENANT_UID=1` cada `dsh` arranca con el uid de su inquilino y el
// entorno pierde los secretos del despliegue. La tabla la escribe
// `scripts/harden-homes.mjs --apply`; el gateway solo la lee, salvo para el
// inquilino nuevo que aún no nombra.
cfg.tenantUidEnabled = process.env.HARNESS_TENANT_UID === '1'
cfg.tenantUidFile = process.env.HARNESS_TENANT_UID_FILE || path.join(path.dirname(DATA_DIR), 'tenant-uids.json')

// Secretos que el hijo nunca recibe: con ellos, un agente con shell forja
// cookies de sesión de cualquier usuario, entra a la base o administra el stack
// de memoria. `MWT_MCP_GATEWAY_KEY` no está aquí a propósito: es la credencial
// con la que el dsh llama al MCP, y sustituirla por una por inquilino es trabajo
// del MCP, no del gateway. `FABERLOOM_MIRROR_KEY` tampoco: el espejo del
// escritorio la presenta contra el MCP local del inquilino, así que el hijo la
// necesita para que esa ruta funcione. `FABERLOOM_CEO_SIGNERS` es una lista de
// correos, no una credencial, y sin ella la firma/aceptación del CEO se queda
// sin autoridades dentro del `dsh`.
const CHILD_ENV_DENY = new Set([
  'SESSION_SECRET',
  'DATABASE_URL',
  'MEMORY_ADMIN_KEY',
])

/**
 * El entorno del `dsh` de un inquilino: el del gateway menos los secretos de
 * despliegue, que solo el gateway necesita.
 * @param {Record<string, string | undefined>} env - entorno completo del gateway.
 * @returns {Record<string, string>} copia sin los nombres denegados ni valores indefinidos.
 */
function stripChildSecrets(env) {
  const out = {}
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined || CHILD_ENV_DENY.has(name)) continue
    out[name] = value
  }
  return out
}

/**
 * Agrega al `/etc/passwd` del contenedor la entrada de un inquilino, si falta.
 *
 * Un proceso con un uid que no está en el passwd hace que `id -un` diga "no
 * name" y que `os.userInfo()` falle; el shell del agente lo llama cuando
 * `SHELL` está vacío, que es el caso de esta imagen. El shell de la entrada es
 * el mismo que el de root para no cambiar el shell por defecto del agente.
 * @param {string} id - id del inquilino (nombre de su home).
 * @param {{ uid: number, gid: number, slot: number }} entry - identificador asignado.
 * @returns {void}
 */
function ensureTenantPasswdEntry(id, entry) {
  try {
    const current = fs.readFileSync('/etc/passwd', 'utf8')
    const known = new Set(current.split('\n').map(line => line.split(':')[2]))
    if (!known.has(String(entry.uid))) {
      const line = `tenant-${entry.slot}:x:${entry.uid}:${entry.gid}::${path.join(DATA_DIR, id)}:/bin/bash`
      fs.appendFileSync('/etc/passwd', `${current.endsWith('\n') ? '' : '\n'}${line}\n`, 'utf8')
    }
    // El grupo, para que `ls -l` y `stat` nombren el gid en vez de imprimir
    // UNKNOWN a quien opere el volumen.
    const groups = fs.readFileSync('/etc/group', 'utf8')
    const knownGids = new Set(groups.split('\n').map(line => line.split(':')[2]))
    if (!knownGids.has(String(entry.gid))) {
      const line = `tenant-${entry.slot}:x:${entry.gid}:`
      fs.appendFileSync('/etc/group', `${groups.endsWith('\n') ? '' : '\n'}${line}\n`, 'utf8')
    }
  } catch (error) {
    console.error(`[gateway] AVISO: no se pudo agregar ${id} a /etc/passwd o /etc/group (${error.message}); \`id\` y os.userInfo() dentro de su dsh pueden fallar`)
  }
}

/**
 * Decide el modo de aislamiento al arrancar. Falla fuerte cuando se pidió y no
 * se puede cumplir: un gateway que se cree aislado y siga lanzando root es peor
 * que uno sin el modo.
 * @returns {{ enabled: boolean, active: boolean, file: string, table: { tenants: Record<string, { uid: number, gid: number, slot: number }> } | null, reason: string }} estado del aislamiento.
 */
function initTenantUid() {
  const file = cfg.tenantUidFile
  if (!cfg.tenantUidEnabled) {
    return { enabled: false, active: false, file, table: null, reason: 'HARNESS_TENANT_UID no vale 1' }
  }
  const uid = typeof process.getuid === 'function' ? process.getuid() : -1
  if (uid !== 0) {
    console.error(`[gateway] AVISO: HARNESS_TENANT_UID=1 pero el gateway corre como uid ${uid}: los dsh siguen arrancando con su uid`)
    return { enabled: true, active: false, file, table: null, reason: 'el gateway no corre como root' }
  }
  const table = readTenantUidTable(file)
  if (table === null) {
    console.error(`[gateway] FATAL: HARNESS_TENANT_UID=1 y no existe ${file}: ejecuta scripts/harden-homes.mjs --apply antes de arrancar`)
    process.exit(1)
  }
  for (const [id, entry] of Object.entries(table.tenants)) ensureTenantPasswdEntry(id, entry)
  // El dueño del catálogo global se decide en la migración (el primer
  // Admin/CEO), porque quien edita una skill global desde el panel escribe como
  // su propio uid. Aquí solo se informa: si el dueño no es ningún inquilino, el
  // panel fallará con EACCES y el operador tiene que volver a correr el script.
  try {
    const stat = fs.statSync(cfg.globalSkillsRoot)
    const owner = Object.entries(table.tenants).find(([, entry]) => entry.uid === stat.uid)
    console.error(`[gateway] skills globales ${cfg.globalSkillsRoot}: uid ${stat.uid} gid ${stat.gid} modo ${(stat.mode & 0o7777).toString(8)}${owner ? ` (${owner[0]})` : ' (ningún inquilino: el panel no puede escribir, corre scripts/harden-homes.mjs --apply)'}`)
  } catch { /* el catálogo global es opcional: sin él no hay skills compartidas */ }
  console.error(`[gateway] aislamiento por uid activo: ${Object.keys(table.tenants).length} inquilino(s) según ${file}`)
  return { enabled: true, active: true, file, table, reason: '' }
}

const tenantUid = initTenantUid()

/**
 * El uid/gid de un inquilino, asignándolo si la tabla aún no lo nombra.
 * @param {{ id: string, email?: string }} user - usuario autenticado.
 * @returns {{ uid: number, gid: number, slot: number } | null} entrada, o null cuando el aislamiento no está activo.
 */
function tenantUidFor(user) {
  if (!tenantUid.active || tenantUid.table === null) return null
  const known = uidForHomeId(tenantUid.table, user.id)
  if (known !== null) return known
  const entry = assignTenantUid(tenantUid.table, user.id)
  writeTenantUidTable(tenantUid.file, tenantUid.table)
  ensureTenantPasswdEntry(user.id, entry)
  console.error(`[gateway] uid ${entry.uid} asignado a ${user.email} (${user.id}): inquilino nuevo en ${tenantUid.file}`)
  return entry
}

/**
 * Deja el home del inquilino en manos de su uid y en `0700`.
 *
 * El gateway escribe como root dentro del home antes de cada arranque; sin este
 * paso el hijo no puede leer su token de consola (`0600 root`) ni escribir en un
 * Workspace recreado por el gateway (`0755 root`).
 * @param {string} home - raíz del home.
 * @param {{ uid: number, gid: number, slot: number }} entry - identificador del inquilino.
 * @returns {void}
 */
function adoptTenantHome(home, entry) {
  fs.chmodSync(home, 0o700)
  const result = adoptHomeOwnership(home, entry.uid, entry.gid)
  if (result.failed > 0) {
    throw new Error(`no se pudo ceder ${home} a ${entry.uid}:${entry.gid}: ${result.errors.join(' | ')}`)
  }
  if (result.changed > 0) {
    console.error(`[gateway] propiedad de ${home} ajustada a ${entry.uid}:${entry.gid} (${result.changed} entrada(s), ${result.ms} ms)`)
  }
}

// Presentación de tools (Code Mode) y OCR de adjuntos. Un valor desconocido
// corta el arranque en vez de dejar al despliegue sin el modo que pidió.
try {
  // El OCR de adjuntos se valida antes de emitir parches: un valor desconocido
  // aborta el arranque en vez de dejar a los módulos con un modo que nadie pidió.
  cfg.faberloomOcr = parseFaberloomOcr(process.env.FABERLOOM_OCR)
  cfg.toolsMode = parseToolsMode(process.env.HARNESS_TOOLS_MODE)
  cfg.toolsModeUsers = parseToolsModeUsers(process.env.HARNESS_TOOLS_MODE_USERS)
  // Code Mode sin jaula no se enciende: el programa escrito por el modelo
  // leería los homes de los demás inquilinos. Hay dos formas de tener jaula: la
  // de bwrap (`PTC_JAIL`) o el kernel, cuando cada hijo corre con su propio uid
  // y los homes están en 0700. Sin ninguna de las dos, el arranque se aborta en
  // vez de emitir un parche que lo parece.
  if (cfg.toolsMode !== 'native' && cfg.ptcJail.length === 0 && !tenantUid.active) {
    throw new Error(`HARNESS_TOOLS_MODE pide Code Mode y no hay jaula: PTC_JAIL está vacío y el aislamiento por uid no está activo (${tenantUid.reason}); run_code leería los homes de otros inquilinos`)
  }
  if (cfg.toolsMode !== 'native' && cfg.ptcJail.length === 0) {
    console.error(`[gateway] Code Mode sin bwrap: el aislamiento es el uid por inquilino (${tenantUid.file})`)
  }
} catch (error) {
  console.error(`[gateway] FATAL: ${error.message}`)
  process.exit(1)
}

// ── M4 · observabilidad: log estructurado y métricas ──────────────────
// Una línea JSON por evento relevante (quién, qué, resultado, duración) y
// contadores Prometheus en /metrics. No registra secretos ni cuerpos.
const metrics = {
  logins: { ok: 0, auth: 0, upstream: 0, limited: 0 },
  dshSpawns: 0,
  dshExits: 0,
  mcpRequests: { ok: 0, denied: 0, limited: 0, error: 0 },
  rateLimited: { login: 0, mcp: 0 },
}
function logEvent(fields) {
  try {
    console.log(JSON.stringify({ ts: new Date().toISOString(), svc: 'harness-gateway', ...fields }))
  } catch { /* logging never throws */ }
}
function prometheus(extra) {
  const lines = [
    '# HELP gateway_logins_total Login attempts by result.',
    '# TYPE gateway_logins_total counter',
    `gateway_logins_total{result="ok"} ${metrics.logins.ok}`,
    `gateway_logins_total{result="auth"} ${metrics.logins.auth}`,
    `gateway_logins_total{result="upstream"} ${metrics.logins.upstream}`,
    `gateway_logins_total{result="limited"} ${metrics.logins.limited}`,
    '# HELP gateway_dsh_spawns_total dsh instances started.',
    '# TYPE gateway_dsh_spawns_total counter',
    `gateway_dsh_spawns_total ${metrics.dshSpawns}`,
    '# HELP gateway_dsh_exits_total dsh instances that exited.',
    '# TYPE gateway_dsh_exits_total counter',
    `gateway_dsh_exits_total ${metrics.dshExits}`,
    '# HELP gateway_mcp_requests_total /mcp requests by result.',
    '# TYPE gateway_mcp_requests_total counter',
    `gateway_mcp_requests_total{result="ok"} ${metrics.mcpRequests.ok}`,
    `gateway_mcp_requests_total{result="denied"} ${metrics.mcpRequests.denied}`,
    `gateway_mcp_requests_total{result="limited"} ${metrics.mcpRequests.limited}`,
    `gateway_mcp_requests_total{result="error"} ${metrics.mcpRequests.error}`,
    '# HELP gateway_rate_limited_total Requests rejected by a rate limit.',
    '# TYPE gateway_rate_limited_total counter',
    `gateway_rate_limited_total{kind="login"} ${metrics.rateLimited.login}`,
    `gateway_rate_limited_total{kind="mcp"} ${metrics.rateLimited.mcp}`,
    '# HELP gateway_instances Live per-user dsh instances.',
    '# TYPE gateway_instances gauge',
    `gateway_instances ${extra.instances}`,
  ]
  const families = [
    ['runs', 'faberloom_workflow_runs'],
    ['failures', 'faberloom_workflow_failures'],
    ['needs_review', 'faberloom_workflow_needs_review'],
    ['waiting', 'faberloom_workflow_waiting'],
    ['retries', 'faberloom_workflow_retries'],
    ['dead_lettered', 'faberloom_workflow_dead_lettered'],
    ['alerts', 'faberloom_workflow_alerts'],
  ]
  for (const [key, name] of families) {
    lines.push(`# HELP ${name} FaberLoom workflow ${key.replace(/_/g, ' ')} per owner.`)
    lines.push(`# TYPE ${name} gauge`)
    for (const row of extra.faberloom ?? []) {
      lines.push(`${name}{owner="${escapeLabel(row.ownerId)}"} ${Number(row.totals[key] ?? 0)}`)
    }
  }
  return `${lines.join('\n')}\n`
}

/** Escape a Prometheus label value. */
function escapeLabel(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')
}

/** Read each user home's workflow metrics snapshot; missing files are skipped. */
function faberloomMetrics() {
  const out = []
  let dirs = []
  try { dirs = fs.readdirSync(cfg.dataDir) } catch { return out }
  for (const id of dirs) {
    try {
      const parsed = JSON.parse(fs.readFileSync(path.join(cfg.dataDir, id, 'faberloom-metrics.json'), 'utf8'))
      if (parsed && typeof parsed === 'object' && parsed.totals) out.push({ ownerId: String(parsed.ownerId ?? id), totals: parsed.totals })
    } catch { /* no metrics snapshot yet */ }
  }
  return out
}

// ── M1/M6 · rate limiter en memoria (ventana deslizante de 60 s) ──────
function makeLimiter(perMin) {
  const hits = new Map()
  const check = (key) => {
    const now = Date.now()
    const recent = (hits.get(key) ?? []).filter(at => at > now - 60000)
    recent.push(now)
    hits.set(key, recent)
    return recent.length <= perMin
  }
  check.hits = hits
  return check
}
const mcpLimiter = makeLimiter(cfg.mcpRateLimitPerMin)
const loginAccountLimiter = makeLimiter(cfg.loginRateLimitPerMin)
const loginIpLimiter = makeLimiter(Math.max(cfg.loginRateLimitPerMin * 4, 40))
// Poda periódica para que los mapas no crezcan sin límite.
setInterval(() => {
  const cutoff = Date.now() - 60000
  for (const limiter of [mcpLimiter, loginAccountLimiter, loginIpLimiter]) {
    for (const [key, times] of limiter.hits) {
      const kept = times.filter(at => at > cutoff)
      if (kept.length === 0) limiter.hits.delete(key)
      else limiter.hits.set(key, kept)
    }
  }
}, 60000).unref()

// ── M7 · CSRF de doble envío para el formulario de login ──────────────
// GET /login fija una cookie aleatoria y la incrusta como campo oculto; POST
// exige que ambos coincidan. Un tercero no puede leer la cookie ni el formulario.
const CSRF_COOKIE = 'hcsrf'
function newCsrfToken() {
  return crypto.randomBytes(24).toString('hex')
}
function csrfCookieValue(value) {
  return `${CSRF_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax${cookieSecureFlag()}`
}
/** Every `hcsrf` value the request carries (stale duplicates included). */
function csrfCookies(req) {
  const header = req.get('cookie') || ''
  return header.split(';')
    .map(part => part.trim())
    .filter(part => part.startsWith(`${CSRF_COOKIE}=`))
    .map(part => part.slice(CSRF_COOKIE.length + 1))
}
/** Constant-time equality over two tokens. */
function equalToken(left, right) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}
function verifyCsrf(req) {
  const field = String(req.body?._csrf || '')
  if (!field) return false
  return csrfCookies(req).some(cookie => equalToken(cookie, field))
}

// ── Firmas de cookie (HMAC-SHA256) ────────────────────────────────────
function b64url(buf) {
  return Buffer.from(buf).toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
function signSession(payload) {
  const body = b64url(JSON.stringify(payload))
  const sig = b64url(crypto.createHmac('sha256', cfg.sessionSecret).update(body).digest())
  return `${body}.${sig}`
}
function verifySession(value) {
  if (typeof value !== 'string') return undefined
  const parts = value.split('.')
  if (parts.length !== 2) return undefined
  const [body, sig] = parts
  const expected = b64url(crypto.createHmac('sha256', cfg.sessionSecret).update(body).digest())
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return undefined
  try {
    const payload = JSON.parse(Buffer.from(body.replaceAll('-', '+').replaceAll('_', '/'), 'base64').toString('utf8'))
    if (!payload || typeof payload.uid !== 'string' || !Number.isSafeInteger(payload.exp)) return undefined
    if (payload.exp <= Date.now()) return undefined
    return payload
  } catch {
    return undefined
  }
}

/**
 * Sign one short-lived board token for a user. The `dsh` process of that user
 * calls the central board API with it; the API verifies the signature and reads
 * the claims, so the process never needs the browser cookie (A-58).
 * @param {Record<string, unknown>} payload - `email`, `tenantId`, `role`, `exp`.
 * @returns {string} `body.signature`.
 */
function signBoardToken(payload) {
  return signSession(payload)
}

/**
 * Verify a board token: signature and expiry.
 * @param {string} value - value after `Bearer `.
 * @returns {{ email: string, tenantId: string, tenantIds: string[], role: string, exp: number } | undefined}
 */
function verifyBoardToken(value) {
  if (typeof value !== 'string') return undefined
  const parts = value.split('.')
  if (parts.length !== 2) return undefined
  const [body, sig] = parts
  const expected = b64url(crypto.createHmac('sha256', cfg.sessionSecret).update(body).digest())
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return undefined
  try {
    const payload = JSON.parse(Buffer.from(body.replaceAll('-', '+').replaceAll('_', '/'), 'base64').toString('utf8'))
    if (!payload || typeof payload.email !== 'string' || typeof payload.tenantId !== 'string') return undefined
    if (!Number.isSafeInteger(payload.exp) || payload.exp <= Date.now()) return undefined
    return {
      email: payload.email,
      tenantId: payload.tenantId,
      tenantIds: Array.isArray(payload.tenantIds)
        ? payload.tenantIds.filter(entry => typeof entry === 'string')
        : [payload.tenantId],
      role: typeof payload.role === 'string' ? payload.role : '',
      exp: payload.exp,
    }
  } catch {
    return undefined
  }
}

/**
 * Write the board token the `dsh` process re-reads before every board request.
 * The environment value only seeds the process; this file keeps a session that
 * outlives the token working without a restart, and the gateway rewrites it
 * before expiry.
 * @param home - user's persistent home.
 * @param token - freshly signed token.
 * @returns the file the child reads, also when the token was empty.
 */
function writeBoardToken(home, token) {
  const file = path.join(home, '.board-token')
  if (token.length > 0) fs.writeFileSync(file, token, { mode: 0o600 })
  return file
}

/**
 * Build the board token of one user from the identity the gateway already
 * resolved. `FABERLOOM_BOARD_TENANT` names the Mesa compartida; without it the
 * principal legal entity is the default. `tenantIds` carries every entity the
 * user may select, so an admin can operate all of them (A-58).
 * @param {Record<string, unknown>} user - stored user.
 * @returns {string} signed token, valid for one hour.
 */
function boardTokenFor(user) {
  const legal = [
    ...(Array.isArray(user.legalEntityIds) ? user.legalEntityIds : []),
    ...(Array.isArray(user.legal_entity_ids) ? user.legal_entity_ids : []),
    ...(Array.isArray(user.ents) ? user.ents : []),
  ].filter(entry => typeof entry === 'string' && entry.length > 0)
  const tenantId = process.env.FABERLOOM_BOARD_TENANT
    || resolveClientId(user)
    || legal[0]
  if (typeof tenantId !== 'string' || tenantId.length === 0 || typeof user.email !== 'string') return ''
  return signBoardToken({
    email: user.email,
    tenantId,
    tenantIds: [...new Set([tenantId, ...legal])],
    role: typeof user.role === 'string' ? user.role : '',
    exp: Date.now() + 60 * 60 * 1000,
  })
}

function readCookie(req, name) {
  const raw = req.headers.cookie
  if (!raw) return undefined
  for (const seg of raw.split(';')) {
    const at = seg.indexOf('=')
    if (at === -1) continue
    if (seg.slice(0, at).trim() === name) return decodeURIComponent(seg.slice(at + 1).trim())
  }
  return undefined
}
function getSession(req) {
  return verifySession(readCookie(req, cfg.cookieName))
}
// `Secure` va activo por defecto (el gateway siempre sirve por HTTPS tras
// mwt-nginx); `COOKIE_SECURE=0` lo desactiva solo para pruebas locales por HTTP.
function cookieSecureFlag() {
  return process.env.COOKIE_SECURE === '0' ? '' : '; Secure'
}
function sessionCookieValue(payload) {
  const maxAge = Math.max(0, Math.floor((payload.exp - Date.now()) / 1000))
  return `${cfg.cookieName}=${encodeURIComponent(signSession(payload))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${cookieSecureFlag()}`
}
function setSessionCookie(res, payload) {
  res.setHeader('Set-Cookie', sessionCookieValue(payload))
}
// Canjea el token de proceso de dsh por su cookie firmada del lado servidor,
// para que el token no viaje en la URL del navegador (logs, historial, Referer).
// `host` debe ser el host público: la cookie queda ligada a esa autoridad.
function exchangeDshToken(port, token) {
  return new Promise((resolve) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      method: 'GET',
      path: `/?token=${encodeURIComponent(token)}`,
      headers: { host: cfg.publicHost },
    }, (res) => {
      const cookies = res.headers['set-cookie'] ?? []
      res.resume()
      resolve({ cookies })
    })
    req.on('error', () => resolve({ cookies: [] }))
    req.setTimeout(5000, () => { req.destroy(); resolve({ cookies: [] }) })
    req.end()
  })
}
function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${cfg.cookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${cookieSecureFlag()}`)
}

// ── Render del overlay de dsh (MCP por usuario) ───────────────────────
function yamlScalar(value) {
  return `'${String(value).replaceAll("'", "''")}'`
}
// Valor resuelto por el loader desde el entorno del proceso dsh al montar la
// fila. El secreto nunca queda escrito en el archivo de parche del usuario.
function yamlEnv(name) {
  return { js: `process.env.${name} ?? ''` }
}
function isEnvValue(value) {
  return typeof value === 'object' && value !== null && typeof value.js === 'string'
}
// E2 · Resuelve la empresa del usuario para X-MWT-Client-ID.
// Solo se fija si el usuario tiene UNA sola empresa: el MCP valida que el valor
// esté entre sus legal_entity_ids (verify_tenant) y con varias no hay una única
// empresa correcta. MWT_MCP_CLIENT_ID fuerza un valor global para todos.
// La consola no envía un booleano `read_only`: se deriva de las acciones del
// login. Un usuario sin ninguna acción mutadora (solo .view/.download_doc) es
// de solo lectura para los módulos de producto.
//
// `client_b2b` NO es de solo lectura por rol: es el usuario cliente del
// producto y trabaja en sus propios Spaces, agentes y rutinas. La consola sigue
// decidiendo con `permissions.read_only` o con sus acciones; solo `viewer`
// queda de solo lectura aunque la consola no mande acciones.
const MUTATING_ACTION = /\.(create|edit|update|delete|manage|write|activate|close|send|approve)/
function deriveReadOnly(user) {
  if (user.permissions?.read_only === true) return true
  const actions = user.permissions?.actions
  if (Array.isArray(actions) && actions.length > 0) {
    return !actions.some(action => typeof action === 'string' && MUTATING_ACTION.test(action))
  }
  return user.role === 'viewer'
}
import { faberloomKeyUnrestricted, faberloomRole } from './faberloom-role.mjs'

function resolveClientId(user) {
  if (cfg.mcpClientId) return cfg.mcpClientId
  if (!cfg.mcpClientIdFromUser) return ''
  // E2 · entidad elegida por el usuario cuando tiene varias (G7): el selector de
  // /entity la persiste y el parche del dsh la usa como X-MWT-Client-ID.
  if (user && typeof user.entityId === 'string' && user.entityId.length > 0) return user.entityId.toLowerCase()
  const ents = (user && (user.legalEntityIds || user.legal_entity_ids)) || []
  return ents.length === 1 ? String(ents[0]).toLowerCase() : ''
}
function renderEntry({ id, serverName, url, headers = {}, toolTimeoutMs }) {
  const headerLines = Object.entries(headers)
    .map(([k, v]) => `          ${k}: ${isEnvValue(v) ? `!!js ${v.js}` : yamlScalar(v)}`)
  // Un `headers:` sin items se parsea como null y el esquema del cliente MCP
  // espera un diccionario, así que solo se emite cuando hay cabeceras.
  const headerBlock = headerLines.length === 0 ? [] : ['        headers:', ...headerLines]
  return [
    `    - id: ${id}`,
    "      name: '@deepseek-ai/dsh-mcp-client'",
    '      config:',
    `        serverName: ${serverName}`,
    '        transport: streamable-http',
    `        url: ${yamlScalar(url)}`,
    ...headerBlock,
    '        failOnStartupError: false',
    '        reconnect:',
    '          enabled: true',
    '          maxAttempts: 30',
    `        toolCallTimeoutMs: ${toolTimeoutMs}`,
  ].join('\n')
}

// Entrada MCP por proceso hijo (stdio). El servidor se arranca dentro del
// contenedor con el DSH_HOME del usuario como directorio de trabajo, de modo
// que su estado (SQLite/FTS5) queda por usuario y no se comparte.
function renderStdioEntry({ id, serverName, command, args, env, cwd, toolTimeoutMs }) {
  const argLines = args.map(a => `          - ${yamlScalar(a)}`).join('\n')
  const envLines = Object.entries(env)
    .map(([k, v]) => `          ${k}: ${yamlScalar(v)}`)
    .join('\n')
  return [
    `    - id: ${id}`,
    "      name: '@deepseek-ai/dsh-mcp-client'",
    '      config:',
    `        serverName: ${serverName}`,
    '        transport: stdio',
    `        command: ${yamlScalar(command)}`,
    '        args:',
    argLines,
    '        env:',
    envLines,
    `        cwd: ${yamlScalar(cwd)}`,
    '        failOnStartupError: false',
    '        reconnect:',
    '          enabled: true',
    '          maxAttempts: 10',
    `        toolCallTimeoutMs: ${toolTimeoutMs}`,
  ].join('\n')
}

// ── Memoria por usuario (TencentDB Agent Memory) ──────────────────────
// La consola de memoria gestiona usuarios, equipos y agentes por HTTP. El
// gateway aprovisiona una identidad por usuario del harness la primera vez y
// la persiste; el `user_key` resultante es lo único que viaja al dsh.
function memoryUsername(email) {
  const base = String(email).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return (base || 'usuario').slice(0, 56)
}

function readMemoryState() {
  try {
    const parsed = JSON.parse(fs.readFileSync(cfg.memoryStateFile, 'utf8'))
    if (parsed && typeof parsed === 'object' && parsed.users && typeof parsed.users === 'object') return parsed
  } catch { /* ausente o ilegible: se reconstruye */ }
  return { users: {} }
}

function writeMemoryState(state) {
  fs.mkdirSync(path.dirname(cfg.memoryStateFile), { recursive: true })
  const tmp = `${cfg.memoryStateFile}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
  fs.chmodSync(tmp, 0o600)
  fs.renameSync(tmp, cfg.memoryStateFile)
}

// Identidad mínima de cada usuario que ha entrado, para poder arrancar su dsh
// cuando una petición MCP llega sin sesión de navegador abierta.
cfg.userStateFile = process.env.USER_STATE_FILE || path.join(path.dirname(DATA_DIR), 'gateway-users.json')

function rememberUser(user) {
  let state = { users: {} }
  try {
    const parsed = JSON.parse(fs.readFileSync(cfg.userStateFile, 'utf8'))
    if (parsed && typeof parsed === 'object' && parsed.users) state = parsed
  } catch { /* ausente o ilegible: se reconstruye */ }
  // La consola MWT.ONE emite un access/refresh en el login; se conservan aqui
  // para que cada dsh pueda subir los adjuntos del correo a su MinIO con la
  // identidad del propio usuario (no con una credencial de servicio).
  const prior = state.users[user.email] ?? {}
  const consolaAccess = user.consolaAccess ?? prior.consolaAccess
  const consolaRefresh = user.consolaRefresh ?? prior.consolaRefresh
  state.users[user.email] = {
    email: user.email,
    id: user.id,
    role: user.role,
    readOnly: user.readOnly === true,
    legalEntityIds: Array.isArray(user.legalEntityIds) ? user.legalEntityIds : [],
    ...(typeof user.entityId === 'string' && user.entityId.length > 0 ? { entityId: user.entityId } : {}),
    ...(user.entNames !== null && typeof user.entNames === 'object' ? { entNames: user.entNames } : {}),
    ...(typeof consolaAccess === 'string' && consolaAccess.length > 0 ? { consolaAccess } : {}),
    ...(typeof consolaRefresh === 'string' && consolaRefresh.length > 0 ? { consolaRefresh } : {}),
  }
  const tmp = `${cfg.userStateFile}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
  fs.chmodSync(tmp, 0o600)
  fs.renameSync(tmp, cfg.userStateFile)
  return state.users[user.email]
}

function readUserState(email) {
  try {
    const parsed = JSON.parse(fs.readFileSync(cfg.userStateFile, 'utf8'))
    const stored = parsed?.users?.[email]
    if (stored && stored.id && stored.email) {
      return {
        ...stored,
        legalEntityIds: Array.isArray(stored.legalEntityIds) ? stored.legalEntityIds : [],
        ...(stored.entNames !== null && typeof stored.entNames === 'object' ? { entNames: stored.entNames } : {}),
      }
    }
  } catch { /* ausente o ilegible */ }
  return undefined
}

/** Every stored account, in the order the gateway state file holds them. */
function storedUsers() {
  try {
    const parsed = JSON.parse(fs.readFileSync(cfg.userStateFile, 'utf8'))
    return Object.values(parsed?.users ?? {}).filter(user => (
      user !== null && typeof user === 'object'
      && typeof user.id === 'string' && user.id.length > 0
      && typeof user.email === 'string' && user.email.length > 0
    ))
  } catch {
    return []
  }
}

/**
 * Every legal entity the installation knows. A console administrator or CEO
 * operates the whole installation, so the tenant list is the union of the
 * entities stored for every account (A-58).
 * @returns the distinct legal-entity ids, in first-seen order.
 */
function allKnownEntityIds() {
  const ids = new Set()
  for (const user of storedUsers()) {
    for (const id of Array.isArray(user.legalEntityIds) ? user.legalEntityIds : []) {
      if (typeof id === 'string' && id.length > 0) ids.add(id)
    }
  }
  return [...ids]
}

/** Whether one user's stored product state has a routine the dispatcher can start. */
function hasActiveRoutine(userId) {
  try {
    const file = path.join(cfg.dataDir, userId, 'storages', 'faberloom_routines.json')
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    return Object.values(parsed?.tables?.routines ?? {}).some(routine => routine?.status === 'active')
  } catch {
    return false
  }
}

/** True when a JWT is missing, unreadable, or expires within ten minutes. */
function consolaTokenStale(token) {
  if (typeof token !== 'string' || token.length === 0) return true
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
    return typeof payload.exp !== 'number' || payload.exp * 1000 - Date.now() < 10 * 60 * 1000
  } catch { /* no es un JWT legible */ return true }
}

/**
 * Write one user's current console JWT where their dsh re-reads it. The dsh
 * keeps `CONSOLA_TOKEN` current from this file (see `consola-token-watch.mjs`),
 * so a process that outlives the spawn-time token does not start 401ing.
 * @param user - the user record; `id` and `consolaAccess` are read.
 */
function writeConsolaTokenFile(user) {
  const file = path.join(cfg.dataDir, user.id, '.consola-token')
  try {
    if (typeof user.consolaAccess !== 'string' || user.consolaAccess.length === 0) {
      fs.rmSync(file, { force: true })
      return
    }
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const tmp = `${file}.tmp`
    fs.writeFileSync(tmp, user.consolaAccess, 'utf8')
    fs.chmodSync(tmp, 0o600)
    fs.renameSync(tmp, file)
  } catch (err) {
    console.error(`[gateway] no se pudo escribir el token de consola de ${user.email}: ${err.message}`)
  }
}

/**
 * Keep the user's console access token current, refreshing the stored one when
 * it is about to expire. Best-effort: a failed refresh keeps the previous token,
 * and the attachment tool then degrades to the workspace file.
 * @param user - the user record; `consolaAccess` is updated in place.
 * @returns the current access token, when one exists.
 */
async function refreshConsolaAccess(user) {
  if (!consolaTokenStale(user.consolaAccess)) return user.consolaAccess
  if (typeof user.consolaRefresh !== 'string' || user.consolaRefresh.length === 0) return user.consolaAccess
  try {
    const resp = await fetch(`${cfg.consolaApi}/auth/refresh/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ refresh: user.consolaRefresh }),
    })
    if (!resp.ok) return user.consolaAccess
    const data = await resp.json()
    if (typeof data.access !== 'string') return user.consolaAccess
    user.consolaAccess = data.access
    rememberUser(user)
    writeConsolaTokenFile(user)
    return data.access
  } catch {
    // La consola no responde: se conserva el token previo.
    return user.consolaAccess
  }
}

/**
 * Refresh every stored user's console token so each running dsh's token file
 * stays ahead of expiry even while the process keeps serving without new logins.
 */
async function refreshStoredConsolaTokens() {
  let state
  try {
    state = JSON.parse(fs.readFileSync(cfg.userStateFile, 'utf8'))
  } catch { /* sin estado todavía: nada que refrescar */ return }
  for (const user of Object.values(state.users ?? {})) {
    if (user === null || typeof user !== 'object') continue
    if (typeof user.consolaRefresh !== 'string' || user.consolaRefresh.length === 0) continue
    await refreshConsolaAccess(user)
  }
}

// ── M1 · índice token→owner ───────────────────────────────────────────
// El gateway no guarda tokens: los localiza. Antes cada petición /mcp escaneaba
// el almacén de todos los usuarios; ahora un índice en /data (tmp+rename)
// resuelve el owner en O(1). El índice es solo enrutamiento: la revocación real
// la impone el servidor MCP del propietario (que revisa su propio almacén).
let tokenIndex
let tokenIndexBuiltAt = 0

function loadTokenIndex() {
  if (tokenIndex !== undefined) return tokenIndex
  tokenIndex = new Map()
  try {
    const parsed = JSON.parse(fs.readFileSync(cfg.mcpTokenIndexFile, 'utf8'))
    if (parsed && typeof parsed === 'object' && parsed.tokens) {
      for (const [token, hit] of Object.entries(parsed.tokens)) {
        if (hit && typeof hit.email === 'string' && typeof hit.dir === 'string') tokenIndex.set(token, hit)
      }
    }
  } catch { /* ausente o ilegible: se reconstruye */ }
  return tokenIndex
}

function persistTokenIndex() {
  const tokens = {}
  for (const [token, hit] of tokenIndex) tokens[token] = hit
  const tmp = `${cfg.mcpTokenIndexFile}.tmp`
  try {
    fs.writeFileSync(tmp, JSON.stringify({ updatedAt: new Date().toISOString(), tokens }), 'utf8')
    fs.chmodSync(tmp, 0o600)
    fs.renameSync(tmp, cfg.mcpTokenIndexFile)
  } catch (err) {
    console.error(`[gateway] no se pudo escribir el índice de tokens: ${err.message}`)
  }
}

function buildTokenIndex() {
  const next = new Map()
  let dirs = []
  try { dirs = fs.readdirSync(cfg.dataDir) } catch { /* sin homes todavía */ }
  for (const id of dirs) {
    const file = path.join(cfg.dataDir, id, 'storages', 'faberloom_mcp.json')
    let parsed
    try { parsed = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { continue }
    const records = parsed?.tables?.tokens
    if (!records || typeof records !== 'object') continue
    for (const [token, record] of Object.entries(records)) {
      if (!record || record.revokedAt !== null) continue
      next.set(token, { email: record.ownerId, dir: id })
    }
  }
  tokenIndex = next
  tokenIndexBuiltAt = Date.now()
  persistTokenIndex()
  logEvent({ ev: 'mcp_token_index', tokens: next.size, homes: dirs.length })
  return next
}

function findOwnerByMcpToken(token) {
  loadTokenIndex()
  if (Date.now() - tokenIndexBuiltAt > cfg.tokenIndexRefreshMs) buildTokenIndex()
  const hit = tokenIndex.get(token)
  if (hit) return { email: hit.email, home: path.join(cfg.dataDir, hit.dir) }
  // Un token recién emitido puede no estar en el índice cargado: reescanea una vez.
  buildTokenIndex()
  const again = tokenIndex.get(token)
  return again ? { email: again.email, home: path.join(cfg.dataDir, again.dir) } : undefined
}

async function memCall(step, key, body) {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), cfg.memoryTimeoutMs)
  try {
    const resp = await fetch(`${cfg.memoryCoreUrl}/v3/meta/${step}`, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'x-tdai-user-key': key,
        'x-tdai-service-id': cfg.memoryServiceId,
      },
      body: JSON.stringify(body),
      signal: ac.signal,
    })
    const text = await resp.text()
    let data
    try {
      data = text ? JSON.parse(text) : {}
    } catch {
      throw new Error(`${step}: respuesta no JSON`)
    }
    if (!resp.ok || (typeof data.code === 'number' && data.code !== 0)) {
      throw new Error(`${step}: ${data.message || `HTTP ${resp.status}`}`)
    }
    return data.data ?? {}
  } finally {
    clearTimeout(timer)
  }
}

/** Crea usuario + equipo + agente del espacio de memoria y devuelve su user_key. */
async function provisionMemory(email) {
  const username = memoryUsername(email)
  const user = await memCall('user/create', cfg.memoryAdminKey, { username })
  if (!user.user_id || !user.default_user_key) throw new Error('user/create sin user_id/default_user_key')
  const team = await memCall('team/create', user.default_user_key, {
    name: `${username} · MWT`,
    owner_user_id: user.user_id,
  })
  if (!team.team_id) throw new Error('team/create sin team_id')
  let agentId = ''
  try {
    const agent = await memCall('agent/create', user.default_user_key, {
      team_id: team.team_id,
      owner_user_id: user.user_id,
      name: cfg.memoryAgentName,
      description: 'Asistente general del espacio de trabajo',
    })
    agentId = agent.agent_id || ''
  } catch (err) {
    // El espacio sigue siendo utilizable sin agente; el picker de la sesión
    // mostrará la lista vacía en vez de fallar el arranque.
    console.error(`[gateway] memoria: agente no creado para ${email}: ${err.message}`)
  }
  return { userId: user.user_id, userKey: user.default_user_key, teamId: team.team_id, agentId, createdAt: new Date().toISOString() }
}

/**
 * Devuelve la identidad de memoria del usuario, aprovisionándola si hace falta.
 * Cualquier fallo del stack de memoria degrada a DeepSeek directo: la memoria
 * es una mejora, nunca un bloqueo del inicio de sesión.
 */
async function ensureMemoryIdentity(user) {
  if (!cfg.memoryEnabled || !cfg.memoryAdminKey) return undefined
  const state = readMemoryState()
  const cached = state.users[user.email]
  if (cached && cached.userKey) return cached
  try {
    const identity = await provisionMemory(user.email)
    state.users[user.email] = identity
    writeMemoryState(state)
    console.log(`[gateway] memoria lista para ${user.email} (team ${identity.teamId}, agent ${identity.agentId || 'sin agente'})`)
    return identity
  } catch (err) {
    console.error(`[gateway] memoria no disponible para ${user.email}: ${err.message}; se usa DeepSeek directo`)
    return undefined
  }
}

/**
 * Whether the account already registered an MWT MCP server of its own.
 * A B2B client's provisioned server answers with the portal catalogue; the
 * deployment's internal server answers with the master catalogue, so mounting
 * both duplicates the tools and shows the client products it cannot order.
 * @param home - the account's DSH home.
 * @returns true when a server whose name starts with `mwt` is registered.
 */
function hasUserMwtServer(home) {
  try {
    const file = path.join(home, 'storages', 'faberloom_mcp_registry.json')
    if (!fs.existsSync(file)) return false
    const state = JSON.parse(fs.readFileSync(file, 'utf8'))
    const servers = state?.tables?.servers
    if (servers === null || typeof servers !== 'object') return false
    return Object.values(servers).some((record) => {
      const name = record !== null && typeof record === 'object' ? String(record.name || '') : ''
      return /^mwt(?:-|$)/iu.test(name)
    })
  } catch (err) {
    console.error(`[gateway] no se pudo leer el registro MCP de ${home}: ${err.message}`)
    return false
  }
}

function renderPatch(home, user, memory) {
  const clientId = resolveClientId(user)
  // Presentación de tools: vacía para todo usuario fuera del piloto, de modo que
  // su parche siga siendo el del bundle base byte por byte.
  const toolsEntry = renderToolsEntry(toolsModeFor(user.email, cfg.toolsMode, cfg.toolsModeUsers))
  // Multi-empresa: todas las legal_entity_ids del usuario viajan a las tools y
  // a la vista, para que el enrutador de tenant (faberloom_mwt_find/_call)
  // pueda consultar cualquiera de sus empresas sin salirse de su alcance.
  const crossTenantRole = ['admin', 'superadmin', 'ceo'].includes(String(user.role || '').toLowerCase())
  const allClientIds = crossTenantRole
    ? allKnownEntityIds()
    : (Array.isArray(user.legalEntityIds) ? user.legalEntityIds : []).map(String)
  const companyIdsYaml = allClientIds.length === 0
    ? []
    : ['    companyIds:', ...allClientIds.map(id => `      - ${yamlScalar(id)}`)]
  // Nombres de empresa resueltos en el login (portal/me/), id -> nombre.
  const entNames = user.entNames !== null && typeof user.entNames === 'object' ? user.entNames : {}
  const companyNamesYaml = Object.keys(entNames).length === 0
    ? []
    : ['    companyNames:', ...Object.entries(entNames).map(([id, name]) => `      ${yamlScalar(id)}: ${yamlScalar(name)}`)]
  const entries = []

  // MCP de MWT.ONE (identidad por cabecera). Una cuenta client_b2b que ya
  // registró su propio servidor MWT usa ese catálogo (el de su portal); el
  // interno le devolvería el catálogo maestro y duplicaría las tools.
  const ownClientServer = String(user.role || '').toLowerCase() === 'client_b2b' && hasUserMwtServer(home)
  if (!ownClientServer) {
    const headers = {
      'X-Forwarded-User-Email': user.email,
      // Secreto resuelto por el loader desde el entorno del dsh; no se escribe
      // en el archivo de parche.
      'X-MWT-Gateway-Key': yamlEnv('MWT_MCP_GATEWAY_KEY'),
      // Salta el challenge OAuth del MCP (MWT_MCP_OAUTH=1). No es un JWT.
      Authorization: 'Bearer dsh-gateway',
    }
    if (clientId) headers['X-MWT-Client-ID'] = clientId
    entries.push(renderEntry({ id: 'mcp-mwt', serverName: 'mwt', url: cfg.mcpUrl, headers, toolTimeoutMs: 120000 }))
  }

  // MCP de SICOP (datos abiertos de contratación pública de Costa Rica). Es
  // público y sin identidad por usuario: cualquier agente de cualquier usuario
  // puede consultarlo. Se omite cuando SICOP_MCP_URL queda vacío.
  if (cfg.sicopUrl) {
    entries.push(renderEntry({ id: 'mcp-sicop', serverName: 'sicop', url: cfg.sicopUrl, toolTimeoutMs: 120000 }))
  }

  // context-mode (MCP stdio): mantiene los datos crudos fuera del contexto del
  // modelo y guarda su índice FTS5 por usuario bajo su DSH_HOME.
  if (cfg.contextModeEnabled) {
    entries.push(renderStdioEntry({
      id: 'mcp-context-mode',
      serverName: 'context-mode',
      command: process.execPath,
      args: [cfg.contextModeEntry],
      env: {
        CONTEXT_MODE_DIR: path.join(home, 'context-mode'),
        CONTEXT_MODE_PROJECT_DIR: home,
      },
      cwd: home,
      toolTimeoutMs: cfg.contextModeTimeoutMs,
    }))
  }

  // Skills del rol: el catálogo del MCP (<rol>/<skill>/SKILL.md) se expone como
  // skills nativas del harness, sin raíces por defecto para no duplicar el
  // catálogo que ya aporta cada preset.
  const role = String(user.role || '').toLowerCase()
  const roleDir = path.join(cfg.skillsCatalogRoot, role)
  // Skills compartidas (curadas) para todos los roles, además del catálogo del rol.
  const sharedDir = cfg.skillsSharedRoot
  // Las skills propias del usuario van primero: el primer directorio gana un
  // nombre repetido, asi la copia editada de una skill del rol la reemplaza.
  const ownSkillsDir = path.join(home, 'skills')
  fs.mkdirSync(ownSkillsDir, { recursive: true })
  fs.mkdirSync(cfg.globalSkillsRoot, { recursive: true })
  const skillDirs = [
    ownSkillsDir,
    cfg.globalSkillsRoot,
    ...role.length > 0 && fs.existsSync(roleDir) ? [roleDir] : [],
    ...fs.existsSync(sharedDir) ? [sharedDir] : [],
  ]
  if (skillDirs.length > 0) {
    entries.push([
      '    - id: faberloom-skills',
      "      name: '@deepseek-ai/dsh-skill-filesystem'",
      '      config:',
      '        providerName: faberloom-role',
      '        includeDefaultRoots: false',
      '        watch: false',
      '        customSkillDirs:',
      ...skillDirs.map(dir => `          - ${yamlScalar(dir)}`),
    ].join('\n'))
  }

  // MCP de FaberLoom (espacios), con la identidad y la empresa del usuario.
  if (cfg.faberloomUrl && cfg.faberloomGatewayKey) {
    const headers = {
      'X-Faberloom-User-Id': user.email,
      'X-Faberloom-Gateway-Key': yamlEnv('FABERLOOM_GATEWAY_KEY'),
    }
    if (clientId) headers['X-MWT-Client-ID'] = clientId
    entries.push(renderEntry({ id: 'mcp-faberloom', serverName: 'faberloom', url: cfg.faberloomUrl, headers, toolTimeoutMs: 120000 }))
  }

  // Identidad por usuario para los módulos nativos: el bundle monta
  // `tool-faberloom`; aquí se le inyecta el email autenticado como ownerId, de
  // modo que las tools de producto actúan con la identidad de este usuario.
  const lines = [
    '- insert:',
    ...entries,
    '',
    ...(toolsEntry ? [toolsEntry, ''] : []),
    // Los resultados grandes se guardan bajo el home del usuario y no en /tmp:
    // el MCP context-mode solo abre archivos dentro de su raiz de proyecto (el
    // home), asi que un spill en /tmp quedaba ilegible justo cuando el modelo
    // iba a procesarlo.
    '- id: spill-local',
    '  config:',
    `    root: ${yamlScalar(path.join(home, 'spill'))}`,
    '',
    '- id: tool-faberloom',
    '  config:',
    `    ownerId: ${yamlScalar(user.email)}`,
    `    role: ${yamlScalar(faberloomRole(user))}`,
    ...(clientId ? [`    companyId: ${yamlScalar(clientId)}`] : []),
    ...companyIdsYaml,
    `    readOnly: ${user.readOnly === true ? 'true' : 'false'}`,
    '    memoryTools: true',
    '    workflowTools: true',
    '    contextTools: true',
    `    mcpUrl: ${yamlScalar(cfg.mcpUrl)}`,
    '    mcpGatewayKey: !!js process.env.MWT_MCP_GATEWAY_KEY ?? \'\'',
    // El conversor de adjuntos que usa `faberloom_mail_read` para leer pdf/xlsx.
    `    anydoc: ${cfg.anydocEnabled ? 'true' : 'false'}`,
    `    anydocOcr: ${yamlScalar(cfg.anydocOcr)}`,
    `    ocr: ${yamlScalar(cfg.faberloomOcr)}`,
    ...(cfg.anydocApiKey ? [`    anydocApiKey: ${yamlScalar(cfg.anydocApiKey)}`] : []),
    '',
    // La vista de FaberLoom para el navegador recibe la misma identidad que las
    // tools; el actor se resuelve en el host y nunca viaja desde el cliente.
    '- id: faberloom-view',
    '  config:',
    `    ownerId: ${yamlScalar(user.email)}`,
    `    role: ${yamlScalar(faberloomRole(user))}`,
    ...(clientId ? [`    companyId: ${yamlScalar(clientId)}`] : []),
    ...companyIdsYaml,
    ...companyNamesYaml,
    `    readOnly: ${user.readOnly === true ? 'true' : 'false'}`,
    // Catálogos de skills para el panel Skills: el del rol y el compartido.
    `    skillsCatalogRoot: ${yamlScalar(cfg.skillsCatalogRoot)}`,
    `    skillsSharedRoot: ${yamlScalar(cfg.skillsSharedRoot)}`,
    // Lo que un Admin/CEO edita de una skill del catalogo vale para todos.
    `    globalSkillsRoot: ${yamlScalar(cfg.globalSkillsRoot)}`,
    // Ingesta de adjuntos: el conversor `anydoc` ya viene instalado en el árbol.
    `    anydoc: ${cfg.anydocEnabled ? 'true' : 'false'}`,
    `    anydocOcr: ${yamlScalar(cfg.anydocOcr)}`,
    `    ocr: ${yamlScalar(cfg.faberloomOcr)}`,
    ...(cfg.anydocApiKey ? [`    anydocApiKey: ${yamlScalar(cfg.anydocApiKey)}`] : []),
    ...(memory && memory.userId
      ? [
          `    memoryCoreUrl: ${yamlScalar(cfg.memoryCoreUrl)}`,
          `    memoryServiceId: ${yamlScalar(cfg.memoryServiceId)}`,
          `    memoryUserId: ${yamlScalar(memory.userId)}`,
          `    memoryGatewayKey: ${yamlScalar(cfg.memoryGatewayKey)}`,
          `    memoryLimit: ${cfg.memoryLimit}`,
        ]
      : []),
    '',
    // La sesión de un Space corre como su agente responsable: la identidad
    // autenticada es el actor con el que se leen los Spaces de este usuario.
    '- id: faberloom-session-agent',
    '  config:',
    `    ownerId: ${yamlScalar(user.email)}`,
    `    role: ${yamlScalar(faberloomRole(user))}`,
    // Admin/CEO y Marluvas usan la llave compartida sin el alcance de producto;
    // el rol de datos sigue degradado, así que la exención no abre la cola de
    // otra empresa.
    `    productOnly: ${faberloomKeyUnrestricted(user) ? 'false' : 'true'}`,
    ...(clientId ? [`    companyId: ${yamlScalar(clientId)}`] : []),
    `    readOnly: ${user.readOnly === true ? 'true' : 'false'}`,
    '',
    // La siembra inicial usa la misma identidad y la misma raíz de skills: crea
    // una vez los agentes y la rutina del plan, con las skills del rol.
    '- id: faberloom-defaults',
    '  config:',
    `    ownerId: ${yamlScalar(user.email)}`,
    `    role: ${yamlScalar(faberloomRole(user))}`,
    `    readOnly: ${user.readOnly === true ? 'true' : 'false'}`,
    `    skillsCatalogRoot: ${yamlScalar(cfg.skillsCatalogRoot)}`,
    `    skillsSharedRoot: ${yamlScalar(cfg.skillsSharedRoot)}`,
    `    agentsSharedRoot: ${yamlScalar(cfg.agentsSharedRoot)}`,
    `    agentProvider: ${yamlScalar(cfg.agentProvider)}`,
    `    agentModel: ${yamlScalar(cfg.agentModel)}`,
    `    agentApiKeyEnv: ${yamlScalar(cfg.agentApiKeyEnv)}`,
    // Edicion global de los agentes base: lo que un Admin/CEO cambia en un
    // agente del catalogo se publica aqui y se aplica a todos los usuarios.
    `    globalAgentsFile: ${yamlScalar(cfg.globalAgentsFile)}`,
    '',
    // El despachador persistente: sin el nadie inicia las rutinas con
    // disparador de fecha o recurrencia cuando el usuario no tiene el panel abierto.
    '- id: faberloom-execution',
    '  config:',
    `    ownerId: ${yamlScalar(user.email)}`,
    '    enabled: true',
    `    intervalMs: ${cfg.dispatcherIntervalMs}`,
    '',
    // Receptor de correo: sondea el IMAP que el propio usuario configuro en
    // Conexiones y convierte los mensajes nuevos en eventos de rutina.
    '- id: faberloom-inbound',
    '  config:',
    `    ownerId: ${yamlScalar(user.email)}`,
    `    role: ${yamlScalar(String(user.role || ''))}`,
    `    enabled: ${cfg.inboundEnabled ? 'true' : 'false'}`,
    `    intervalMs: ${cfg.inboundIntervalMs}`,
    `    mailbox: ${yamlScalar(cfg.inboundMailbox)}`,
    '',
    // Plazo de las esperas: una espera sin respuesta pasa a revision en el
    // despachador en vez de quedarse parada para siempre.
    '- id: faberloom-routines',
    '  config:',
    `    waitTimeoutMs: ${cfg.waitTimeoutMs}`,
    '',
    // Compartir Spaces y Work Flows: la consola transporta los grants entre
    // procesos y el correo de aceptación sale por el SMTP del propio usuario.
    '- id: faberloom-shares',
    '  config:',
    '    consoleBase: !!js process.env.CONSOLA_API_BASE ?? \'\'',
    '    consoleToken: !!js process.env.CONSOLA_TOKEN ?? \'\'',
    '',
    // Servidor MCP propio: escucha en un socket del home del usuario y el
    // gateway lo publica en /mcp autenticando con el token de cada cliente.
    '- id: faberloom-mcp-server',
    '  config:',
    `    ownerId: ${yamlScalar(user.email)}`,
    '    enabled: true',
    `    socketPath: ${yamlScalar(path.join(home, 'faberloom-mcp.sock'))}`,
    // La credencial interna con la que el gateway actúa como el propietario en la
    // ruta del espejo; sin ella esa ruta responde "unknown or revoked token".
    "    mirrorKey: !!js process.env.FABERLOOM_MIRROR_KEY ?? ''",
    // El espejo le envia un documento entero en cada empuje: el limite por
    // defecto del servidor MCP lo rechazaba ("request body too large") y la ruta
    // lo convertia en 502.
    `    maxBodyBytes: ${String(32 * 1024 * 1024)}`,
    '',
    // El espejo del lado servido: la fila debe estar MONTADA para que
    // `faberloom_mirror_apply` escriba lo que publica el escritorio, pero sus
    // ciclos quedan apagados. Si el lado web tambien empujara, devolveria sus
    // filas viejas al escritorio y reabriria los duplicados que este cambio
    // viene a cerrar. El escritorio es la fuente; la ruta aplica en el VPS.
    '- id: faberloom-mirror',
    '  config:',
    '    enabled: false',
    `    ownerId: ${yamlScalar(user.email)}`,
    `    gatewayUrl: ${yamlScalar(`https://${cfg.publicHost}`)}`,
    '    platform: web',
    `    intervalMs: ${String(cfg.mirrorIntervalMs)}`,
    // El escritorio recibe tambien las skills editadas globalmente.
    `    globalSkillsRoot: ${yamlScalar(cfg.globalSkillsRoot)}`,
  ]

  // Memoria: el modelo deja de ir directo a DeepSeek y pasa por el proxy de
  // TencentDB Agent Memory, que resuelve la identidad con el `PROXY_USER_KEY`
  // del proceso y añade la inyección/registro de memoria.
  if (memory && memory.userKey) {
    lines.push(
      '',
      '- id: llm-deepseek',
      '  config:',
      '    protocol: chat-completions',
      `    baseURL: ${yamlScalar(`${cfg.memoryProxyUrl}/dsh/${cfg.memoryServiceId}`)}`,
      '    apiKeyEnv: PROXY_USER_KEY',
      '    reasoningEffort: high',
    )
  }

  // El adaptador multi-proveedor (llm-pi-ai) viene montado en el bundle base y
  // el bundle de producto ya trae estas rutas por defecto; este patch las
  // restablece por usuario para que el despliegue sea dueño de su conjunto de
  // proveedores y de las referencias de clave. Los perfiles siguen al catálogo
  // instalado de pi-ai (endpoint, protocolo y modelos). `kimi` es el plan de
  // código (Anthropic Messages en api.kimi.com/coding; sin endpoint de modelos,
  // su lista sale del catálogo); `moonshotai`, la plataforma Moonshot. La clave
  // propia de un agente, resuelta por request, gana sobre estas referencias de
  // despliegue. Las claves se leen de estas variables de entorno (nunca del
  // repo), resueltas por request.
  lines.push(
    '',
    '- id: llm-pi-ai',
    '  config:',
    '    providers:',
    '      openai:',
    '        apiKeyEnv: OPENAI_API_KEY',
    '      anthropic:',
    '        apiKeyEnv: ANTHROPIC_API_KEY',
    '      google:',
    '        apiKeyEnv: GOOGLE_API_KEY',
    '      kimi:',
    '        apiKeyEnv: KIMI_API_KEY',
    '      moonshotai:',
    '        apiKeyEnv: MOONSHOT_API_KEY',
  )

  return `${lines.join('\n')}\n`
}

// ── Supervisión de instancias dsh por usuario ─────────────────────────
/** @type {Map<string, {uid:string,email:string,port:number,child:import('node:child_process').ChildProcess,alive:boolean,token:string|null}>} */
const instances = new Map()
const usedPorts = new Set()

function allocatePort() {
  for (let p = cfg.dshBasePort; p < cfg.dshBasePort + 500; p++) {
    if (!usedPorts.has(p)) {
      usedPorts.add(p)
      return p
    }
  }
  throw new Error('sin puertos libres para dsh')
}

function writeUserPatch(home, user, memory) {
  const file = path.join(home, 'harness.patch.yml')
  fs.writeFileSync(file, renderPatch(home, user, memory), 'utf8')
  return file
}

// Instrucciones permanentes del espacio de trabajo. `agent-instructions` lee el
// AGENTS.md del directorio de trabajo, así que este archivo es la forma nativa
// de fijar la política de FaberLoom para cada usuario.
const FABERLOOM_INSTRUCTIONS = `# FaberLoom · reglas del espacio de trabajo

## Fuente de verdad: el MCP de MWT.ONE

- Toda la información de negocio (pedidos, expedientes, clientes, productos, precios, marcas,
  tallas, inventario, pagos, cartera, documentos, analytics) llega **exclusivamente** por las
  herramientas del MCP \`mwt\`.
- **No navegues por internet.** No uses búsquedas ni descargas web para responder. Si te piden
  algo que no está en el MCP (por ejemplo el clima), dilo y ofrece lo que sí está.
- Si el MCP no tiene el dato, **no lo inventes**: pídelo al usuario o propone la tool que falte.

## Contratación pública de Costa Rica (MCP de SICOP)

- Si la pregunta trata de licitaciones, carteles, ofertas, adjudicaciones, contratos, órdenes de
  pedido, proveedores, precios o mercado de contratación pública de Costa Rica, o si vas a usar
  cualquier tool \`mcp__sicop__*\`, **carga primero la skill \`sicop-contratacion-publica\`**
  (tool \`skill\`) y sigue sus reglas. Es obligatoria, no opcional.
- Esa skill fija el sobre que debe acompañar toda cifra: \`nivel_medicion\`, \`cobertura_cruce\`,
  \`moneda\` y \`caveats\`. Una cifra sin su sobre es una respuesta incorrecta.
- No respondas de memoria: los datos salen del MCP \`sicop\`. Si el MCP no lo devuelve, dilo.

## Cómo trabajar

- Antes de operar sobre un módulo, usa la **skill** del módulo y la acción (por ejemplo
  \`mwt-compras-expedientes-leer\`). Respeta el rol y los permisos: usa solo las tools
  permitidas; otra tool devuelve 403.
- Lee con \`*_listar\`/\`*_obtener\` antes de escribir, y comprueba el resultado después.
- **Archivos temporales**: los intermedios van en \`$TMPDIR\` (que es \`$DSH_HOME/tmp\`),
  nunca en \`/tmp\`. La tool \`ctx_execute_file\` solo abre rutas dentro del home del usuario;
  un archivo en \`/tmp\` queda ilegible y obliga a repetir el trabajo.
- Documentos y reportes (proformas, listados, informes) se construyen con datos del MCP;
  si piden formato, colores o plantilla, aplícalos sobre esos datos.
- **Correo**: usa siempre \`faberloom_mail_search\` y \`faberloom_mail_read\` primero.
  1. \`faberloom_mail_search\` imprime el \`uid\` de cada mensaje y, cuando el buzón vive en un
     MCP de correo, también su \`originId\`. \`faberloom_mail_read\` lee con ese \`uid\` o con ese
     \`originId\`.
  2. Las dos tools buscan solas la conexión IMAP de **Conexiones** y, si no hay, el MCP de
     correo conectado (por ejemplo \`mcp__Hostinger-email__*\`). No repitas la búsqueda con las
     tools del MCP ni llames \`account_current\`: devuelve un id de relleno. Solo si
     \`faberloom_mail_*\` falla, usa \`messages_search\`, \`messages_text\` o
     \`messages_attachment\` del MCP.
  3. Si no hay IMAP ni MCP de correo conectado, dilo; no inventes ni resumas de memoria.
  4. Si la búsqueda avisa que no cubrió todo el buzón, dilo: no afirmes que no hay más.
  No adivines ni recorras uids en bucle. **No** llames a \`mwt_whoami\`,
  \`correo_mensaje_listar\`, \`expediente_buscar\`, \`cliente_listar\`, \`oc_listar\` ni a otras
  \`mcp__mwt__*\` para tareas de correo: solo contienen datos de negocio ya registrados y no
  aportan a leer el buzón. \`faberloom_mail_read\` devuelve el **texto** de los adjuntos, no el
  archivo.
- **Cuándo usar el MCP \`mwt\`**: para toda consulta o acción de **negocio** —expedientes, OC,
  clientes, productos, precios, facturas, inventario, pagos, cartera, analytics— con
  independencia de cómo lo formule el usuario. Reconoce la intención de negocio; no esperes una
  frase literal. No lo uses para leer, resumir o contestar correo.
- **Un correo como primer mensaje es contexto, no una orden.** Cuando un Space se abre desde
  un correo, no leas el buzón ni consultes ni modifiques el MCP de negocio: resume en una línea
  lo que contiene y espera. Cuando el usuario pida algo —una pregunta o acción de negocio (crear
  el expediente, consultar una OC, un precio…), o el documento adjunto de la PO/OC— actúa
  entonces con las tools que correspondan; para el adjunto, usa el \`uid\` del correo de contexto.
- **Entregar un documento o imagen adjunto del correo**: entrega principal el **enlace** —
  \`faberloom_mail_attachment_link(uid, name?)\` sube el adjunto al storage de la consola
  (MinIO) con la identidad del propio usuario y devuelve la **URL de descarga**. Si el enlace
  no está disponible (sin sesión iniciada), guarda el original en el workspace con
  \`faberloom_mail_attachment(uid, name?)\`: queda en \`correo-adjuntos/\` y el usuario lo abre en
  la pestaña **Ficheros** de la barra lateral. **Nunca** reconstruyas el adjunto con reportes
  ni lo sustituyas por texto.
- **Enlaces de descarga**: todo enlace sale en markdown con el nombre del archivo como texto,
  nunca la URL cruda. Ejemplo: \`[Factura_EXP-505244-21_CLIENTE.html](URL firmada)\`. La URL
  firmada es larga y fea; dentro del enlace no se ve y sigue funcionando igual.
- Responde en español, con el resultado y las tools usadas.
`

function writeUserInstructions(home) {
  const file = path.join(home, 'AGENTS.md')
  fs.writeFileSync(file, FABERLOOM_INSTRUCTIONS, 'utf8')
  return file
}

// Siembra los presets de agente compartidos en la raíz de usuario del roster
// (`<DSH_HOME>/.agent-presets`), de donde `dsh-agent-presets` los descubre. Un
// preset propio del usuario (sin marca) nunca se pisa; los que el despliegue
// sembró (marcados en `.deployment-seeded.json`) se refrescan en cada arranque,
// de modo que un cambio en `agents-shared/` llega también a los usuarios que ya
// existían. El paso de adopción marca como sembrado un preset idéntico al origen
// creado antes de existir la marca, sin tocar uno editado por el usuario.
const PRESET_MARKER = '.deployment-seeded.json'

/** Igualdad recursiva de dos árboles: mismos archivos, mismos bytes. */
function sameTree(source, dest) {
  let entries
  try { entries = fs.readdirSync(source, { withFileTypes: true }) } catch { return false }
  let destEntries
  try { destEntries = fs.readdirSync(dest, { withFileTypes: true }) } catch { return false }
  if (entries.length !== destEntries.length) return false
  for (const entry of entries) {
    const from = path.join(source, entry.name)
    const to = path.join(dest, entry.name)
    if (entry.isDirectory()) {
      if (!sameTree(from, to)) return false
      continue
    }
    if (!entry.isFile()) return false
    try {
      if (!fs.readFileSync(from).equals(fs.readFileSync(to))) return false
    } catch { return false }
  }
  return true
}

/** Nombres de los presets ya sembrados por el despliegue, según la marca del home. */
function readSeededPresets(root) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(root, PRESET_MARKER), 'utf8'))
    return new Set(Array.isArray(parsed) ? parsed.filter(name => typeof name === 'string') : [])
  } catch { return new Set() }
}

function writeUserPresets(home) {
  if (!fs.existsSync(cfg.agentsSharedRoot)) return
  const root = path.join(home, '.agent-presets')
  fs.mkdirSync(root, { recursive: true })
  const seeded = readSeededPresets(root)
  let markerChanged = false
  for (const entry of fs.readdirSync(cfg.agentsSharedRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const source = path.join(cfg.agentsSharedRoot, entry.name)
    const dest = path.join(root, entry.name)
    if (fs.existsSync(dest) && !seeded.has(entry.name)) {
      if (!sameTree(source, dest)) continue
      seeded.add(entry.name)
      markerChanged = true
    }
    try {
      fs.rmSync(dest, { recursive: true, force: true })
      fs.cpSync(source, dest, { recursive: true })
      if (!seeded.has(entry.name)) {
        seeded.add(entry.name)
        markerChanged = true
      }
    } catch { /* el preset se reintenta en el próximo arranque */ }
  }
  if (markerChanged) {
    try {
      fs.writeFileSync(path.join(root, PRESET_MARKER), JSON.stringify([...seeded].sort(), null, 2), 'utf8')
    } catch { /* la marca se reescribe en el próximo arranque */ }
  }
}

function waitForToken(child, timeoutMs, onLog) {
  return new Promise((resolve, reject) => {
    let buf = ''
    const timer = setTimeout(() => {
      cleanup()
      reject(new Error('timeout esperando el token de dsh'))
    }, timeoutMs)
    const onData = (chunk) => {
      const text = chunk.toString('utf8')
      buf += text
      onLog(text)
      const m = buf.match(/dsh web:\s+\S*?[?&]token=([A-Za-z0-9_-]+)/)
      if (m) {
        const token = m[1]
        cleanup()
        resolve(token)
      }
    }
    const onExit = (code) => {
      cleanup()
      reject(new Error(`dsh terminó antes de estar listo (code ${code})`))
    }
    function cleanup() {
      clearTimeout(timer)
      child.stdout.off('data', onData)
      child.stderr.off('data', onData)
      child.off('exit', onExit)
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.on('exit', onExit)
  })
}

/**
 * Recreate the directories of the owner's registered Workspaces before the dsh
 * starts. Session↔Workspace grouping is decided by each session header's
 * canonical cwd; when a recorded Workspace directory is missing (an ephemeral
 * path outside the persistent volume, or a deleted folder), every session under
 * it drops to "Ungrouped". Recreating the directory restores the grouping the
 * owner expects. Best effort: a failure only logs.
 * @param home - the owner's DSH_HOME.
 */
function ensureWorkspaceDirs(home) {
  try {
    const file = path.join(home, 'storages', 'workspace.json')
    if (!fs.existsSync(file)) return
    const state = JSON.parse(fs.readFileSync(file, 'utf8'))
    const workspaces = state?.tables?.workspaces
    if (workspaces === null || typeof workspaces !== 'object') return
    for (const record of Object.values(workspaces)) {
      const dir = record !== null && typeof record === 'object' && typeof record.path === 'string' ? record.path : ''
      if (!dir.startsWith('/')) continue
      try {
        fs.mkdirSync(dir, { recursive: true })
      } catch (err) {
        console.error(`[gateway] no se pudo recrear el Workspace ${dir}: ${err.message}`)
      }
    }
  } catch (err) {
    console.error(`[gateway] no se pudo leer el registro de Workspaces de ${home}: ${err.message}`)
  }
}

/**
 * Keep the deployment's exempt-owner list current. The harness reads it before
 * the role and `productOnly` checks, so a gateway that predates the role
 * exemption still leaves these accounts outside the shared-key scope.
 * @param email - the account that just authenticated with an exempt role.
 */
function rememberUnrestrictedOwner(email) {
  const file = path.join(cfg.dataDir, 'shared', 'faberloom-unrestricted-owners.txt')
  const key = String(email || '').trim().toLowerCase()
  if (key.length === 0) return
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
    const known = new Set(current.split(/\r?\n/u).map(line => line.trim().toLowerCase()).filter(Boolean))
    if (known.has(key)) return
    const prefix = current.length === 0
      ? '# Cuentas exentas del alcance de la llave compartida.\n'
      : (current.endsWith('\n') ? current : `${current}\n`)
    fs.writeFileSync(file, `${prefix}${key}\n`, 'utf8')
  } catch (err) {
    console.error(`[gateway] no se pudo actualizar la lista de exentos: ${err.message}`)
  }
}

function startInstance(user, memory) {
  const startedAt = Date.now()
  const home = path.join(cfg.dataDir, user.id)
  fs.mkdirSync(home, { recursive: true })
  // Con el aislamiento activo este es el uid con el que corre el hijo; sin él,
  // `null` y todo sigue como antes. Va después del `mkdir` para que la tabla
  // nunca nombre un home que aún no existe.
  const tenant = tenantUidFor(user)
  writeConsolaTokenFile(user)
  // El dsh relee este archivo antes de cada llamada al board: la variable de
  // entorno solo siembra el proceso. El intervalo lo reescribe dentro de la
  // hora de vida, así que una sesión larga no pierde la Mesa.
  const boardTokenSeed = boardTokenFor(user)
  const boardTokenFile = writeBoardToken(home, boardTokenSeed)
  ensureWorkspaceDirs(home)
  // El registro de Workspaces se niega a cargar si un registro quedó fuera de
  // su orden, y con él caen el controlador de sesiones y el del selector de
  // carpetas. Un registro así solo puede venir de una escritura ajena (el
  // espejo transfería este dominio desde un escritorio), así que el orden se
  // repara antes de arrancar en vez de dejar al dueño sin producto.
  const repaired = repairWorkspaceOrder(home)
  if (repaired.added.length > 0) {
    console.error(`[gateway] orden de Workspaces de ${home} reparado: ${repaired.added.length} registro(s) fuera del orden (copia: ${repaired.backup})`)
  } else if (repaired.unreadable !== undefined) {
    console.error(`[gateway] no se pudo leer el registro de Workspaces de ${home}: ${repaired.unreadable}`)
  }
  const patchFile = writeUserPatch(home, user, memory)
  if (faberloomKeyUnrestricted(user)) rememberUnrestrictedOwner(user.email)
  writeUserInstructions(home)
  writeUserPresets(home)
  // El perfil materializa enlaces de módulos en `<home>/profiles`; si ese
  // almacén se creó antes que un paquete nuevo (una fila añadida después), la
  // fila falla al importarse. Se retira para que el launcher lo reconstruya.
  for (const stale of [path.join(home, 'profiles', 'node_modules'), path.join(home, 'profiles', cfg.dshProfile, '.dsh-module-fallback')]) {
    try { fs.rmSync(stale, { recursive: true, force: true }) } catch { /* el launcher lo recrea igualmente */ }
  }
  // Todo lo anterior lo escribió este proceso como root dentro del home: el
  // hijo no puede leer un token `0600 root` ni escribir en un Workspace que el
  // gateway acaba de recrear. La cesión va aquí, con el home ya preparado y
  // antes del spawn.
  if (tenant) adoptTenantHome(home, tenant)
  const port = allocatePort()
  const dshArgs = ['--profile', cfg.dshProfile, '--patch', patchFile, '--no-open', '--port', String(port), '--trusted-host', cfg.publicHost]
  // E1 · límites por proceso. --nofile y --cpu son por proceso (seguros);
  // no se usa --as (V8 reserva mucha memoria virtual y rompería Node) ni
  // --nproc (RLIMIT_NPROC es por UID y afectaría a todas las instancias).
  const limits = []
  if (cfg.nofileLimit > 0) limits.push(`--nofile=${cfg.nofileLimit}`)
  if (cfg.cpuLimitS > 0) limits.push(`--cpu=${cfg.cpuLimitS}`)
  const spawnCmd = limits.length ? 'prlimit' : cfg.dshBin
  const spawnArgs = limits.length ? [...limits, '--', cfg.dshBin, ...dshArgs] : dshArgs
  // Cap de heap de Node por instancia (evita que un usuario agote la RAM) y el
  // preload que re-lee el token de consola para que no caduque dentro del dsh.
  const watcher = path.join(__dirname, 'consola-token-watch.mjs')
  const importFlag = fs.existsSync(watcher) ? ` --import=${pathToFileURL(watcher).href}` : ''
  const nodeOptions = `${process.env.NODE_OPTIONS || ''} --max-old-space-size=${cfg.maxOldSpaceMb}${importFlag}`.trim()
  // Los temporales del proceso caen bajo el home del usuario: context-mode solo
  // abre archivos dentro de la raíz del proyecto, así que un `/tmp` compartido le
  // queda inaccesible cuando el modelo lo quiere procesar con ctx_execute_file.
  const tempDir = path.join(home, 'tmp')
  fs.mkdirSync(tempDir, { recursive: true })
  // El gateway corre como root y crea este directorio después de ceder el home
  // al inquilino: sin el chown, el dsh (uid del inquilino) no puede escribir en él.
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    const owner = fs.statSync(home)
    fs.chownSync(tempDir, owner.uid, owner.gid)
    fs.chmodSync(tempDir, 0o700)
  }
  const child = spawn(
    spawnCmd,
    spawnArgs,
    {
      cwd: home,
      // El hijo nunca hereda `SESSION_SECRET`, `DATABASE_URL` ni
      // `MEMORY_ADMIN_KEY` (ver `CHILD_ENV_DENY`); todo lo demás se conserva
      // para no romper el producto.
      env: stripChildSecrets({
        ...process.env,
        DSH_HOME: home,
        // El selector de directorios usa `os.homedir()` como "Home"; heredar
        // HOME=/root (capa efímera del contenedor y compartida) hace que los
        // Workspaces se creen fuera del volumen persistente y se pierdan al
        // recrear el contenedor, dejando sus sesiones sin `cwd`. HOME por
        // usuario los deja bajo /data/users/<id>.
        HOME: home,
        // TMPDIR, TMP y TEMP apuntan al home: `mktemp`, `tempfile` y cualquier
        // herramienta que respete el estándar escriben dentro de la raíz que
        // context-mode puede leer, en vez del `/tmp` del contenedor.
        TMPDIR: tempDir,
        TMP: tempDir,
        TEMP: tempDir,
        DEEPSEEK_API_KEY: cfg.deepseekKey,
        // Claves de despliegue de las rutas llm-pi-ai; el dsh las resuelve por
        // su `apiKeyEnv`. Resueltas con readSecret para que `<NAME>_FILE`
        // (Docker secret) funcione igual que la variable directa.
        OPENAI_API_KEY: cfg.openaiKey,
        ANTHROPIC_API_KEY: cfg.anthropicKey,
        GOOGLE_API_KEY: cfg.googleKey,
        KIMI_API_KEY: cfg.kimiKey,
        MOONSHOT_API_KEY: cfg.moonshotKey,
        // El parche referencia estos secretos como `!!js process.env.*`, así que
        // el proceso hijo debe recibir el valor resuelto (env o *_FILE).
        ...(cfg.mcpGatewayKey ? { MWT_MCP_GATEWAY_KEY: cfg.mcpGatewayKey } : {}),
        ...(cfg.faberloomGatewayKey ? { FABERLOOM_GATEWAY_KEY: cfg.faberloomGatewayKey } : {}),
        // El espejo del escritorio presenta esta credencial contra el MCP local
        // del inquilino (`faberloom-mcp-server.mirrorKey` del parche la lee de
        // aquí). Se pasa el valor resuelto para que `<NAME>_FILE` funcione igual
        // que la variable directa.
        ...(cfg.mirrorKey ? { FABERLOOM_MIRROR_KEY: cfg.mirrorKey } : {}),
        // El espejo del lado servido necesita su identidad para arrancar: sin
        // `ownerId` el servicio se declaraba apagado y el VPS nunca aplicaba lo
        // que el escritorio publicaba.
        FABERLOOM_MIRROR_ENABLED: '1',
        FABERLOOM_MIRROR_OWNER: user.email,
        FABERLOOM_MIRROR_URL: `https://${cfg.publicHost}`,
        // Este proceso ES el lado servido: el espejo lo reporta en su documento
        // y en su documento de estado.
        FABERLOOM_MIRROR_PLATFORM: 'web',
        // Mesa central (A-58): el dsh llama al gateway con un token de board
        // firmado; el gateway resuelve el actor de sus claims. `off` por
        // defecto; `shadow` compara, `on` delega.
        FABERLOOM_BOARD_REMOTE: process.env.FABERLOOM_BOARD_REMOTE ?? 'off',
        FABERLOOM_BOARD_REMOTE_URL: `http://127.0.0.1:${process.env.PORT ?? '8080'}`,
        ...(process.env.FABERLOOM_BOARD_REMOTE_TENANT
          ? { FABERLOOM_BOARD_REMOTE_TENANT: process.env.FABERLOOM_BOARD_REMOTE_TENANT }
          : {}),
        ...(boardTokenSeed.length > 0 ? { FABERLOOM_BOARD_REMOTE_TOKEN: boardTokenSeed } : {}),
        ...(boardTokenSeed.length > 0 ? { FABERLOOM_BOARD_REMOTE_TOKEN_FILE: boardTokenFile } : {}),
        // El servicio de compartir llama a la consola como el propio usuario: el
        // parche lee estos dos nombres como `!!js process.env.*`.
        CONSOLA_API_BASE: cfg.consolaApi,
        ...(typeof user.accessToken === 'string' && user.accessToken.length > 0 ? { CONSOLA_TOKEN: user.accessToken } : {}),
        // Con memoria activa el proveedor lee este credencial-ref; el dsh sigue
        // teniendo DEEPSEEK_API_KEY como respaldo del arranque.
        ...(memory && memory.userKey ? { PROXY_USER_KEY: memory.userKey } : {}),
        DSH_WEB_URL: `https://${cfg.publicHost}/`,
        // Modo del sandbox de shell detectado/forzado para este dsh.
        DSH_PERMISSION_MODE: cfg.dshPermissionMode,
        // `context-mode` otherwise falls back to Chinese in an image without a
        // system locale; the session-init form must read in English.
        CONTEXT_MODE_LOCALE: process.env.CONTEXT_MODE_LOCALE || 'en-US',
        // Identidad del usuario ante el storage de la consola: `faberloom_mail_attachment_link`
        // sube el adjunto a MinIO y devuelve un enlace de descarga.
        CONSOLA_API_BASE: cfg.consolaApi,
        ...(typeof user.consolaAccess === 'string' && user.consolaAccess.length > 0 ? { CONSOLA_TOKEN: user.consolaAccess } : {}),
        // El dsh re-lee este archivo para mantener el token al día (30 min de vida).
        CONSOLA_TOKEN_FILE: path.join(home, '.consola-token'),
        NODE_OPTIONS: nodeOptions,
      }),
      // El uid del inquilino solo se aplica cuando el gateway corre como root y
      // la tabla existe; Node exige privilegios para cambiar de uid.
      ...(tenant ? { uid: tenant.uid, gid: tenant.gid } : {}),
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  const inst = { uid: user.id, email: user.email, port, child, alive: true, token: null }
  // El intervalo empieza después del spawn: si `spawn` lanza, no queda un timer
  // reescribiendo el token de un proceso que nunca existió.
  const boardTokenRefresh = boardTokenSeed.length === 0 ? undefined : setInterval(() => {
    try {
      writeBoardToken(home, boardTokenFor(user))
    } catch (error) {
      console.error(`[gateway] no se pudo refrescar el token de board de ${user.email}: ${error.message}`)
    }
  }, 20 * 60_000)
  boardTokenRefresh?.unref()
  metrics.dshSpawns += 1
  logEvent({ ev: 'dsh_spawn', account: user.email, port, memory: Boolean(memory && memory.userKey) })
  child.on('exit', (code) => {
    inst.alive = false
    usedPorts.delete(port)
    if (boardTokenRefresh !== undefined) clearInterval(boardTokenRefresh)
    metrics.dshExits += 1
    logEvent({ ev: 'dsh_exit', account: user.email, port, code, uptimeMs: Date.now() - startedAt })
    console.error(`[gateway] dsh de ${user.email} terminó (code ${code})`)
  })
  inst.ready = waitForToken(child, cfg.dshReadyTimeoutMs, (t) => process.stdout.write(`[dsh:${user.id.slice(0, 8)}] ${t}`))
    .then((token) => {
      inst.token = token
      return inst
    })
    .catch((err) => {
      inst.alive = false
      usedPorts.delete(port)
      try { child.kill('SIGKILL') } catch { /* noop */ }
      instances.delete(user.id)
      throw err
    })
  instances.set(user.id, inst)
  return inst
}

async function ensureInstance(user) {
  if (cfg.staticDshPort) {
    const existing = instances.get(user.id)
    if (existing) return existing
    const inst = {
      uid: user.id,
      email: user.email,
      port: cfg.staticDshPort,
      token: cfg.staticDshToken,
      alive: true,
      child: { kill() {} },
    }
    instances.set(user.id, inst)
    return inst
  }
  const existing = instances.get(user.id)
  if (existing) {
    if (existing.alive && existing.token) return existing
    if (existing.alive) return existing.ready
    instances.delete(user.id)
  }
  const memory = await ensureMemoryIdentity(user)
  await refreshConsolaAccess(user)
  return startInstance(user, memory).ready
}

// ── Proxy ─────────────────────────────────────────────────────────────
const proxy = httpProxy.createProxyServer({ ws: true, changeOrigin: false, secure: false, xfwd: false })
proxy.on('error', (err, req, res) => {
  console.error('[gateway] proxy error:', err.message)
  if (res && typeof res.writeHead === 'function' && !res.headersSent) {
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('upstream dsh no disponible\n')
  } else if (res && typeof res.destroy === 'function') {
    res.destroy()
  }
})

const app = express()
app.disable('x-powered-by')
// Sólo se confían los proxies que de verdad añaden una dirección: con `true`,
// Express toma la entrada más a la izquierda de X-Forwarded-For, que la escribe
// el cliente, y la ventana de 120/min se reinicia rotando esa cabecera.
app.set('trust proxy', trustProxyHops(process.env.TRUST_PROXY_HOPS))

// ── API de la Mesa central (A-58/D-5) ─────────────────────────────────
// Apagada por defecto: el flag es la única puerta, y sin él el gateway no pide
// DATABASE_URL. Se monta aquí, antes del catch-all, para que /board se atienda
// en el gateway y no se proxye al dsh del usuario.
if (process.env.FABERLOOM_BOARD_API === '1') {
  const boardPool = await createBoardPool() // falla si falta DATABASE_URL
  installBoardApi(app, {
    pool: boardPool,
    // La cookie firmada lleva `email` y la empresa elegida (`ent`/`ents`), pero
    // NO el rol: la autorización sale del estado del gateway
    // (`gateway-users.json`), no de la cookie. Un rol ausente deja al actor sin
    // privilegios: sólo lee y escribe lo propio. Sin sesión no hay actor y la
    // API responde 401 UNAUTHENTICATED.
    resolveActor: req => {
      // El proceso `dsh` llama con el token de board firmado; el navegador
      // sigue usando la cookie. Ambos caminos terminan en el mismo actor.
      const authorization = req.get('authorization') || ''
      if (authorization.startsWith('Bearer ')) {
        const claims = verifyBoardToken(authorization.slice(7))
        if (claims === undefined) return null
        return { email: claims.email, tenantId: claims.tenantId, tenantIds: claims.tenantIds, role: claims.role }
      }
      const session = getSession(req)
      if (!session) return null
      return {
        email: session.email,
        tenantId: session.ent ?? session.ents?.[0],
        tenantIds: session.ents,
        role: readUserState(session.email)?.role,
      }
    },
  })
  console.log('[gateway] API de la Mesa montada en /board')
}

// ── M9 · fuentes del healthcheck ampliado ─────────────────────────────
function readFileSafe(file, max = 4096) {
  try { return fs.readFileSync(file, 'utf8').slice(0, max) } catch { return null }
}
function backupStatus() {
  try {
    const stat = fs.statSync(cfg.backupStatusFile)
    return { file: cfg.backupStatusFile, at: stat.mtime.toISOString(), text: (readFileSafe(cfg.backupStatusFile, 300) || '').trim() }
  } catch {
    return { file: cfg.backupStatusFile, at: null, text: null }
  }
}
function buildIdentity() {
  const forkSha = (readFileSafe(cfg.forkShaFile, 64) || '').trim() || null
  const manifest = readFileSafe(cfg.manifestFile, 8000)
  // "Drift": el manifiesto debe citar el SHA construido; si no, la imagen y lo
  // declarado divergen. Null cuando falta el SHA o el manifiesto (no hay señal).
  const manifestDrift = forkSha === null || manifest === null ? null : !manifest.includes(forkSha)
  return { forkSha, manifest: cfg.manifestFile, manifestPresent: manifest !== null, manifestDrift }
}

app.get('/healthz', (_req, res) => {
  res.json({
    ok: true,
    publicHost: cfg.publicHost,
    consolaApi: cfg.consolaApi,
    mcpConfigured: Boolean(cfg.mcpGatewayKey),
    sicopConfigured: Boolean(cfg.sicopUrl),
    permissionMode: cfg.dshPermissionMode,
    faberloomConfigured: Boolean(cfg.faberloomUrl && cfg.faberloomGatewayKey),
    memoryEnabled: cfg.memoryEnabled,
    memoryConfigured: cfg.memoryEnabled && Boolean(cfg.memoryAdminKey),
    contextModeEnabled: cfg.contextModeEnabled,
    dispatcher: {
      intervalMs: cfg.dispatcherIntervalMs,
      inboundEnabled: cfg.inboundEnabled,
      inboundIntervalMs: cfg.inboundEnabled ? cfg.inboundIntervalMs : null,
      waitTimeoutMs: cfg.waitTimeoutMs,
    },
    lastBackup: backupStatus(),
    build: buildIdentity(),
    rateLimits: {
      loginPerMin: cfg.loginRateLimitPerMin,
      mcpPerMin: cfg.mcpRateLimitPerMin,
      llmPerMin: LLM_RATE_LIMIT_PER_MIN,
    },
    instances: instances.size,
  })
})

// M4 · métricas Prometheus para observabilidad por instancia.
app.get('/metrics', (_req, res) => {
  res.type('text/plain; version=0.0.4').send(prometheus({ instances: instances.size, faberloom: faberloomMetrics() }))
})

// Marca del producto: el favicon de la app y del login es el icono FaberLoom,
// el mismo cuadrado naranja que usa la aplicación de escritorio. Se sirve PNG
// en las rutas que un cliente de conectores espera como imagen raster y SVG en
// la ruta de 512; `no-cache` evita que un favicon anterior quede pegado.
const iconAssets = {
  png32: path.join(import.meta.dirname, 'assets', 'faberloom_favicon32.png'),
  png512: path.join(import.meta.dirname, 'assets', 'faberloom_appicon512.png'),
  png180: path.join(import.meta.dirname, 'assets', 'faberloom_appicon180.png'),
  svg512: path.join(import.meta.dirname, 'assets', 'faberloom_appicon512.svg'),
}
app.get(['/favicon.ico', '/favicon.png', '/faberloom_favicon32.png'], (_req, res) => {
  res.type('image/png')
  res.set('cache-control', 'no-cache, max-age=0, must-revalidate')
  res.sendFile(iconAssets.png32)
})
app.get(['/faberloom_appicon512.png', '/apple-touch-icon.png'], (_req, res) => {
  res.type('image/png')
  res.set('cache-control', 'no-cache, max-age=0, must-revalidate')
  res.sendFile(iconAssets.png512)
})
app.get('/faberloom_appicon180.png', (_req, res) => {
  res.type('image/png')
  res.set('cache-control', 'no-cache, max-age=0, must-revalidate')
  res.sendFile(iconAssets.png180)
})
app.get(['/favicon.svg', '/faberloom_favicon32.svg', '/faberloom_appicon.svg', '/faberloom_appicon512.svg'], (_req, res) => {
  res.type('image/svg+xml')
  res.set('cache-control', 'no-cache, max-age=0, must-revalidate')
  res.sendFile(iconAssets.svg512)
})

// Tipografía de marca para las páginas sin sesión: solo se sirven los tres
// archivos declarados en AUTH_FONTS, nunca un nombre del cliente.
const AUTH_FONT_FILES = new Set(['geist.woff2', 'geist-mono.woff2', 'eb-garamond-italic.woff2'])
app.get('/fonts/:file', (req, res) => {
  const file = String(req.params.file)
  if (!AUTH_FONT_FILES.has(file)) {
    res.status(404).end()
    return
  }
  res.type('font/woff2')
  res.set('cache-control', 'public, max-age=31536000, immutable')
  res.sendFile(path.join(import.meta.dirname, 'assets', 'fonts', file))
})

// Canal de actualización del escritorio FaberLoom. El paquete calcula la URL de su
// actualizador como <origen>/_/harness/desktop/stable/<target>/<archivo>, así que esta
// ruta sirve el árbol que scripts/publish-desktop-channel.ps1 deja en el directorio
// montado. No se acepta un nombre arbitrario del cliente: el target tiene que ser uno
// de los tres del canal, el nombre tiene que ser simple, y la ruta resuelta tiene que
// seguir dentro del directorio de ese target, de modo que ningún nombre salga del canal.
const DESKTOP_CHANNEL_ROOT = process.env.DESKTOP_CHANNEL_DIR || '/opt/mwt/harness-desktop-channel'
const DESKTOP_CHANNEL_TARGETS = new Set(['mac-arm64', 'mac-x64', 'win-x64'])
const DESKTOP_CHANNEL_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
app.get('/_/harness/desktop/stable/:target/:file', (req, res) => {
  const target = String(req.params.target)
  const file = String(req.params.file)
  const targetRoot = path.join(DESKTOP_CHANNEL_ROOT, '_', 'harness', 'desktop', 'stable', target)
  const filePath = path.join(targetRoot, file)
  if (!DESKTOP_CHANNEL_TARGETS.has(target)
    || !DESKTOP_CHANNEL_FILE.test(file)
    || !filePath.startsWith(`${targetRoot}${path.sep}`)) {
    res.status(404).end()
    return
  }
  // La metadata del canal es la única pieza mutable: servirla cacheada dejaría al
  // cliente sin ver nunca una versión nueva. Los artefactos sí se cachean un año,
  // porque su nombre lleva la versión que contienen.
  res.set('cache-control', file.endsWith('.yml') ? 'no-cache' : 'public, max-age=31536000, immutable')
  res.sendFile(filePath, (error) => {
    if (error !== undefined && !res.headersSent) res.status(404).end()
  })
})

app.get('/login', (req, res) => {
  const sess = getSession(req)
  if (sess) {
    // A-58: the tenant is resolved from the account; the user is never asked to
    // pick one. Every legal_entity_id travels in companyIds.
    return res.redirect(303, '/')
  }
  // M7 · el token se reutiliza si ya existe. Rotarlo en cada GET invalidaba el
  // formulario de otra pestaña o el de una petición posterior del navegador a
  // /login (favicon/extensión), que es lo que producía "sesión del formulario
  // expiró" con un token que el usuario acababa de recibir.
  const carried = csrfCookies(req)
  const csrf = carried[0] ?? newCsrfToken()
  if (carried.length === 0) res.setHeader('Set-Cookie', csrfCookieValue(csrf))
  res.type('html').send(loginPage(req.query.e, csrf))
})

app.post('/login', express.urlencoded({ extended: false }), async (req, res) => {
  const usuario = String(req.body.usuario || '').trim()
  const password = String(req.body.password || '')
  if (!usuario || !password) return res.redirect(303, '/login?e=missing')
  // M6 · rate limit por cuenta además del de nginx por IP (protección tras NAT).
  if (!loginAccountLimiter(usuario.toLowerCase()) || !loginIpLimiter(req.ip || 'unknown')) {
    metrics.logins.limited += 1
    metrics.rateLimited.login += 1
    logEvent({ ev: 'login', result: 'limited', account: usuario })
    return res.redirect(303, '/login?e=limited')
  }
  // M7 · CSRF: el campo oculto debe coincidir con la cookie fijada en GET /login.
  if (!verifyCsrf(req)) {
    metrics.logins.auth += 1
    logEvent({ ev: 'login', result: 'csrf', account: usuario })
    return res.redirect(303, '/login?e=csrf')
  }
  let resp
  try {
    resp = await fetch(`${cfg.consolaApi}/auth/login/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ usuario, password }),
    })
  } catch (err) {
    console.error('[gateway] consola login inalcanzable:', err.message)
    metrics.logins.upstream += 1
    return res.redirect(303, '/login?e=upstream')
  }
  if (!resp.ok) {
    metrics.logins.auth += 1
    logEvent({ ev: 'login', result: 'auth', account: usuario })
    return res.redirect(303, `/login?e=auth`)
  }
  let data
  try {
    data = await resp.json()
  } catch {
    metrics.logins.auth += 1
    return res.redirect(303, '/login?e=auth')
  }
  const user = data.user
  if (!user || !user.id || !user.email) {
    metrics.logins.auth += 1
    return res.redirect(303, '/login?e=auth')
  }

  const legalEntityIds = Array.isArray(user.legal_entity_ids) ? user.legal_entity_ids : []
  // G7 · tenant automático: se conserva la empresa elegida antes y, si no hay, se
  // usa la principal de la cuenta (`legal_entity_id` de la ficha del usuario). Solo
  // se ofrece el selector cuando ninguna de las dos existe.
  const allowed = legalEntityIds.map(String)
  const priorEntity = readUserState(user.email)?.entityId
  const defaultEntity = await resolveDefaultEntity(data.access, String(user.id))
  const entityId = [priorEntity, defaultEntity]
    .find(candidate => typeof candidate === 'string' && allowed.includes(candidate))
  // G7 · nombres de empresa para el selector manual y para el parche del dsh.
  // Best-effort: si la consola no responde, se muestra el id y nada más.
  const entNames = await resolveEntityNames(data.access, allowed)
  const sessionUser = {
    id: user.id,
    email: user.email,
    legalEntityIds,
    ...(entityId === undefined ? {} : { entityId }),
    ...(Object.keys(entNames).length === 0 ? {} : { entNames }),
    role: typeof user.role === 'string' ? user.role : '',
    readOnly: deriveReadOnly(user),
    ...(typeof data.access === 'string' ? { consolaAccess: data.access } : {}),
    ...(typeof data.refresh === 'string' ? { consolaRefresh: data.refresh } : {}),
  }

  let inst
  try {
    rememberUser(sessionUser)
    inst = await ensureInstance(sessionUser)
  } catch (err) {
    console.error('[gateway] no se pudo arrancar dsh:', err.message)
    return res.redirect(303, '/login?e=harness')
  }
  const payload = {
    uid: user.id,
    email: user.email,
    name: user.full_name || '',
    ents: legalEntityIds,
    ...(Object.keys(entNames).length === 0 ? {} : { entNames }),
    ...(entityId === undefined ? {} : { ent: entityId }),
    exp: Date.now() + cfg.cookieTtlMs,
  }
  const exchange = await exchangeDshToken(inst.port, inst.token)
  res.setHeader('Set-Cookie', [sessionCookieValue(payload), ...exchange.cookies])
  metrics.logins.ok += 1
  logEvent({ ev: 'login', result: 'ok', account: user.email, role: sessionUser.role, entity: entityId ?? null })
  // G7 · el tenant se resolvió solo; el selector (/entity) queda como cambio
  // manual, no como paso obligatorio.
  const home = '/'
  if (exchange.cookies.length > 0) {
    res.redirect(303, home)
  } else {
    // Respaldo: si el canje interno falla, conserva el comportamiento anterior.
    console.error('[gateway] canje de cookie de dsh vacio; se usa el token en la URL')
    res.redirect(303, `${home}?token=${encodeURIComponent(inst.token)}`)
  }
})

// M10 · "Olvidé mi contraseña": el invitado sin sesión pide el enlace de
// restablecimiento. Reenvía al endpoint público de la consola, que valida que
// la cuenta exista y esté activa y envía el email con la misma plantilla que el
// reset del panel de usuarios. La respuesta es neutra para no filtrar qué
// correos existen.
app.post('/forgot-password', express.urlencoded({ extended: false }), async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase()
  if (!email) return res.redirect(303, '/login?e=forgot-missing')
  if (!loginAccountLimiter(`forgot:${email}`) || !loginIpLimiter(req.ip || 'unknown')) {
    metrics.rateLimited.login += 1
    return res.redirect(303, '/login?e=limited')
  }
  if (!verifyCsrf(req)) return res.redirect(303, '/login?e=csrf')
  try {
    const resp = await fetch(`${cfg.consolaApi}/users/forgot-password/`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!resp.ok) return res.redirect(303, '/login?e=forgot-error')
  } catch (err) {
    console.error('[gateway] consola forgot-password inalcanzable:', err.message)
    return res.redirect(303, '/login?e=upstream')
  }
  logEvent({ ev: 'forgot-password', result: 'sent', account: email })
  return res.redirect(303, '/login?e=forgot-sent')
})

// G7 · Empresa por defecto del usuario según la consola (`legal_entity_id` de su
// ficha). Es best-effort: sin ella se conserva la elegida antes o no se fija
// tenant. Evita obligar a elegir cuando la cuenta ya tiene una empresa principal.
async function resolveDefaultEntity(accessToken, userId) {
  if (typeof accessToken !== 'string' || accessToken.length === 0 || typeof userId !== 'string') return undefined
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch(`${cfg.consolaApi}/users/${encodeURIComponent(userId)}/`, {
      headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return undefined
    const record = await response.json()
    return typeof record?.legal_entity_id === 'string' && record.legal_entity_id.length > 0 ? record.legal_entity_id : undefined
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

// G7 · Resuelve id de empresa → nombre comercial para etiquetar el selector.
// Devuelve un mapa (posiblemente vacío); nunca lanza. `is_parent=all` incluye las
// subsidiarias, que también pueden ser el `legal_entity_id` de un usuario.
async function resolveEntityNames(accessToken, ids) {
  if (typeof accessToken !== 'string' || accessToken.length === 0 || ids.length === 0) return {}
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  const headers = { authorization: `Bearer ${accessToken}`, accept: 'application/json' }
  const wanted = new Set(ids.map(String))
  const names = {}
  /** Keep only the wanted ids, preferring the first non-empty label. */
  const add = (id, ...labels) => {
    const key = id === undefined || id === null ? '' : String(id)
    if (key.length === 0 || !wanted.has(key) || names[key] !== undefined) return
    const label = labels.find(value => typeof value === 'string' && value.trim().length > 0)
    if (typeof label === 'string') names[key] = label.trim()
  }
  try {
    // `portal/me/` works for every role (client_b2b gets 403 on `clientes/`);
    // it returns `empresas: [{ id, nombre, razon_social }]`.
    try {
      const me = await fetch(`${cfg.consolaApi}/portal/me/`, { headers, signal: controller.signal })
      if (me.ok) {
        const data = await me.json()
        for (const empresa of data?.empresas ?? []) {
          if (empresa === null || typeof empresa !== 'object') continue
          add(empresa.id, empresa.nombre, empresa.razon_social)
        }
      }
    } catch {
      // Fall through to the clientes/ fallback.
    }
    if (Object.keys(names).length === 0) {
      const response = await fetch(`${cfg.consolaApi}/clientes/?is_parent=all`, { headers, signal: controller.signal })
      if (response.ok) {
        const payload = await response.json()
        const rows = Array.isArray(payload) ? payload : (payload?.results ?? [])
        for (const row of rows) {
          if (row === null || typeof row !== 'object') continue
          add(row.id, row.nombre_comercial, row.razon_social)
        }
      }
    }
    return names
  } catch {
    return names
  } finally {
    clearTimeout(timer)
  }
}

// El escritorio firma con la consola y no tiene la cookie del gateway: canjea su
// bearer por un token de Mesa con la misma firma y el mismo tenant que recibe el
// dsh al iniciar sesión. La consola valida el bearer; el gateway solo firma un
// token de una hora, así que el escritorio lo renueva sin volver a pedir clave.
app.post('/board-token', express.json({ limit: '8kb' }), async (req, res) => {
  const header = req.get('authorization') ?? ''
  const access = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (access.length === 0) return res.status(401).json({ error: 'UNAUTHENTICATED' })
  let profile
  try {
    const response = await fetch(`${cfg.consolaApi}/users/me/profile/`, {
      headers: { authorization: `Bearer ${access}`, accept: 'application/json' },
    })
    if (!response.ok) return res.status(401).json({ error: 'UNAUTHENTICATED' })
    profile = await response.json()
  } catch (err) {
    console.error('[gateway] consola profile inalcanzable:', err.message)
    return res.status(502).json({ error: 'UPSTREAM' })
  }
  const user = {
    email: typeof profile?.email_plain === 'string' ? profile.email_plain : '',
    role: typeof profile?.role_default === 'string' ? profile.role_default : '',
    legalEntityIds: typeof profile?.legal_entity_id === 'string' ? [profile.legal_entity_id] : [],
  }
  const token = boardTokenFor(user)
  if (token.length === 0) return res.status(409).json({ error: 'NO_TENANT' })
  // El escritorio guarda este token en su home: dura como una credencial de
  // dispositivo, no como una sesión de navegador, y se renueva al iniciar sesión.
  const issued = verifyBoardToken(token)
  if (issued === undefined) return res.status(500).json({ error: 'SIGNING' })
  const longLived = signBoardToken({ ...issued, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 })
  const claims = verifyBoardToken(longLived)
  res.setHeader('Cache-Control', 'no-store')
  return res.json({
    token: longLived,
    tenantId: claims?.tenantId ?? null,
    role: claims?.role ?? null,
    expiresAt: claims?.exp ?? null,
  })
})

// G7 · Selector de entidad: con varias empresas no hay tenant único. El usuario
// elige una, el gateway reinicia su dsh con el parche que fija X-MWT-Client-ID.
// A-58: la empresa no se pregunta. Todas las legal_entity_ids del usuario
// viajan en `companyIds`; el tablero de admin/CEO es cross-tenant. La ruta se
// conserva solo como redirección para enlaces antiguos.
app.get('/entity', (req, res) => {
  const sess = getSession(req)
  if (!sess) return res.redirect(303, '/login')
  res.redirect(303, '/')
})

app.post('/entity', (req, res) => {
  const sess = getSession(req)
  if (!sess) return res.redirect(303, '/login')
  res.redirect(303, '/')
})

// Puente inverso del escritorio: el equipo del usuario no acepta conexiones
// entrantes, así que registra sus tokens y sondea esta ruta; cuando llega una
// llamada pública /mcp con uno de esos tokens, el gateway la encola y el
// escritorio la ejecuta contra su propio MCP local. Sin registro o con el
// escritorio cerrado, /mcp responde 503 en vez de fingir que llegó.
const desktopBridge = installDesktopMcpBridge(app, {
  consolaApi: cfg.consolaApi,
  dataDir: cfg.dataDir,
  userStateFile: cfg.userStateFile,
  pollTimeoutMs: 25_000,
  requestTimeoutMs: 120_000,
  offlineAfterMs: 45_000,
})

// Servidor MCP de FaberLoom: el cliente se autentica con el token que el
// propietario le dio, y el gateway enruta al dsh de ese propietario por el
// socket de su home. El gateway no guarda tokens: los localiza en el almacén
// del producto y sólo reenvía.
app.post('/mcp', express.raw({ type: '*/*', limit: '512kb' }), async (req, res) => {
  const started = Date.now()
  // M1 · rate limit por IP cliente antes de tocar el almacén o arrancar un dsh.
  if (!mcpLimiter(req.ip || 'unknown')) {
    metrics.mcpRequests.limited += 1
    metrics.rateLimited.mcp += 1
    logEvent({ ev: 'mcp', result: 'limited', ip: req.ip })
    return res.status(429).json({ jsonrpc: '2.0', id: null, error: mcpRateLimitError(cfg.mcpRateLimitPerMin) })
  }
  const header = req.get('authorization') || ''
  const headerToken = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  // A connector UI that cannot set an Authorization header (Claude's custom
  // connector on some builds) can present the same token as `?token=`; the
  // gateway accepts either and never logs the query string.
  const queryToken = typeof req.query?.token === 'string' ? req.query.token.trim() : ''
  const token = headerToken.length > 0 ? headerToken : queryToken
  const refuse = (status, message) => {
    metrics.mcpRequests.denied += 1
    logEvent({ ev: 'mcp', result: 'denied', status, ip: req.ip })
    return res.status(status).json({ jsonrpc: '2.0', id: null, error: { code: -32000, message } })
  }
  if (!token) return refuse(401, 'falta el token Bearer')
  const body = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body ?? {})
  // A desktop token is answered by the installation that minted it, even when
  // the mirror once copied the same row to the web home: routing by the live
  // desktop registration first is what keeps local files and sessions local.
  const routed = await desktopBridge.route({
    token,
    body,
    accept: req.get('accept') || 'application/json',
    reference: req.get('x-faberloom-work-reference') || undefined,
  })
  if (routed !== undefined) {
    if ('offline' in routed) {
      return refuse(503, 'FaberLoom está cerrado en ese equipo; abrelo para que la petición llegue')
    }
    metrics.mcpRequests.ok += 1
    logEvent({ ev: 'mcp', result: 'desktop', status: routed.status, ip: req.ip, ms: Date.now() - started })
    res.status(routed.status)
    res.setHeader('content-type', routed.contentType)
    res.setHeader('content-length', Buffer.byteLength(routed.body))
    if (typeof routed.sessionId === 'string' && routed.sessionId.length > 0) res.setHeader('mcp-session-id', routed.sessionId)
    return res.end(routed.body)
  }
  const owner = findOwnerByMcpToken(token)
  if (!owner) return refuse(401, 'token desconocido o revocado')
  const stored = readUserState(owner.email)
  if (!stored) return refuse(503, 'el propietario debe entrar una vez en FaberLoom')
  try {
    await ensureInstance({ ...stored, legalEntityIds: stored.legalEntityIds || [] })
  } catch (error) {
    console.error('[gateway] no se pudo arrancar dsh para MCP:', error.message)
    return refuse(503, 'no se pudo arrancar el harness del propietario')
  }
  const payload = Buffer.from(body, 'utf8')
  const upstream = http.request({
    socketPath: path.join(owner.home, 'faberloom-mcp.sock'),
    path: '/mcp',
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'content-length': payload.length, accept: req.get('accept') || 'application/json' },
  }, (reply) => {
    metrics.mcpRequests.ok += 1
    logEvent({ ev: 'mcp', result: 'ok', status: reply.statusCode || 502, owner: owner.email, ms: Date.now() - started })
    res.status(reply.statusCode || 502)
    for (const [name, value] of Object.entries(reply.headers)) {
      if (name.toLowerCase() === 'transfer-encoding') continue
      if (value !== undefined) res.setHeader(name, value)
    }
    reply.pipe(res)
  })
  upstream.on('error', () => refuse(502, 'el servidor MCP del propietario no responde'))
  upstream.end(payload)
})

app.get('/logout', (req, res) => {
  const sess = getSession(req)
  if (sess) {
    const inst = instances.get(sess.uid)
    if (inst) {
      try { inst.child.kill('SIGTERM') } catch { /* noop */ }
      instances.delete(sess.uid)
      usedPorts.delete(inst.port)
    }
  }
  clearSessionCookie(res)
  res.redirect(303, '/login?e=bye')
})

// Espejo de producto: el escritorio lee y escribe a través de esta ruta las filas
// de su propia casa en el despliegue, autenticada con el token de consola del
// propietario y reenviada a su servidor MCP. Sin la credencial responde 503, así
// que un despliegue que no lo configura lo dice en vez de fingir que sincroniza.
installMirrorRoute(app, {
  dataDir: cfg.dataDir,
  userStateFile: cfg.userStateFile,
  mirrorKey: cfg.mirrorKey,
  consolaApi: cfg.consolaApi,
  // Un primer ciclo entre dos casas ya pobladas empuja filas grandes (las
  // ejecuciones de rutina de un usuario pasan de un megabyte), así que el
  // limite y la espera se ponen por encima del valor por defecto del modulo.
  maxBodyBytes: 16 * 1024 * 1024,
  timeoutMs: 120_000,
  // El espejo puede ser la primera petición de una cuenta inactiva: sin esto el
  // socket no existe y la ruta responde 502. Es el mismo arranque que hace el login.
  ensureOwner: async (owner) => {
    const live = [...instances.values()].find((inst) => inst.email === owner.email && inst.alive && inst.token)
    if (live) return
    const stored = readUserState(owner.email)
    if (!stored) throw new Error('la cuenta no tiene sesión guardada; entra una vez por la web')
    await ensureInstance({ ...stored, legalEntityIds: stored.legalEntityIds || [] })
  },
})

// Proxy de modelo: la llave del despliegue se queda en el servidor. Va antes del
// catch-all porque el escritorio llega con un token de consola, no con la cookie
// de sesión del sitio; sin estas rutas un build sin llave no tendría modelo.
installLlmProxy(app, {
  consolaApi: cfg.consolaApi,
  apiKey: cfg.deepseekKey,
  upstream: (process.env.DEEPSEEK_UPSTREAM || 'https://api.deepseek.com').replace(/\/+$/, ''),
})

// Catch-all: exige sesión y proxya al dsh del usuario. M3 · si la sesión firmada
// sigue viva pero el proceso dsh se perdió (p. ej. tras un redeploy), se vuelve a
// arrancar en el momento desde gateway-users.json, sin obligar a re-login.
app.use(async (req, res) => {
  const sess = getSession(req)
  if (!sess) return res.redirect(303, '/login')
  let inst = instances.get(sess.uid)
  if (!inst || !inst.alive || !inst.token) {
    const stored = readUserState(sess.email)
    if (stored) {
      try {
        await ensureInstance({
          ...stored,
          legalEntityIds: stored.legalEntityIds || [],
          ...(typeof sess.ent === 'string' && sess.ent.length > 0 ? { entityId: sess.ent } : {}),
        })
        logEvent({ ev: 'session_respawn', account: sess.email })
      } catch (err) {
        console.error('[gateway] no se pudo reanudar el dsh de la sesión:', err.message)
      }
    }
    inst = instances.get(sess.uid) ?? inst
    if (!inst || !inst.alive || !inst.token) {
      clearSessionCookie(res)
      return res.redirect(303, '/login?e=expired')
    }
  }
  proxy.web(req, res, { target: `http://127.0.0.1:${inst.port}` })
})

const server = http.createServer(app)

server.on('upgrade', (req, socket, head) => {
  const sess = getSession(req)
  const inst = sess ? instances.get(sess.uid) : undefined
  if (!inst || !inst.alive || !inst.token) {
    socket.destroy()
    return
  }
  proxy.ws(req, socket, head, { target: `http://127.0.0.1:${inst.port}` })
})

// Refresco en segundo plano de los tokens de consola: cada dsh re-lee su
// archivo, así que refrescar aquí mantiene viva la integración sin re-login.
setInterval(() => {
  void refreshStoredConsolaTokens().catch((err) => {
    console.error('[gateway] refresco de tokens de consola falló:', err.message)
  })
}, 5 * 60 * 1000).unref()

// Un dsh solo existe mientras alguien lo usa o el espejo lo despierta. Una
// rutina de correo debe correr con la PC apagada, asi que el gateway mantiene
// despierta a toda cuenta que tenga al menos una rutina activa. Sin esto, un
// reinicio del contenedor dejaba las rutinas del VPS paradas hasta el proximo
// login, aunque el escritorio estuviera apagado.
let routineKeepAliveRunning = false
async function ensureRoutineInstances() {
  if (routineKeepAliveRunning) return
  routineKeepAliveRunning = true
  try {
    for (const user of storedUsers()) {
      const live = instances.get(user.id)
      if (live?.alive && live.token) continue
      if (!hasActiveRoutine(user.id)) continue
      try {
        const stored = readUserState(user.email)
        if (!stored) continue
        await ensureInstance({ ...stored, legalEntityIds: stored.legalEntityIds || [] })
        logEvent({ ev: 'routine_instance_start', account: user.email })
      } catch (error) {
        console.error(`[gateway] no se pudo despertar la cuenta de ${user.email} para sus rutinas: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  } finally {
    routineKeepAliveRunning = false
  }
}
setTimeout(() => { void ensureRoutineInstances() }, 5_000).unref()
setInterval(() => { void ensureRoutineInstances() }, 60_000).unref()

// ── Apagado ordenado ──────────────────────────────────────────────────
function shutdown() {
  console.log('[gateway] apagando…')
  for (const inst of instances.values()) {
    try { inst.child.kill('SIGTERM') } catch { /* noop */ }
  }
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 5000).unref()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

server.listen(cfg.port, '0.0.0.0', () => {
  console.log(`[gateway] escuchando en :${cfg.port} · host=${cfg.publicHost} · consola=${cfg.consolaApi}`)
  console.log(`[gateway] sandbox de shell para dsh: ${cfg.dshPermissionMode}`)
  if (!cfg.mcpGatewayKey) console.warn('[gateway] MWT_MCP_GATEWAY_KEY vacío: el MCP no confiará la identidad')
  if (!cfg.deepseekKey) console.warn('[gateway] DEEPSEEK_API_KEY vacío: el harness no tendrá modelo')
  if (cfg.memoryEnabled) {
    if (!cfg.memoryAdminKey) console.warn('[gateway] memoria activada sin MEMORY_ADMIN_KEY: se usa DeepSeek directo')
    else console.log(`[gateway] memoria activa · core=${cfg.memoryCoreUrl} · proxy=${cfg.memoryProxyUrl} · serviceId=${cfg.memoryServiceId}`)
  }
})

// ── Página de login ───────────────────────────────────────────────────
/** Escape text interpolated into HTML (names and ids come from the console). */
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

// Las páginas sin sesión del gateway no cargan el CSS del cliente, así que
// repiten aquí el sistema de marca de FaberLoom: las tres familias
// tipográficas (Geist para interfaz, Geist Mono para datos, EB Garamond
// itálica para títulos y wordmark), los tokens crema/tinta/coral y el tema
// claro y oscuro. `GET /fonts/:file` sirve los woff2 desde assets/fonts.
const AUTH_FONTS = `
  @font-face{font-family:'Geist';font-style:normal;font-weight:300 700;font-display:swap;src:url('/fonts/geist.woff2') format('woff2')}
  @font-face{font-family:'Geist Mono';font-style:normal;font-weight:400 500;font-display:swap;src:url('/fonts/geist-mono.woff2') format('woff2')}
  @font-face{font-family:'EB Garamond';font-style:italic;font-weight:400 600;font-display:swap;src:url('/fonts/eb-garamond-italic.woff2') format('woff2')}
`
const AUTH_FONT = "'Geist',-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Hiragino Sans GB','Microsoft YaHei',Helvetica,Arial,sans-serif"
const AUTH_MONO = "'Geist Mono','SF Mono','JetBrains Mono','Fira Code',Consolas,'Liberation Mono',Menlo,Courier,'PingFang SC','Microsoft YaHei'"
const AUTH_SERIF = "'EB Garamond',Georgia,'Times New Roman',serif"

// El tema de estas páginas es local (no hay sesión todavía): se elige con el
// botón de la esquina, se recuerda en localStorage y, sin elección previa,
// sigue al sistema. El atributo se fija antes del primer pintado para que no
// haya parpadeo; sin JavaScript la base clara es la que queda.
const AUTH_APPEARANCE_KEY = 'faberloom-appearance'
const AUTH_APPEARANCE_EARLY = `
  (function () {
    try {
      var stored = localStorage.getItem('${AUTH_APPEARANCE_KEY}')
      if (stored !== 'light' && stored !== 'dark') {
        stored = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
      }
      document.documentElement.setAttribute('data-appearance', stored)
    } catch (error) {
      document.documentElement.setAttribute('data-appearance', 'light')
    }
  })();
`
const AUTH_SUN = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">'
  + '<circle cx="8" cy="8" r="3.1" fill="none" stroke="currentColor" stroke-width="1.3"/>'
  + '<path fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" d="M8 1.4v1.6M8 13v1.6M1.4 8h1.6M13 8h1.6M3.3 3.3l1.2 1.2M11.5 11.5l1.2 1.2M12.7 3.3l-1.2 1.2M4.5 11.5l-1.2 1.2"/></svg>'
const AUTH_MOON = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">'
  + '<path fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" d="M13.2 9.9A5.4 5.4 0 0 1 6.1 2.8a5.6 5.6 0 1 0 7.1 7.1Z"/></svg>'
const AUTH_TOGGLE = '<button type="button" id="appearance-toggle" class="appearance"></button>'
const AUTH_APPEARANCE_SCRIPT = `
  (function () {
    var key = '${AUTH_APPEARANCE_KEY}'
    var root = document.documentElement
    var button = document.getElementById('appearance-toggle')
    var sun = '${AUTH_SUN}'
    var moon = '${AUTH_MOON}'
    function label(value) {
      return value === 'dark' ? 'Cambiar al modo claro' : 'Cambiar al modo oscuro'
    }
    function paint(value) {
      root.setAttribute('data-appearance', value)
      if (button === null) return
      button.innerHTML = value === 'dark' ? sun : moon
      button.setAttribute('aria-label', label(value))
      button.setAttribute('title', label(value))
      button.setAttribute('aria-pressed', value === 'dark' ? 'true' : 'false')
    }
    function current() {
      var value = root.getAttribute('data-appearance')
      return value === 'dark' ? 'dark' : 'light'
    }
    paint(current())
    if (button !== null) button.addEventListener('click', function () {
      var next = current() === 'dark' ? 'light' : 'dark'
      paint(next)
      try { localStorage.setItem(key, next) } catch (error) { /* almacenamiento bloqueado */ }
    });
  })();
`
const AUTH_CSS = `
  ${AUTH_FONTS}
  /* --auth-primary is the surface behind the submit label, so it is deeper than
     the brand coral: #A24E2C carries the cream #F4F1ED at 5.09:1, where the
     coral #C96442 measures 3.46:1. The hover #94472A measures 5.84:1.
     --auth-coral keeps the brand value for the wordmark. On the dark theme the
     coral #CD6B4A already carries the ink label #1F1E1C at 4.60:1. */
  :root{color-scheme:light;--auth-bg:#F4F1ED;--auth-card:#fff;--auth-ink:#1F1E1C;--auth-text2:#5A544C;
        --auth-line:#D8D0C0;--auth-field:#fff;--auth-coral:#C96442;--auth-primary:#A24E2C;--auth-primary-ink:#F4F1ED;
        --auth-primary-hover:#94472A;--auth-err:#B4452E;--auth-shadow:0 16px 48px rgba(31,30,28,.10)}
  :root[data-appearance=dark]{color-scheme:dark;--auth-bg:#1F1E1C;--auth-card:#2A2724;--auth-ink:#F4F1ED;--auth-text2:#BEB6AB;
        --auth-line:#3D3A34;--auth-field:#1B1A18;--auth-coral:#CD6B4A;--auth-primary:#CD6B4A;--auth-primary-ink:#1F1E1C;
        --auth-primary-hover:#D97757;--auth-err:#D9695A;--auth-shadow:0 20px 56px rgba(0,0,0,.45)}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
       font-family:${AUTH_FONT};background:var(--auth-bg);color:var(--auth-ink);-webkit-font-smoothing:antialiased}
  .appearance{position:fixed;top:16px;left:16px;width:44px;height:44px;padding:0;margin:0;display:inline-flex;
       align-items:center;justify-content:center;border:1px solid var(--auth-line);border-radius:10px;
       background:var(--auth-card);color:var(--auth-text2);cursor:pointer}
  .appearance:hover{color:var(--auth-ink);border-color:var(--auth-coral)}
  .appearance:focus-visible{outline:2px solid var(--auth-coral);outline-offset:2px}
  .card{width:360px;max-width:92vw;background:var(--auth-card);border:1px solid var(--auth-line);border-radius:16px;
        padding:28px;box-shadow:var(--auth-shadow)}
  h1{font-size:18px;font-weight:600;margin:0 0 4px}
  /* Wordmark: Faber sostiene el coral, Loom toma la tinta del fondo. */
  .brand{font-family:${AUTH_SERIF};font-style:italic;font-weight:500;font-size:30px;line-height:1;
        letter-spacing:-0.005em;margin:0 0 6px}
  .brand .faber{color:var(--auth-coral)}
  .brand .loom{color:var(--auth-ink)}
  p.sub{margin:0 0 20px;font-size:13px;color:var(--auth-text2)}
  label:not(.opt){display:block;font-size:12px;color:var(--auth-text2);margin:14px 0 6px}
  input:not([type=radio]){width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--auth-line);
       background:var(--auth-field);color:var(--auth-ink);font-size:14px;font-family:inherit}
  input:not([type=radio]):focus{outline:none;border-color:var(--auth-coral);box-shadow:0 0 0 3px rgba(201,100,66,.18)}
  .secret{position:relative;display:block}
  .secret input{padding-right:40px}
  #secret-toggle{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:28px;height:28px;padding:0;margin:0;
                 border:0;border-radius:8px;background:transparent;color:var(--auth-text2);cursor:pointer;
                 display:inline-flex;align-items:center;justify-content:center}
  #secret-toggle:hover{background:rgba(31,30,28,.06);color:var(--auth-ink)}
  :root[data-appearance=dark] #secret-toggle:hover{background:rgba(244,241,237,.08)}
  button[type=submit]{margin-top:20px;width:100%;padding:12px;border:0;border-radius:10px;background:var(--auth-primary);
       color:var(--auth-primary-ink);font-weight:600;font-size:14px;cursor:pointer;font-family:inherit;
       display:inline-flex;align-items:center;justify-content:center;gap:8px}
  button[type=submit]:hover{background:var(--auth-primary-hover)}
  button[type=submit]:focus-visible{outline:2px solid var(--auth-ink);outline-offset:2px}
  button[type=submit][aria-busy=true]{cursor:progress}
  .spinner{display:none;width:14px;height:14px;border:2px solid currentColor;border-top-color:transparent;
       border-radius:50%;animation:auth-spin .8s linear infinite}
  button[type=submit][aria-busy=true] .spinner{display:inline-block}
  @keyframes auth-spin{to{transform:rotate(360deg)}}
  .err{margin-top:16px;padding:10px 12px;border-radius:10px;background:rgba(180,69,46,.10);
       border:1px solid var(--auth-err);color:var(--auth-err);font-size:13px}
  @media (prefers-reduced-motion:reduce){.spinner{animation:none;border-top-color:currentColor;opacity:.6}}
`
// El selector de empresa reutiliza el tema; sus opciones son radios en filas.
const AUTH_ENTITY_CSS = `
  .card{width:420px}
  .opt{display:flex;gap:10px;align-items:center;padding:11px 12px;border:1px solid rgba(255,255,255,.12);
       border-radius:10px;margin-top:8px;background:#1b1b1c;font-size:14px;cursor:pointer}
  .opt:hover{background:#2c2c2e}
  .name{font-weight:600}
  .id{display:block;font-size:11px;color:#adb2b8;margin-top:2px;font-family:${AUTH_MONO}}
`

// G7 · Página del selector de entidad (tenant). La etiqueta es el nombre de la
// empresa cuando el gateway pudo resolverlo (`entNames`), con el id debajo para
// soporte; el usuario también puede no fijar ninguna.
function loginPage(errCode, csrf = '') {
  const messages = {
    missing: 'Escribe usuario y contraseña.',
    auth: 'Usuario o contraseña incorrectos.',
    upstream: 'La consola no responde. Intenta de nuevo.',
    harness: 'No se pudo iniciar tu espacio de trabajo. Reintenta.',
    expired: 'Tu sesión expiró. Inicia de nuevo.',
    bye: 'Sesión cerrada.',
    limited: 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
    csrf: 'La sesión del formulario expiró. Recarga la página e inténtalo de nuevo.',
    'forgot-sent': 'Si el correo existe y está activo, te enviamos un enlace para restablecer la contraseña.',
    'forgot-missing': 'Escribe tu correo electrónico.',
    'forgot-error': 'No se pudo enviar el enlace. Inténtalo de nuevo.',
  }
  const msg = messages[errCode] || ''
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" type="image/svg+xml" href="/faberloom_favicon32.svg">
<title>Faberloom</title>
<script>${AUTH_APPEARANCE_EARLY}</script>
<style>${AUTH_CSS}
  a.forgot { display: inline-block; margin-top: 14px; font-size: 13px; color: var(--auth-text2); text-decoration: none; }
  a.forgot:hover { color: var(--auth-coral); text-decoration: underline; }
  dialog#forgot-dialog { border: 0; border-radius: 14px; padding: 0; width: min(92vw, 380px); color: inherit; background: transparent; }
  dialog#forgot-dialog::backdrop { background: rgba(6, 12, 24, 0.62); }
  dialog#forgot-dialog form { display: flex; flex-direction: column; gap: 10px; }
  dialog#forgot-dialog h2 { margin: 0 0 2px; font-size: 18px; }
  dialog#forgot-dialog .forgot-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 6px; }
</style></head>
<body>
  ${AUTH_TOGGLE}
  <form class="card" method="post" action="/login">
    <h1 class="brand"><span class="faber">Faber</span><span class="loom">Loom</span></h1>
    <p class="sub">Entra con tu usuario de la consola</p>
    <input type="hidden" name="_csrf" value="${csrf}">
    <label for="usuario">Usuario o correo</label>
    <input id="usuario" name="usuario" autocomplete="username" autofocus required>
    <label for="password">Contraseña</label>
    <span class="secret">
      <input id="password" name="password" type="password" autocomplete="current-password" required>
      <button type="button" id="secret-toggle" aria-label="Mostrar la contraseña" aria-pressed="false" title="Mostrar la contraseña"></button>
    </span>
    <button type="submit" id="login-submit"><span class="spinner" aria-hidden="true"></span><span>Entrar</span></button>
    <a class="forgot" href="#" id="forgot-open">¿Olvidaste tu contraseña?</a>
    ${msg ? `<div class="err">${msg}</div>` : ''}
  </form>
  <dialog id="forgot-dialog" aria-labelledby="forgot-title">
    <form class="card" method="post" action="/forgot-password">
      <h2 id="forgot-title">Recuperar contraseña</h2>
      <p class="sub">Escribe tu correo. Si la cuenta existe y está activa, te enviamos un enlace para restablecerla.</p>
      <input type="hidden" name="_csrf" value="${csrf}">
      <label for="forgot-email">Correo electrónico</label>
      <input id="forgot-email" name="email" type="email" autocomplete="email" required>
      <div class="forgot-actions">
        <button type="button" class="ghost" id="forgot-cancel">Cerrar</button>
        <button type="submit">Enviar enlace</button>
      </div>
    </form>
  </dialog>
  <script>
    ${AUTH_APPEARANCE_SCRIPT}
    // El envío navega a la misma página: el botón se marca ocupado mientras
    // dura la espera y se rearma si el usuario vuelve con el botón Atrás.
    (function () {
      var form = document.querySelector('form.card[action="/login"]')
      var submit = document.getElementById('login-submit')
      if (form === null || submit === null) return
      var arm = function (busy) { submit.setAttribute('aria-busy', busy ? 'true' : 'false') }
      arm(false)
      form.addEventListener('submit', function () { arm(true) })
      window.addEventListener('pageshow', function () { arm(false) })
    })();
    // Reveal/hide the password without leaving the form.
    (function () {
      var toggle = document.getElementById('secret-toggle')
      var field = document.getElementById('password')
      if (toggle === null || field === null) return
      var eye = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">'
        + '<path fill="none" stroke="currentColor" stroke-width="1.3" d="M1.5 8s2.4-4 6.5-4 6.5 4 6.5 4-2.4 4-6.5 4-6.5-4-6.5-4Z"/>'
        + '<circle cx="8" cy="8" r="1.9" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'
      var eyeOff = eye.replace('</svg>', '<path fill="none" stroke="currentColor" stroke-width="1.3" d="M3 13 13 3"/></svg>')
      var setState = function (visible) {
        var label = visible ? 'Ocultar la contraseña' : 'Mostrar la contraseña'
        toggle.innerHTML = visible ? eyeOff : eye
        toggle.setAttribute('aria-label', label)
        toggle.setAttribute('title', label)
        toggle.setAttribute('aria-pressed', visible ? 'true' : 'false')
      }
      setState(false)
      toggle.addEventListener('click', function () {
        var visible = field.type === 'password'
        field.type = visible ? 'text' : 'password'
        setState(visible)
        field.focus()
      })
    })();
    // Open/close the "olvidé mi contraseña" dialog without a page reload.
    (function () {
      var dialog = document.getElementById('forgot-dialog')
      var open = document.getElementById('forgot-open')
      var cancel = document.getElementById('forgot-cancel')
      if (dialog === null) return
      if (open !== null) open.addEventListener('click', function (event) {
        event.preventDefault()
        if (typeof dialog.showModal === 'function') dialog.showModal()
        else dialog.setAttribute('open', '')
        var field = document.getElementById('forgot-email')
        if (field !== null) field.focus()
      })
      if (cancel !== null) cancel.addEventListener('click', function () {
        if (typeof dialog.close === 'function') dialog.close()
        else dialog.removeAttribute('open')
      })
    })()
  </script>
</body></html>`
}
