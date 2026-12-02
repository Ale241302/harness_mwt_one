/**
 * Detección del MCP de correo conectado cuando la cuenta no tiene IMAP.
 *
 * La tool `faberloom_mail_search` lee el buzón IMAP que el usuario configura en
 * Conexiones. Cuando no existe, el servicio de inbound lanza un error y el
 * modelo tiende a reintentar la misma tool en vez de cambiar de fuente. Este
 * módulo reescribe ese error con el nombre exacto de las tools del MCP de correo
 * que sí está conectado (`mcp__<servidor>__<tool>`).
 */

/** Tools que identifican un MCP de correo conectado. */
const MAIL_MCP_TOOLS: ReadonlySet<string> = new Set([
  'folders_list',
  'messages_search',
  'messages_list',
  'messages_get',
  'messages_text',
  'messages_source',
  'messages_attachment',
])

/** Texto que emite el servicio de inbound cuando falta la conexión IMAP. */
const MISSING_MAILBOX = 'no hay un buzón IMAP configurado'

/** Un MCP conectado que sirve tools de correo. */
export interface MailMcpServer {
  /** Nombre del servidor tal como aparece en `mcp__<servidor>__<tool>`. */
  readonly server: string
  /** Nombres calificados que el modelo puede llamar, ordenados. */
  readonly tools: readonly string[]
}

/**
 * Agrupa los nombres `mcp__<servidor>__<tool>` por servidor y conserva solo las
 * tools de correo.
 * @param toolNames - todos los nombres de tool visibles en el registro.
 * @returns un elemento por servidor con al menos una tool de correo, en el orden del registro.
 */
export function mailMcpServers(toolNames: readonly string[]): MailMcpServer[] {
  const byServer = new Map<string, string[]>()
  for (const name of toolNames) {
    if (!name.startsWith('mcp__')) continue
    const separator = name.indexOf('__', 5)
    if (separator < 0) continue
    const tool = name.slice(separator + 2)
    if (!MAIL_MCP_TOOLS.has(tool)) continue
    const server = name.slice(5, separator)
    const tools = byServer.get(server) ?? []
    tools.push(name)
    byServer.set(server, tools)
  }
  return [...byServer].map(([server, tools]) => ({ server, tools: tools.sort() }))
}

/**
 * Reescribe el error de buzón ausente para que el modelo cambie de fuente en la
 * llamada siguiente en vez de reintentar esta tool.
 * @param message - el texto del error que lanzó el servicio de inbound.
 * @param toolNames - todos los nombres de tool visibles en el registro.
 * @returns el mensaje de reemplazo, o undefined cuando el error es otro.
 */
export function mailMcpFallback(message: string, toolNames: readonly string[]): string | undefined {
  if (!message.includes(MISSING_MAILBOX)) return undefined
  const [mail] = mailMcpServers(toolNames)
  if (mail === undefined) {
    return `${message}. Esta cuenta no tiene un MCP de correo conectado: pedile al usuario que lo conecte en Conexiones.`
  }
  return `${message}. El buzón de esta cuenta vive en el MCP "${mail.server}": usá ${mail.tools.join(', ')} en vez de esta tool, y no la reintentes.`
}
