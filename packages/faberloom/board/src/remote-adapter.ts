/**
 * Adapter that lets the board run against the central Mesa API (A-58). It reads
 * the actor from the signed board token the gateway injects into the `dsh`
 * process, so the process never needs the browser cookie.
 *
 * Reads are complete, and so are the item writes the board routes through
 * `create` and `commit`. The access audit is its own call because it must not
 * move `rowVersion` and the identity must stay the token's; the outbox
 * (reservations, messages, alerts) is a per-process lease queue and never
 * travels, while the item it touches is always the Mesa row.
 * @module @deepseek-ai/dsh-faberloom-board/remote-adapter
 */
import { randomUUID } from 'node:crypto'
import {
  BoardRemote,
  type BoardRemoteItem,
} from './remote.ts'
import type {
  BoardRemoteAdapter,
  BoardRemoteSettings,
} from './remote-port.ts'
import type {
  BoardApproveInput,
  BoardAssignment,
  BoardDiscardInput,
  BoardEditsInput,
  BoardIterateInput,
  BoardIterationResult,
  BoardSeverity,
  BoardWriter,
  FaberLoomBoardItem,
  FaberLoomBoardItemId,
} from './types.ts'

/** Claims the gateway signs into the board token. */
interface BoardTokenClaims {
  readonly email: string
  readonly tenantId: string
  readonly role: string
}

/**
 * Read the claims of the board token without verifying them. The gateway is the
 * verifier; the process only uses them to build the request identity and to
 * reject a response from another tenant.
 * @param token - `body.signature`.
 * @returns the claims.
 * @throws when the token has no readable body.
 */
export function decodeBoardToken(token: string): BoardTokenClaims {
  const body = token.split('.')[0] ?? ''
  try {
    const parsed = JSON.parse(Buffer.from(body.replaceAll('-', '+').replaceAll('_', '/'), 'base64').toString('utf8'))
    if (parsed === null || typeof parsed !== 'object') throw new Error('empty payload')
    return {
      email: String(parsed.email ?? ''),
      tenantId: String(parsed.tenantId ?? ''),
      role: String(parsed.role ?? ''),
    }
  } catch {
    throw new Error('faberloom: REMOTE_CONFIG_INVALID — the board token has no readable payload')
  }
}

/**
 * Project one central row onto the board item the panel consumes.
 * @param row - row returned by the API.
 * @returns the board item.
 */
export function toItem(row: BoardRemoteItem): FaberLoomBoardItem {
  const payload = row.payload as unknown as Partial<FaberLoomBoardItem>
  // The payload is the producer's copy and keeps whatever the item looked like
  // when it was written: a closed item still carries `column: TU_CRITERIO`
  // there. The row is the current truth for everything it states.
  const evidence = row.evidence ?? []
  return {
    ...payload,
    id: row.id as FaberLoomBoardItemId,
    ownerId: row.ownerId,
    spaceId: row.spaceId,
    businessKey: row.businessKey,
    state: row.state,
    column: (row.column ?? payload.column ?? 'TU_CRITERIO') as FaberLoomBoardItem['column'],
    rowVersion: row.rowVersion,
    title: row.title ?? payload.title ?? '',
    evidence: evidence.length > 0 ? evidence : (payload.evidence ?? []),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  } as FaberLoomBoardItem
}

/**
 * Build the adapter from the settings the board resolves from config or the
 * environment.
 * @param settings - base URL (without `/board`) and the signed board token.
 * @returns the adapter.
 */
export function createBoardRemoteAdapter(settings: BoardRemoteSettings): BoardRemoteAdapter {
  if (settings.baseUrl === undefined || settings.token === undefined) {
    throw new Error('faberloom: REMOTE_CONFIG_INVALID — baseUrl and token are required')
  }
  const claims = decodeBoardToken(settings.token)
  const client = new BoardRemote({
    baseUrl: `${settings.baseUrl.replace(/\/$/, '')}/board`,
    actor: { ...claims, token: settings.token },
    ...settings.tenant === undefined ? {} : { tenant: settings.tenant },
    ...settings.tokenFile === undefined ? {} : { tokenFile: settings.tokenFile },
  })
  return {
    async list(_actor, filter = {}) {
      // La lista del board es completa; la API pagina con un tope de 200. Las
      // páginas de una ventana viajan juntas porque leerlas en serie costaba una
      // ida y vuelta por cada 200 pedidos: con 1.500 filas la Mesa tardaba
      // segundos en abrir. La ventana se detiene en la primera página corta.
      const pageSize = 200
      const window = 4
      const items: FaberLoomBoardItem[] = []
      const seen = new Set<string>()
      for (let round = 0; ; round += 1) {
        if (round > 500) {
          throw new Error('faberloom: REMOTE_LIST_TOO_LARGE — the remote board exceeds the pagination cap')
        }
        const pages = await Promise.all(Array.from({ length: window }, (_, index) =>
          client.list({ ...filter, limit: pageSize, offset: (round * window + index) * pageSize })))
        let short = false
        for (const page of pages) {
          // Un alta entre dos páginas puede repetir una fila; el id la colapsa
          // para que la cola nunca muestre la misma tarjeta dos veces.
          for (const row of page) {
            if (seen.has(row.id)) continue
            seen.add(row.id)
            items.push(toItem(row))
          }
          if (page.length < pageSize) { short = true; break }
        }
        if (short) return items
      }
    },
    async get(_actor, id) {
      return toItem(await client.get(id))
    },
    async noteAccess(_actor, id, detail) {
      // El actor viaja en el token del proceso; el cuerpo solo lleva la nota.
      // La Mesa deduplica por actor, ítem y hora bajo el lock del ítem.
      await client.noteAccess(id, detail.trim().length === 0 ? {} : { detail })
    },
    async create(_writer, item) {
      const record = item as unknown as Record<string, unknown>
      const evidence = (item.revisions.at(-1)?.evidence ?? []) as readonly string[]
      const created = await client.create({
        runId: item.runId ?? `board:${item.id}`,
        idempotencyKey: item.idempotencyKey ?? `board:${item.id}`,
        businessKey: item.businessKey ?? `local:${item.id}`,
        title: item.title,
        evidence: evidence.length > 0 ? evidence : ['board:item'],
        state: item.state,
        ...item.spaceId === null ? {} : { spaceId: item.spaceId },
        payload: record,
        id: item.id,
      })
      return toItem(created)
    },
    async commit(_writer, id, input) {
      return toItem(await client.update(id, {
        rowVersion: input.expectedRowVersion,
        state: input.record.state,
        payload: input.record as unknown as Readonly<Record<string, unknown>>,
        spaceId: input.record.spaceId,
        command: input.command,
      }))
    },
    async setSeverity(_writer: BoardWriter, id: FaberLoomBoardItemId, severity: BoardSeverity, source, confidence, expectedRowVersion) {
      const current = await client.get(id)
      const payload = {
        ...current.payload,
        severity,
        severitySource: source,
        severityConfidence: confidence ?? null,
      }
      return toItem(await client.update(id, {
        rowVersion: expectedRowVersion ?? current.rowVersion,
        payload,
        command: 'setSeverity',
      }))
    },
    async approve(_writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardApproveInput) {
      const current = await client.get(id)
      const payload = {
        ...current.payload,
        approvedRevision: input.expectedArtifactVersion,
        artifactHash: input.expectedArtifactHash,
      }
      return toItem(await client.update(id, {
        rowVersion: input.expectedRowVersion,
        state: 'APROBADO',
        payload,
        command: 'approve',
      }))
    },
    async discard(_writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardDiscardInput) {
      const current = await client.get(id)
      const payload = {
        ...current.payload,
        discardReason: input.reason,
        discardNote: input.note ?? null,
      }
      return toItem(await client.update(id, {
        rowVersion: input.expectedRowVersion ?? current.rowVersion,
        state: 'DESCARTADO',
        payload,
        command: 'discard',
      }))
    },
    async saveEdits(_writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardEditsInput) {
      const current = await client.get(id)
      const changes = (input as { changes?: Readonly<Record<string, unknown>> }).changes ?? {}
      const baseVersion = Number(current.payload.version ?? 0)
      const payload = { ...current.payload, ...changes, version: baseVersion + 1 }
      return toItem(await client.update(id, {
        rowVersion: (input as { expectedRowVersion?: number }).expectedRowVersion ?? current.rowVersion,
        payload,
        command: 'saveEdits',
      }))
    },
    async assignWorkspace(_writer: BoardWriter, id: FaberLoomBoardItemId, workspaceId: string | null): Promise<BoardAssignment> {
      const current = await client.get(id)
      const updated = await client.update(id, {
        rowVersion: current.rowVersion,
        payload: { ...current.payload, spaceId: workspaceId },
        spaceId: workspaceId,
        command: 'assign_workspace',
      })
      return { item: toItem(updated), transferredDrafts: [] } as unknown as BoardAssignment
    },
    async iterate(_writer: BoardWriter, id: FaberLoomBoardItemId, input: BoardIterateInput): Promise<BoardIterationResult> {
      const current = await client.get(id)
      const iterationId = randomUUID()
      const updated = await client.update(id, {
        rowVersion: (input as { expectedRowVersion?: number }).expectedRowVersion ?? current.rowVersion,
        state: 'ITERANDO',
        payload: {
          ...current.payload,
          iterationId,
          iterationBaseVersion: Number(current.payload.version ?? 1),
        },
        command: 'iterate',
      })
      return { item: toItem(updated), iterationId, generation: 1 } as unknown as BoardIterationResult
    },
  }
}
