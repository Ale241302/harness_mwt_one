/** HTTP lifecycle, routing and optional Cordis services under real composition. */
import * as NativeToolExecutor from '@deepseek-ai/dsh-tool-executor-native'
import type { DeepSeekAccount } from '@deepseek-ai/dsh-deepseek-account'
import { installAccountTaskCancellation } from '@deepseek-ai/dsh-deepseek-account/src/account-tasks.ts'
import type { AnonymousUserId } from '@deepseek-ai/dsh-anonymous-user-id'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
<<<<<<< HEAD
import { Context } from '@deepseek-ai/cordis'
import { AttachmentId, ImageVariantId } from '@deepseek-ai/dsh-attachment'
import type { AttachmentStore, ImageAttachmentRef, RequestImageAttachment } from '@deepseek-ai/dsh-attachment'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { createLaunchEnvironmentSnapshot } from '@deepseek-ai/dsh-launch-environment'
import LlmRuntime, { ToolCallId, createUserMessage,
  CONTEXT_WINDOW_EXCEEDED_CODE,
  LlmError,
  ProviderRequestId,
  QUOTA_EXCEEDED_CODE,
  ReasoningEffortId,
  userAgent,
} from '@deepseek-ai/dsh-llm'
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout'
import { getOrCreateAnonymousUserId, type AnonymousUserId } from '@deepseek-ai/dsh-anonymous-user-id'
import { SessionId } from '@deepseek-ai/dsh-session'
import DeepSeekLlmApiExtensionRegistry from '@deepseek-ai/dsh-deepseek-llm-api-extensions'
import type { PreparedDeepSeekLlmApiExtensions } from '@deepseek-ai/dsh-deepseek-llm-api-extensions'
import * as LlmDeepSeek from '@deepseek-ai/dsh-llm-deepseek'
import { DeepSeekAdapter, resolveAdapterOptions } from '@deepseek-ai/dsh-llm-deepseek'
import { httpErrorCode } from '../src/protocols/chat-completions/adapter.ts'
import { resolveRequestImageTarget } from '../src/common/request-pricing.ts'
import { assemble } from './assemble.ts'
import { closeMockServers, mockServer, textEvents } from './mock-server.ts'
import type { Behavior } from './mock-server.ts'

const TEST_USER_ID = '00000000-0000-4000-8000-000000000001' as AnonymousUserId
let testHome: string

/**
 * The reviewed DeepSeek catalog these fixtures configure. The adapter ships no
 * default list any more: discovery decides the ids, so a test that wants a
 * populated catalog states one, exactly as a deployment would.
 */
const TEST_MODELS: LlmDeepSeek.DeepSeekCatalogModel[] = [
  {
    id: 'deepseek-flash',
    name: 'DeepSeek-V41-Flash',
    contextWindow: 1_000_000,
    inputModalities: ['text', 'image'],
    systemPromptUpdate: 'in-history',
  },
  {
    id: 'deepseek-v4-pro',
    name: 'DeepSeek-V4-Pro',
    description: 'Stronger agentic coding, knowledge, and difficult reasoning; suited to complex or quality-critical tasks at higher cost.',
    contextWindow: 1_000_000,
    inputModalities: ['text'],
  },
]

beforeEach(() => {
  testHome = mkdtempSync(join(tmpdir(), 'dsh-llm-deepseek-'))
  vi.stubEnv('DSH_HOME', testHome)
})
=======
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context, LoggerLevel, Service } from '@deepseek-ai/cordis'
import LocalAttachments from '@deepseek-ai/dsh-attachment-local'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import type { Agent } from '@deepseek-ai/dsh-agent'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { AttachmentId } from '@deepseek-ai/dsh-attachment/types'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import LlmRuntime, { createAssistantMessage, createDeveloperMessage, createSystemMessage, createToolResultMessage, createUserMessage, type ToolCallId } from '@deepseek-ai/dsh-llm'
import type { Message } from '@deepseek-ai/dsh-llm'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import LocalCredentials from '@deepseek-ai/dsh-credentials-local'
import { profileComposition } from '../../../settings/settings/tests/profile-composition.ts'
import SessionStore, { type SessionId } from '@deepseek-ai/dsh-session'
import { DeepSeekAdapter } from '../src/adapter.ts'
import { object } from '../src/replay.ts'
import { DeepSeekFileStore } from '../src/file-store.ts'
import * as Messages from '@deepseek-ai/dsh-llm-deepseek-api-key'
import * as AccountProvider from '@deepseek-ai/dsh-llm-deepseek-account'
import { adapter, assemble, chunks, MODEL, options, prepareExtensions, server, sse, textEvents, user, sourceModuleLoader } from './helpers.ts'
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738

const cleanup: (() => Promise<unknown>)[] = []
afterEach(async () => {
  vi.useRealTimers()
  while (cleanup.length) await cleanup.pop()!()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
async function endpoint(...args: Parameters<typeof server>) {
  const instance = await server(...args)
  cleanup.push(() => instance.close())
  return instance
}
async function context() {
  const home = await mkdtemp(join(tmpdir(), 'dsh-messages-test-'))
  cleanup.push(() => rm(home, { recursive: true, force: true }))
  vi.stubEnv('DSH_HOME', home)
  const ctx = new Context()
<<<<<<< HEAD
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(DeepSeekLlmApiExtensionRegistry)
  await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions', baseURL, models: TEST_MODELS, ...config })
  return ctx
=======
  cleanup.push(() => ctx.fiber.dispose())
  return { ctx, home }
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
}

async function send(agent: Agent, text: string) {
  agent.followup(user(text))
  await agent.whenIdle()
  expect(agent.session.snapshotEvents().at(-1)).toMatchObject({ type: 'turn/end', data: { reason: { kind: 'completed' } } })
}

<<<<<<< HEAD
/** Direct adapter over the plugin's real resolve step, with a static key. */
function adapterOf(
  config: Partial<LlmDeepSeek.Config> & { apiKey?: string } = {},
  attachments?: AttachmentStore,
  files?: LlmDeepSeek.DeepSeekFileStore,
): DeepSeekAdapter {
  const { apiKey, ...rest } = config
  return new DeepSeekAdapter({
    options: () => resolveAdapterOptions({ protocol: 'chat-completions', models: TEST_MODELS, ...rest }),
    resolveApiKey: () => Promise.resolve(apiKey ?? 'k'),
    resolveUserId: () => TEST_USER_ID,
    resolveAttachments: () => attachments,
    ...files === undefined ? {} : { resolveFiles: () => files },
    prepareExtensions: noExtensions,
  })
}

async function drain(stream: AsyncIterable<unknown>): Promise<void> {
  for await (const _chunk of stream) { /* drain */ }
}

const imageRef: ImageAttachmentRef = {
  attachmentId: AttachmentId(`sha256:${'a'.repeat(64)}`),
  mediaType: 'image/png',
  bytes: 3,
  width: 1,
  height: 1,
}

function requestImage(ref = imageRef): RequestImageAttachment {
  return {
    variantId: ImageVariantId(`sha256:${'b'.repeat(64)}`),
    attachment: ref,
    data: Uint8Array.of(1, 2, 3),
    mediaType: 'image/png',
    bytes: 3,
    width: 1,
    height: 1,
    depth: 'uchar',
    space: 'srgb',
    hasAlpha: true,
=======
declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'saved-notice': { kind: 'saved-notice' }
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
  }
}

describe('direct Messages HTTP', () => {
  it('continues through Messages with assistant blocks in saved user history', async () => {
    const http = await endpoint()
    const notice = createUserMessage({ source: { kind: 'saved-notice' }, content: [
      { type: 'text', text: 'Background subagent finished.' },
      { type: 'reasoning', text: 'child reasoning' },
      { type: 'tool-call', id: brandString<ToolCallId>('child-call'), name: 'read', arguments: '{}' },
      { type: 'text', text: 'Its closing message: answer.' },
    ] })
    const empty = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'reasoning', text: 'no closing text' }] })
    const history = [notice, empty]
    const saved = JSON.stringify(history)
    const llm = adapter({ baseURL: http.url })
    const first = await assemble(llm.stream(options({ messages: history })))
    const second = await assemble(llm.stream(options({ messages: [...history, first.message, user('continue')] })))

    expect(first.assembler.finish.kind).toBe('stop')
    expect(second.assembler.finish.kind).toBe('stop')
    expect(http.requests).toHaveLength(2)
    const wireNotice = { role: 'user', content: [
      { type: 'text', text: 'Background subagent finished.' },
      { type: 'text', text: 'Its closing message: answer.' },
    ] }
    expect(http.requests[0]?.body.messages).toEqual([wireNotice])
    expect(http.requests[1]?.body.messages).toEqual([
      wireNotice,
      { role: 'assistant', content: [{ type: 'text', text: 'Hello 世界' }] },
      { role: 'user', content: [{ type: 'text', text: 'continue' }] },
    ])
    expect(JSON.stringify(history)).toBe(saved)
  })

  it('continues without a diagnostic callback when replay metadata is unusable', async () => {
    const http = await endpoint()
    const message = createAssistantMessage({ content: [{ type: 'text', text: 'Remember 731.' }], source: {
      provider: 'deepseek-official', model: MODEL, replayState: { response: {}, blocks: [] },
    } })
    const response = await assemble(adapter({ baseURL: http.url }).stream(options({ messages: [user(), message, user()] })))
    expect(response.assembler.finish.kind).toBe('stop')
    expect(http.requests[0]?.body.messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'hello' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'Remember 731.' }] },
      { role: 'user', content: [{ type: 'text', text: 'hello' }] },
    ])
  })

  it('sends the tool-changes beta header only when update blocks are present', async () => {
    const http = await endpoint()
    const llm = adapter({ baseURL: http.url })
    const tools = [{ name: 'search', description: 'Search', parameters: {}, deferLoading: true as const }]
    const changes = createDeveloperMessage({ source: { kind: 'tool-registry' }, content: [{ type: 'tool-addition', toolName: 'search' }] })
    await assemble(llm.stream(options({ messages: [user(), changes], tools })))
    expect(http.requests[0]).toMatchObject({
      headers: { 'anthropic-beta': 'mid-conversation-tool-changes-2026-07-01' },
      body: { tools: [{ name: 'search', defer_loading: true }], messages: [
        { role: 'user' }, { role: 'system', content: [{ type: 'tool_addition', tool: { type: 'tool_reference', name: 'search' } }] },
      ] },
    })
    await assemble(llm.stream(options({ tools })))
    expect(http.requests[1]?.headers).not.toHaveProperty('anthropic-beta')
  })

  it('surfaces provider rejection of an all-deferred request without adding tools', async () => {
    const message = 'At least one tool must not be deferred'
    const http = await endpoint((response) => {
      response.statusCode = 400
      response.end(JSON.stringify({ error: { type: 'invalid_request_error', message } }))
    })
    const tools = [{ name: 'search', description: 'Search', parameters: {}, deferLoading: true as const }]
    await expect(chunks(adapter({ baseURL: http.url }).stream(options({ tools }))))
      .rejects.toMatchObject({ code: 'INVALID_REQUEST', message, failure: { status: 400 } })
    expect(http.requests).toHaveLength(1)
    expect(http.requests[0]?.body.tools).toEqual([
      { name: 'search', description: 'Search', input_schema: {}, defer_loading: true },
    ])
  })

  it('uses the Messages endpoint, authentication, attribution and final usage', async () => {
    const http = await endpoint()
    const llm = adapter({ baseURL: http.url })
    const response = await assemble(llm.stream(options({ model: 'deepseek-flash', sessionId: brandString<SessionId>('session-test'), purpose: 'compaction' })), 'deepseek-flash')
    expect(response.message.content).toEqual([{ type: 'text', text: 'Hello 世界' }])
    expect(response.message.source).toMatchObject({
      model: 'deepseek-flash', replayState: { response: { model: 'deepseek-flash' } },
    })
    expect(http.requests[0]).toMatchObject({ path: '/anthropic/v1/messages', headers: {
      'x-api-key': 'test-key', 'anthropic-version': '2023-06-01',
      'user-agent': expect.stringContaining('deepseek-harness/') as string, 'x-deepseek-harness-user-id': 'test-user',
      'x-deepseek-harness-session-id': 'session-test', 'x-deepseek-harness-compact': '1',
    }, body: { thinking: { type: 'enabled' }, output_config: { effort: 'high' } } })
    expect(llm.providerInfo('deepseek-official')).toEqual({ id: 'deepseek-official', name: 'DeepSeek' })
    expect(await llm.listModels('deepseek-official')).toEqual([])
    expect(await llm.resolveModel('deepseek-official', 'deepseek-flash')).toMatchObject({
      name: 'DeepSeek-V4.1-Flash', inputModalities: ['text', 'image'], systemPromptUpdate: 'in-history',
    })
    expect(await llm.resolveModel('deepseek-official', MODEL)).toMatchObject({ id: MODEL })
    expect(llm.imageRequestPricing('deepseek-official', MODEL)).toBeDefined()
  })

  it.each([
    ['https://provider.example', 'https://provider.example/v1/messages'],
    ['https://provider.example/v1/', 'https://provider.example/v1/messages'],
    ['https://provider.example/v1beta', 'https://provider.example/v1beta/v1/messages'],
    ['https://provider.example/v2', 'https://provider.example/v2/v1/messages'],
    ['https://provider.example/anthropic', 'https://provider.example/anthropic/v1/messages'],
    ['https://v1.provider.example', 'https://v1.provider.example/v1/messages'],
  ])('resolves the Messages endpoint from %s', async (baseURL, expected) => {
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(sse(textEvents), {
      headers: { 'content-type': 'text/event-stream' },
    }))
    vi.stubGlobal('fetch', fetchImpl)

    await chunks(adapter({ baseURL }).stream(options()))

    expect(fetchImpl.mock.calls[0]?.[0]).toBe(expected)
  })

  it.each([true, false])('maps non-2xx responses (JSON=%s)', async (json) => {
    const http = await endpoint((response) => { response.statusCode = 429; response.setHeader('retry-after', '3'); response.end(json ? JSON.stringify({ error: { type: 'rate_limit_error', message: 'slow down' } }) : '<html>busy</html>') })
    await expect(chunks(adapter({ baseURL: http.url }).stream(options()))).rejects.toMatchObject({ code: 'RATE_LIMIT', failure: { status: 429, providerRetryAfterMs: 3000 } })
  })

  it('refuses redirects before credentials reach another origin or request extensions are accepted', async () => {
    const destination = await endpoint()
    const source = await endpoint((response) => {
      response.writeHead(307, { location: `${destination.url}/v1/messages` })
      response.end()
    })
    const accept = vi.fn(async () => {})
    const prepare = vi.fn(async () => ({ fields: {}, accept }))
    const files = new DeepSeekFileStore()
    const llm = new DeepSeekAdapter({
      options: () => Messages.resolveAdapterOptions({ baseURL: source.url }),
      resolveAuth: () => Promise.resolve({ headers: { 'x-api-key': 'test-key' } }), resolveUserId: () => 'test-user' as AnonymousUserId,
      resolveAttachments: () => undefined, resolveImageAccess: () => undefined, resolveFiles: () => files,
      prepareExtensions: prepare,
    })
    const error = await chunks(llm.stream(options())).catch((cause: unknown) => cause)
    expect(source.requests).toHaveLength(1)
    expect(source.requests[0]?.headers['x-api-key']).toBe('test-key')
    expect(destination.requests).toEqual([])
    expect(error).toMatchObject({ code: 'TRANSPORT' })
    expect(prepare).toHaveBeenCalledOnce()
    expect(accept).not.toHaveBeenCalled()
  })

  it('freezes endpoint and defaults for a prepared call while the next call sees new settings', async () => {
    const first = await endpoint(), second = await endpoint()
    let config = Messages.resolveAdapterOptions({ baseURL: first.url, maxTokens: 10, models: [{ id: MODEL, systemPromptUpdate: 'in-history' }] })
    const files = new DeepSeekFileStore()
    const llm = new DeepSeekAdapter({ options: () => config, resolveAuth: snapshot => Promise.resolve({ headers: { 'x-api-key': snapshot.maxTokens === 10 ? 'first' : 'second' } }), resolveUserId: () => 'user' as AnonymousUserId, resolveAttachments: () => undefined, resolveImageAccess: () => undefined, resolveFiles: () => files, prepareExtensions })
    const prepared = await llm.prepareCall('deepseek-official', MODEL)
    config = Messages.resolveAdapterOptions({ baseURL: second.url, maxTokens: 20 })
    expect(prepared.model.systemPromptUpdate).toBe('in-history')
    expect((await llm.resolveModel('deepseek-official', MODEL)).systemPromptUpdate).toBeUndefined()
    await chunks(prepared.stream(options()))
    await chunks(llm.stream(options()))
    expect(first.requests[0]).toMatchObject({ headers: { 'x-api-key': 'first' }, body: { max_tokens: 10 } })
    expect(second.requests[0]).toMatchObject({ headers: { 'x-api-key': 'second' }, body: { max_tokens: 20 } })
  })

  it('aborts an open provider response when its consumer stops', async () => {
    let closed!: () => void
    const stopped = new Promise<void>((resolve) => { closed = resolve })
    const http = await endpoint((response) => {
      response.once('close', closed)
      response.write(sse(textEvents.slice(0, 3)))
    })
    const stream = adapter({ baseURL: http.url }).stream(options())[Symbol.asyncIterator]()
    expect((await stream.next()).value).toMatchObject({ type: 'block-start' })
    await stream.return!()
    await stopped
  })

  it('times out an idle HTTP response and closes the connection', async () => {
    const stopped = Promise.withResolvers<undefined>()
    const http = await endpoint((response) => {
      response.once('close', () => { stopped.resolve(undefined) })
      response.write(sse(textEvents.slice(0, 2)))
    })
    // Advance the idle clock after the response is readable, independently of connection setup time.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const stream = adapter({ baseURL: http.url, streamIdleTimeoutMs: 30 }).stream(options())[Symbol.asyncIterator]()
    try {
<<<<<<< HEAD
      await drain(adapter.stream({
        provider: 'deepseek-official',
        model: 'deepseek-v4-flash-vision-exp',
        messages: [createUserMessage({
          content: [{ type: 'image', attachment: imageRef }],
          source: { kind: 'plugin', plugin: 'test' },
        })],
      }))
    } catch (error: unknown) {
      failure = error
    }
    expect(failure).toMatchObject({
      code: 'INVALID_REQUEST',
      message: expect.stringContaining(
        `normalized image "${imageRef.attachmentId}" at message 1, image 1`,
      ) as string,
      cause: { message: raw },
    })
    expect((failure as Error).message).toContain('image/png, 8-bit sRGBA, 1x1')
    expect((failure as Error).message).toContain('unsupported image payload for file-api-1')
    expect((failure as Error).message).not.toBe(raw)
  })

  it('identifies the sole image when a normalized rejection omits its file id', async () => {
    const raw = JSON.stringify({ error: { message: 'unsupported image payload' } })
    const server = await mockServer([{ kind: 'http-error', status: 400, body: raw }])
    const attachments = attachmentStoreOf(ref => Promise.resolve(requestImage(ref))).store
    const adapter = adapterOf({
      baseURL: server.url,
      models: [{ id: 'deepseek-v4-flash-vision-exp', inputModalities: ['text', 'image'] }],
    }, attachments)

    await expect(drain(adapter.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash-vision-exp',
      messages: [createUserMessage({
        content: [{ type: 'image', attachment: imageRef }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    }))).rejects.toMatchObject({
      message: expect.stringContaining(`normalized image "${imageRef.attachmentId}"`) as string,
    })
  })

  it('lists every candidate when a normalized multi-image rejection names no file id', async () => {
    const secondRef: ImageAttachmentRef = {
      ...imageRef,
      attachmentId: AttachmentId(`sha256:${'c'.repeat(64)}`),
    }
    const raw = JSON.stringify({ error: { message: 'unsupported image payload' } })
    const server = await mockServer([{ kind: 'http-error', status: 400, body: raw }])
    const attachments = attachmentStoreOf((ref) => {
      const first = ref.attachmentId === imageRef.attachmentId
      return Promise.resolve({
        ...requestImage(ref),
        variantId: ImageVariantId(`sha256:${(first ? 'b' : 'd').repeat(64)}`),
        attachment: first ? { ...ref, name: 'diagram.png' } : ref,
        hasAlpha: false,
      })
    }).store
    const adapter = adapterOf({
      baseURL: server.url,
      models: [{ id: 'deepseek-v4-flash-vision-exp', inputModalities: ['text', 'image'] }],
    }, attachments)

    await expect(drain(adapter.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash-vision-exp',
      messages: [createUserMessage({
        content: [
          { type: 'image', attachment: imageRef },
          { type: 'image', attachment: secondRef },
        ],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    }))).rejects.toMatchObject({
      code: 'INVALID_REQUEST',
      message: expect.stringContaining('Candidate images: "diagram.png"') as string,
      cause: { message: raw },
    })
  })

  it.each([
    'file-api-1 expired',
    'file_id file-api-10 invalid; file_id file-api-1 expired',
    'file_id file-api-1 expired',
    'file_not_found',
    'file_id file-api-1 deleted',
    'invalid file_id file-api-1',
  ])('reuploads once when chat rejects a Files API reference as %s', async (providerMessage) => {
    const server = await mockServer([
      {
        kind: 'http-error',
        status: 400,
        body: JSON.stringify({ error: { message: providerMessage } }),
      },
      { kind: 'sse', events: textEvents },
    ])
    const attachmentMocks = attachmentStoreOf(ref => Promise.resolve(requestImage(ref)))
    const adapter = adapterOf({
      baseURL: server.url,
      models: [{ id: 'deepseek-v4-flash-vision-exp', inputModalities: ['text', 'image'] }],
    }, attachmentMocks.store)
    const options = {
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash-vision-exp',
      messages: [createUserMessage({
        content: [{ type: 'image' as const, attachment: imageRef }],
        source: { kind: 'plugin' as const, plugin: 'test' },
      })],
    }

    await drain(adapter.stream(options))

    expect(server.fileRequests.filter(request => request.method === 'POST')).toHaveLength(2)
    expect(server.requests).toMatchObject([
      { messages: [{ content: [expect.objectContaining({ type: 'text' }), { file_id: 'file-api-1' }] }] },
      { messages: [{ content: [expect.objectContaining({ type: 'text' }), { file_id: 'file-api-2' }] }] },
    ])
    expect(attachmentMocks.readImageRequest).toHaveBeenCalledTimes(1)
  })

  it('uses inline fallback when stale-id recovery cannot resolve a replacement file', async () => {
    const server = await mockServer([
      {
        kind: 'http-error',
        status: 400,
        body: JSON.stringify({ error: { message: 'file_id file-api-stale expired' } }),
      },
      { kind: 'sse', events: textEvents },
    ])
    const attachments = attachmentStoreOf(ref => Promise.resolve(requestImage(ref))).store
    const files = fileStoreOf(() => Promise.reject(new Error('unused')))
    files.ensureUploaded
      .mockResolvedValueOnce(fileReference('file-api-stale'))
      .mockRejectedValueOnce(new LlmError('Files unavailable', 'SERVER'))
    const adapter = adapterOf({
      baseURL: server.url,
      models: [{ id: 'deepseek-v4-flash-vision-exp', inputModalities: ['text', 'image'] }],
    }, attachments, files.store)

    await drain(adapter.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash-vision-exp',
      messages: [createUserMessage({
        content: [{ type: 'image', attachment: imageRef }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    }))

    expect(files.invalidate).toHaveBeenCalledTimes(1)
    expect(server.requests).toHaveLength(2)
    expect(JSON.stringify(server.requests[0])).toContain('file-api-stale')
    expect(JSON.stringify(server.requests[1])).toContain('image_url')
  })

  it('invalidates only the identified mapping when a multi-image request names one stale file id', async () => {
    const secondRef: ImageAttachmentRef = {
      ...imageRef,
      attachmentId: AttachmentId(`sha256:${'c'.repeat(64)}`),
    }
    const server = await mockServer([
      {
        kind: 'http-error',
        status: 400,
        body: JSON.stringify({ error: { message: 'file_id file-api-2 expired' } }),
      },
      { kind: 'sse', events: textEvents },
    ])
    const attachments = attachmentStoreOf(ref => Promise.resolve({
      ...requestImage(ref),
      variantId: ImageVariantId(`sha256:${(ref.attachmentId === imageRef.attachmentId ? 'b' : 'd').repeat(64)}`),
    })).store
    const adapter = adapterOf({
      baseURL: server.url,
      models: [{ id: 'deepseek-v4-flash-vision-exp', inputModalities: ['text', 'image'] }],
    }, attachments)

    await drain(adapter.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash-vision-exp',
      messages: [createUserMessage({
        content: [
          { type: 'image', attachment: imageRef },
          { type: 'image', attachment: secondRef },
        ],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    }))

    expect(server.fileRequests.filter(request => request.method === 'POST')).toHaveLength(3)
    const retries = server.requests as Array<{ messages: Array<{ content: Array<{ type: string; file_id?: string }> }> }>
    expect(retries[0]?.messages[0]?.content.filter(block => block.type === 'file'))
      .toEqual([{ type: 'file', file_id: 'file-api-1' }, { type: 'file', file_id: 'file-api-2' }])
    expect(retries[1]?.messages[0]?.content.filter(block => block.type === 'file'))
      .toEqual([{ type: 'file', file_id: 'file-api-1' }, { type: 'file', file_id: 'file-api-3' }])
  })

  it('invalidates every listed missing file id and preserves unlisted mappings', async () => {
    const secondRef: ImageAttachmentRef = {
      ...imageRef,
      attachmentId: AttachmentId(`sha256:${'c'.repeat(64)}`),
    }
    const thirdRef: ImageAttachmentRef = {
      ...imageRef,
      attachmentId: AttachmentId(`sha256:${'e'.repeat(64)}`),
    }
    const server = await mockServer([
      {
        kind: 'http-error',
        status: 400,
        body: JSON.stringify({
          error: {
            message: 'path.to.object[index]: the following file_ids do not exist or are not created under your account: '
              + 'file-api-1, file-api-3, file-api-unknown',
          },
        }),
      },
      { kind: 'sse', events: textEvents },
    ])
    const attachments = attachmentStoreOf((ref) => {
      let digest = 'f'
      if (ref.attachmentId === imageRef.attachmentId) digest = 'b'
      else if (ref.attachmentId === secondRef.attachmentId) digest = 'd'
      return Promise.resolve({
        ...requestImage(ref),
        variantId: ImageVariantId(`sha256:${digest.repeat(64)}`),
      })
    }).store
    const adapter = adapterOf({
      baseURL: server.url,
      models: [{ id: 'deepseek-v4-flash-vision-exp', inputModalities: ['text', 'image'] }],
    }, attachments)

    await drain(adapter.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash-vision-exp',
      messages: [createUserMessage({
        content: [
          { type: 'image', attachment: imageRef },
          { type: 'image', attachment: secondRef },
          { type: 'image', attachment: thirdRef },
        ],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    }))

    expect(server.fileRequests.filter(request => request.method === 'POST')).toHaveLength(5)
    const retries = server.requests as Array<{ messages: Array<{ content: Array<{ type: string; file_id?: string }> }> }>
    expect(retries[0]?.messages[0]?.content.filter(block => block.type === 'file'))
      .toEqual([
        { type: 'file', file_id: 'file-api-1' },
        { type: 'file', file_id: 'file-api-2' },
        { type: 'file', file_id: 'file-api-3' },
      ])
    expect(retries[1]?.messages[0]?.content.filter(block => block.type === 'file'))
      .toEqual([
        { type: 'file', file_id: 'file-api-4' },
        { type: 'file', file_id: 'file-api-2' },
        { type: 'file', file_id: 'file-api-5' },
      ])
  })

  it('invalidates every used mapping when a stale-file response does not identify one file id', async () => {
    const secondRef: ImageAttachmentRef = {
      ...imageRef,
      attachmentId: AttachmentId(`sha256:${'c'.repeat(64)}`),
    }
    const server = await mockServer([
      {
        kind: 'http-error',
        status: 400,
        body: JSON.stringify({ error: { message: 'file reference expired' } }),
      },
      { kind: 'sse', events: textEvents },
    ])
    const attachments = attachmentStoreOf(ref => Promise.resolve({
      ...requestImage(ref),
      variantId: ImageVariantId(`sha256:${(ref.attachmentId === imageRef.attachmentId ? 'b' : 'd').repeat(64)}`),
    })).store
    const adapter = adapterOf({
      baseURL: server.url,
      models: [{ id: 'deepseek-v4-flash-vision-exp', inputModalities: ['text', 'image'] }],
    }, attachments)

    await drain(adapter.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash-vision-exp',
      messages: [createUserMessage({
        content: [
          { type: 'image', attachment: imageRef },
          { type: 'image', attachment: secondRef },
        ],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    }))

    expect(server.fileRequests.filter(request => request.method === 'POST')).toHaveLength(4)
    const retries = server.requests as Array<{ messages: Array<{ content: Array<{ type: string; file_id?: string }> }> }>
    expect(retries[1]?.messages[0]?.content.filter(block => block.type === 'file'))
      .toEqual([{ type: 'file', file_id: 'file-api-3' }, { type: 'file', file_id: 'file-api-4' }])
  })

  it('returns the second stale-file rejection without a third chat attempt', async () => {
    const stale = JSON.stringify({ error: { message: 'file_id file-api-1 expired' } })
    const server = await mockServer([
      { kind: 'http-error', status: 400, body: stale },
      { kind: 'http-error', status: 400, body: stale },
    ])
    const attachments = attachmentStoreOf(ref => Promise.resolve(requestImage(ref))).store
    const adapter = adapterOf({
      baseURL: server.url,
      models: [{ id: 'deepseek-v4-flash-vision-exp', inputModalities: ['text', 'image'] }],
    }, attachments)

    await expect(drain(adapter.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash-vision-exp',
      messages: [createUserMessage({
        content: [{ type: 'image', attachment: imageRef }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    }))).rejects.toMatchObject({ code: 'INVALID_REQUEST', message: 'file_id file-api-1 expired' })
    expect(server.requests).toHaveLength(2)
    expect(server.fileRequests.filter(request => request.method === 'POST')).toHaveLength(2)
  })

  it.each(['deepseek-v4-flash', 'unlisted-pass-through'])(
    'rejects image input for text-only model %s before credentials, attachments, or fetch',
    async (model) => {
      const server = await mockServer([])
      const resolveApiKey = vi.fn(() => Promise.resolve('k'))
      const resolveAttachments = vi.fn(() => ({}) as AttachmentStore)
      const adapter = new DeepSeekAdapter({
        options: () => resolveAdapterOptions({ protocol: 'chat-completions', baseURL: server.url }),
        resolveApiKey,
        resolveUserId: () => TEST_USER_ID,
        resolveAttachments,
        prepareExtensions: noExtensions,
      })

      await expect(drain(adapter.stream({
        provider: 'deepseek-official',
        model,
        messages: [createUserMessage({
          content: [{ type: 'image', attachment: imageRef }],
          source: { kind: 'plugin', plugin: 'test' },
        })],
      }))).rejects.toMatchObject({ code: 'UNSUPPORTED_CONTENT' })
      expect(resolveApiKey).not.toHaveBeenCalled()
      expect(resolveAttachments).not.toHaveBeenCalled()
      expect(server.requests).toHaveLength(0)
    },
  )

  it('rejects vision input without an attachment provider before credentials or fetch', async () => {
    const server = await mockServer([])
    const resolveApiKey = vi.fn(() => Promise.resolve('k'))
    const adapter = new DeepSeekAdapter({
      options: () => resolveAdapterOptions({
        protocol: 'chat-completions',
        baseURL: server.url,
        models: [{ id: 'deepseek-v4-flash-vision-exp', inputModalities: ['text', 'image'] }],
      }),
      resolveApiKey,
      resolveUserId: () => TEST_USER_ID,
      prepareExtensions: noExtensions,
    })

    await expect(drain(adapter.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash-vision-exp',
      messages: [createUserMessage({
        content: [{ type: 'image', attachment: imageRef }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    }))).rejects.toMatchObject({ code: 'UNSUPPORTED_CONTENT' })
    expect(resolveApiKey).not.toHaveBeenCalled()
    expect(server.requests).toHaveLength(0)
  })

  it('streams raw chunks through ctx.llm.stream', async () => {
    const server = await mockServer([{ kind: 'sse', events: textEvents, delayMs: 2 }])
    const ctx = await harness(server.url)

    const kinds: string[] = []
    for await (const chunk of ctx.llm.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash',
      messages: [createUserMessage({
        content: [{ type: 'text', text: 'hi' }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    })) {
      kinds.push(chunk.type)
    }
    expect(kinds).toEqual(['block-start', 'text-delta', 'block-end', 'usage', 'finish'])
  })

  it('forwards the harness user and session ids for host-side trajectory routing', async () => {
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    const ctx = await harness(server.url)

    await assemble(ctx, {
      model: 'deepseek-v4-flash',
      messages: [createUserMessage({
        content: [{ type: 'text', text: 'hi' }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
      sessionId: SessionId('child-session'),
    })

    expect(server.headers[0]?.['x-deepseek-harness-session-id']).toBe('child-session')
    expect(server.headers[0]?.['x-deepseek-harness-user-id']).toBe(getOrCreateAnonymousUserId())
  })

  it('marks the auxiliary compaction call on the wire', async () => {
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    const ctx = await harness(server.url)

    await assemble(ctx, {
      model: 'deepseek-v4-flash',
      messages: [createUserMessage({
        content: [{ type: 'text', text: 'hi' }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
      purpose: 'compaction',
    })

    expect(server.headers[0]?.['x-deepseek-harness-compact']).toBe('1')
  })

  it('switches dynamically from the configured low default through off to max', async () => {
    const server = await mockServer([
      { kind: 'sse', events: textEvents },
      { kind: 'sse', events: textEvents },
      { kind: 'sse', events: textEvents },
    ])
    const ctx = await harness(server.url, { thinking: 'enabled', reasoningEffort: 'low' })

    await assemble(ctx,{
      model: 'deepseek-v4-flash',
      messages: [createUserMessage({
        content: [{ type: 'text', text: 'hi' }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    })
    await assemble(ctx,{
      model: 'deepseek-v4-flash',
      reasoningEffort: ReasoningEffortId('off'),
      messages: [createUserMessage({
        content: [{ type: 'text', text: 'hi again' }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    })
    await assemble(ctx,{
      model: 'deepseek-v4-flash',
      reasoningEffort: ReasoningEffortId('max'),
      messages: [createUserMessage({
        content: [{ type: 'text', text: 'one more time' }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    })
    expect(server.requests[0]).toMatchObject({
      thinking: { type: 'enabled' },
      reasoning_effort: 'low',
    })
    expect(server.requests[1]).toMatchObject({
      thinking: { type: 'disabled' },
    })
    expect(server.requests[1]).not.toHaveProperty('reasoning_effort')
    expect(server.requests[2]).toMatchObject({
      thinking: { type: 'enabled' },
      reasoning_effort: 'max',
    })
  })

  it('uses the configured maxTokens default and preserves an explicit request cap', async () => {
    const server = await mockServer([
      { kind: 'sse', events: textEvents },
      { kind: 'sse', events: textEvents },
    ])
    const ctx = await harness(server.url, { maxTokens: 32_000 })

    await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    await assemble(ctx, { model: 'deepseek-v4-flash', messages: [], maxTokens: 8_192 })

    expect(server.requests[0]).toMatchObject({ max_tokens: 32_000 })
    expect(server.requests[1]).toMatchObject({ max_tokens: 8_192 })
  })

  it('publishes only off and omits the wire effort when thinking is disabled', async () => {
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    const ctx = await harness(server.url, { thinking: 'disabled' })

    await assemble(ctx,{
      model: 'deepseek-v4-flash',
      messages: [createUserMessage({
        content: [{ type: 'text', text: 'hi' }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    })
    expect(server.requests[0]).toMatchObject({
      thinking: { type: 'disabled' },
    })
    expect(server.requests[0]).not.toHaveProperty('reasoning_effort')
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'deepseek-v4-flash'))
      .resolves.toMatchObject({
        reasoning: {
          efforts: [{
            id: ReasoningEffortId('off'),
            name: 'Off',
            description: 'Use for simple tasks that do not need reasoning.',
          }],
          defaultEffort: ReasoningEffortId('off'),
        },
      })
  })

  it('reports a per-request effort failure before I/O when thinking is disabled', async () => {
    const server = await mockServer([])
    const ctx = await harness(server.url, { thinking: 'disabled' })

    const result = await assemble(ctx, {
      model: 'deepseek-v4-flash',
      reasoningEffort: ReasoningEffortId('high'),
      messages: [createUserMessage({
        content: [{ type: 'text', text: 'hi' }],
        source: { kind: 'plugin', plugin: 'test' },
      })],
    })
    expect(result.finish).toMatchObject({
      kind: 'error',
      failure: { code: 'UNSUPPORTED_REASONING_EFFORT' },
    })
    expect(server.requests).toHaveLength(0)
  })

  it.each(['high', 'max'])(
    'rejects direct adapter effort %s before I/O when thinking is disabled',
    async (effort) => {
      const server = await mockServer([])
      const adapter = adapterOf({ apiKey: 'test-key', baseURL: server.url, thinking: 'disabled' })

      const stream = adapter.stream({
        provider: 'deepseek-official',
        model: 'deepseek-v4-flash',
        reasoningEffort: ReasoningEffortId(effort),
        messages: [createUserMessage({
          content: [{ type: 'text', text: 'hi' }],
          source: { kind: 'plugin', plugin: 'test' },
        })],
      })
      await expect(async () => {
        for await (const _chunk of stream) { /* drain */ }
      }).rejects.toMatchObject({ code: 'UNSUPPORTED_REASONING_EFFORT' })
      expect(server.requests).toHaveLength(0)
    },
  )

  it.each([
    [401, 'AUTH'],
    [403, 'AUTH'],
    [429, 'RATE_LIMIT'],
    [400, 'INVALID_REQUEST'],
    [500, 'SERVER'],
    [503, 'SERVER'],
  ])('maps HTTP %d to failure code %s with the body message', async (status, code) => {
    const behavior: Behavior = {
      kind: 'http-error',
      status,
      body: JSON.stringify({ error: { message: `failed with ${status}`, type: 't', code: 'c' } }),
    }
    const server = await mockServer([behavior])
    const ctx = await harness(server.url)
    const result = await assemble(ctx,{ model: 'deepseek-v4-flash', messages: [] })
    // An account-level failure names the route it belongs to; the other
    // statuses keep the provider's own text.
    const message = code === 'AUTH'
      ? `failed with ${status} (provider "deepseek-official")`
      : `failed with ${status}`
    expect(result.finish).toEqual({
      kind: 'error',
      failure: { message, code, status },
    })
  })

  it.each([
    [402, { message: 'payment required' }],
    [403, { message: 'insufficient balance' }],
    [429, { code: 'insufficient_quota', message: 'account credits exhausted' }],
  ])('classifies an exhausted-account HTTP %d body as QUOTA, not AUTH or RATE_LIMIT', async (status, error) => {
    const server = await mockServer([{
      kind: 'http-error',
      status,
      body: JSON.stringify({ error }),
    }])
    const ctx = await harness(server.url)
    const result = await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    expect(result.finish).toMatchObject({
      kind: 'error',
      failure: { code: QUOTA_EXCEEDED_CODE, status },
    })
    if (result.finish.kind !== 'error') throw new Error('expected an error finish')
    expect(result.finish.failure.message).toMatch(/\(provider "deepseek-official"\)$/)
  })

  it('resolves a per-call credential reference instead of the route reference', async () => {
    vi.stubEnv('DEEPSEEK_CALL_KEY', 'call-key')
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    const ctx = await harness(server.url)
    await assemble(ctx, {
      model: 'deepseek-v4-flash',
      messages: [],
      credentialRef: credentialRef('DEEPSEEK_CALL_KEY'),
    })
    expect(server.headers[0]?.authorization).toBe('Bearer call-key')
  })

  it('keeps the route credential when the call names no reference', async () => {
    vi.stubEnv('DEEPSEEK_CALL_KEY', 'call-key')
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    const ctx = await harness(server.url)
    await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    expect(server.headers[0]?.authorization).toBe('Bearer test-key')
  })

  it('fails a per-call reference that resolves to nothing, naming it and sending no request', async () => {
    vi.stubEnv('DEEPSEEK_CALL_KEY', '')
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    const ctx = await harness(server.url)
    const result = await assemble(ctx, {
      model: 'deepseek-v4-flash',
      messages: [],
      credentialRef: credentialRef('DEEPSEEK_CALL_KEY'),
    })
    expect(result.finish).toMatchObject({ kind: 'error', failure: { code: 'MISSING_CREDENTIAL' } })
    if (result.finish.kind !== 'error') throw new Error('expected an error finish')
    expect(result.finish.failure.message).toContain('DEEPSEEK_CALL_KEY')
    // The route's own key is still resolvable; the call must not fall back to it.
    expect(result.finish.failure.message).not.toContain('test-key')
    expect(server.requests).toHaveLength(0)
  })

  it('uses the HTTP status as the cause when an error response has no body', async () => {
    const server = await mockServer([{ kind: 'http-error', status: 500, body: '' }])
    const adapter = adapterOf({ baseURL: server.url })

    await expect(drain(adapter.stream({
      provider: 'deepseek-official',
      model: 'deepseek-v4-flash',
      messages: [],
    }))).rejects.toMatchObject({
      code: 'SERVER',
      cause: { message: 'DeepSeek HTTP 500' },
    })
  })

  it('classifies an HTTP context-window failure with the canonical code', async () => {
    const server = await mockServer([{
      kind: 'http-error',
      status: 400,
      body: JSON.stringify({
        error: {
          message: 'This model maximum context length is 128000 tokens; your input exceeds that limit.',
          type: 'invalid_request_error',
          code: 'context_length_exceeded',
        },
      }),
    }])
    const ctx = await harness(server.url)
    const result = await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    expect(result.finish).toMatchObject({
      kind: 'error',
      failure: { code: CONTEXT_WINDOW_EXCEEDED_CODE },
    })
  })

  it('retains status, Retry-After seconds, and provider request id as structured facts', async () => {
    const server = await mockServer([{
      kind: 'http-error',
      status: 429,
      body: JSON.stringify({ error: { message: 'slow down' } }),
      headers: { 'retry-after': '2', 'x-request-id': 'req-429' },
    }])
    const ctx = await harness(server.url)
    const result = await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    expect(result.finish).toEqual({
      kind: 'error',
      failure: {
        message: 'slow down',
        code: 'RATE_LIMIT',
        status: 429,
        providerRetryAfterMs: 2_000,
        requestId: ProviderRequestId('req-429'),
      },
    })
  })

  it('parses a future Retry-After HTTP date and the DeepSeek request-id fallback', async () => {
    const now = 1_800_000_000_000
    const dateNow = vi.spyOn(Date, 'now').mockReturnValue(now)
    try {
      const server = await mockServer([{
        kind: 'http-error',
        status: 503,
        body: JSON.stringify({ error: { message: 'come back later' } }),
        headers: {
          'retry-after': new Date(now + 3_000).toUTCString(),
          'x-deepseek-request-id': 'deepseek-503',
        },
      }])
      const ctx = await harness(server.url)
      const result = await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
      expect(result.finish).toEqual({
        kind: 'error',
        failure: {
          message: 'come back later',
          code: 'SERVER',
          status: 503,
          providerRetryAfterMs: 3_000,
          requestId: ProviderRequestId('deepseek-503'),
        },
      })
    } finally {
      dateNow.mockRestore()
    }
  })

  it('omits zero, non-finite, invalid, and past Retry-After values', async () => {
    const values = [
      '0',
      '9'.repeat(400),
      'not-a-date',
      new Date(0).toUTCString(),
    ]
    for (const value of values) {
      const server = await mockServer([{
        kind: 'http-error',
        status: 429,
        body: JSON.stringify({ error: { message: 'retry later' } }),
        headers: { 'retry-after': value },
      }])
      const ctx = await harness(server.url)
      const result = await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
      expect(result.finish).toEqual({
        kind: 'error',
        failure: { message: 'retry later', code: 'RATE_LIMIT', status: 429 },
      })
    }
  })

  it('classifies only context-capacity HTTP 400 details as context overflow', () => {
    expect(httpErrorCode(400, { message: 'request too large for model context' }))
      .toBe(CONTEXT_WINDOW_EXCEEDED_CODE)
    expect(httpErrorCode(400, { message: 'invalid input: temperature exceeds maximum allowed value' }))
      .toBe('INVALID_REQUEST')
    expect(httpErrorCode(413, { code: 'context_length_exceeded' })).toBe('INVALID_REQUEST')
  })

  it('distinguishes terminal quota exhaustion from transient HTTP 429 throttling', () => {
    expect(httpErrorCode(429, { code: 'insufficient_quota', message: 'account credits exhausted' }))
      .toBe(QUOTA_EXCEEDED_CODE)
    expect(httpErrorCode(429, { message: 'request rate limit exceeded' })).toBe('RATE_LIMIT')
  })

  it('classifies a billing body on 402 or 403 as quota, not an auth or generic failure', () => {
    expect(httpErrorCode(402, { message: 'payment required' })).toBe(QUOTA_EXCEEDED_CODE)
    expect(httpErrorCode(403, { message: 'insufficient balance' })).toBe(QUOTA_EXCEEDED_CODE)
    // A permissions denial with no billing wording stays AUTH.
    expect(httpErrorCode(403, { message: 'permission denied' })).toBe('AUTH')
  })

  it('keeps the status-line message for JSON error bodies without a message', async () => {
    const server = await mockServer([{ kind: 'http-error', status: 500, body: '{"error":{"type":"x"}}' }])
    const ctx = await harness(server.url)
    const result = await assemble(ctx,{ model: 'deepseek-v4-flash', messages: [] })
    expect(result.finish.kind).toBe('error')
    if (result.finish.kind !== 'error') throw new Error('expected an error finish')
    expect(result.finish.failure.code).toBe('SERVER')
    expect(result.finish.failure.message).toMatch(/HTTP 500/)
  })

  it('keeps the status-line message for non-JSON error bodies', async () => {
    const server = await mockServer([{ kind: 'http-error', status: 502, body: 'Bad Gateway', contentType: 'text/plain' }])
    const ctx = await harness(server.url)
    const result = await assemble(ctx,{ model: 'deepseek-v4-flash', messages: [] })
    expect(result.finish.kind).toBe('error')
    if (result.finish.kind !== 'error') throw new Error('expected an error finish')
    expect(result.finish.failure.code).toBe('SERVER')
    expect(result.finish.failure.message).toMatch(/HTTP 502/)
  })

  it('maps unusual statuses to HTTP_<status>', () => {
    expect(httpErrorCode(418)).toBe('HTTP_418')
  })

  it('reports a transport failure with the endpoint in the message', async () => {
    // Port 1 is reserved/unbound, so the service normalizes the fetch failure.
    const ctx = await harness('http://127.0.0.1:1')
    const result = await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    expect(result.finish).toMatchObject({
      kind: 'error',
      failure: {
        code: 'TRANSPORT',
        message: 'DeepSeek API request to http://127.0.0.1:1 failed',
      },
    })
  })

  it('classifies an aborted request as an aborted finish', async () => {
    const controller = new AbortController()
    controller.abort()
    const ctx = await harness('http://127.0.0.1:1')
    const result = await assemble(ctx, {
      model: 'deepseek-v4-flash',
      messages: [],
      signal: controller.signal,
    })
    expect(result.finish).toMatchObject({ kind: 'aborted', failure: { code: 'ABORTED' } })
  })

  it('throws EMPTY_RESPONSE when the response has no body', async () => {
    const adapter = adapterOf({ baseURL: 'http://127.0.0.1:1' })
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, { status: 200 }),
    )
    try {
      const iterate = async (): Promise<void> => {
        for await (const _chunk of adapter.stream({ provider: 'deepseek-official', model: 'm', messages: [] })) { /* drain */ }
      }
      await expect(iterate()).rejects.toThrow(/no response body/)
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('classifies an abrupt body close as TRANSPORT', async () => {
    const server = await mockServer([{
      kind: 'close-early',
      events: ['{"choices":[{"delta":{"content":"par"}}]}'],
    }])
    const ctx = await harness(server.url)
    const result = await assemble(ctx,{ model: 'deepseek-v4-flash', messages: [] })
    expect(result.finish.kind).toBe('error')
    if (result.finish.kind !== 'error') throw new Error('expected an error finish')
    expect(result.finish.failure.code).toBe('TRANSPORT')
    expect(result.finish.failure.message).toMatch(/^DeepSeek API stream from .* failed$/)
  })

  it('aborts mid-stream via the request signal', async () => {
    const server = await mockServer([{ kind: 'sse', events: textEvents, delayMs: 50 }])
    const ctx = await harness(server.url)
    const controller = new AbortController()

    const pending = (async () => {
      const chunks = []
      for await (const chunk of ctx.llm.stream({
        provider: 'deepseek-official',
        model: 'deepseek-v4-flash',
        messages: [],
        signal: controller.signal,
      })) {
        chunks.push(chunk)
      }
      return chunks
    })()

    setTimeout(() => { controller.abort() }, 30)
    const chunks = await pending
    expect(chunks).toHaveLength(1)
    expect(chunks[0]?.type).toBe('finish')
    if (chunks[0]?.type !== 'finish') throw new Error('expected a finish chunk')
    expect(chunks[0].reason.kind).toBe('aborted')
    if (chunks[0].reason.kind !== 'aborted') throw new Error('expected an aborted finish')
    expect(chunks[0].reason.failure.code).toBe('ABORTED')
  })

  it('maps connection failures to TRANSPORT without losing the cause', async () => {
    const cause = new TypeError('connection refused')
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(cause)
    const adapter = adapterOf({ baseURL: 'https://example.invalid' })
    try {
      const drain = async (): Promise<void> => {
        for await (const _chunk of adapter.stream({ provider: 'deepseek-official', model: 'm', messages: [] })) { /* drain */ }
      }
      await expect(drain()).rejects.toMatchObject({ code: 'TRANSPORT', cause })
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('renders a non-Error transport rejection without losing its cause', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      const failed = Promise.withResolvers<Response>()
      failed.reject('offline')
      return failed.promise
    })
    const adapter = adapterOf({ baseURL: 'https://example.invalid' })
    try {
      const drain = async (): Promise<void> => {
        for await (const _chunk of adapter.stream({ provider: 'deepseek-official', model: 'm', messages: [] })) { /* drain */ }
      }
      await expect(drain()).rejects.toMatchObject({
        message: 'DeepSeek API request to https://example.invalid failed',
        code: 'TRANSPORT',
        cause: 'offline',
      })
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('aborts the underlying body when the stream stays idle past its watchdog', async () => {
    vi.useFakeTimers()
    let stopped = false
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      const signal = init?.signal
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          signal?.addEventListener('abort', () => {
            stopped = true
            controller.error(signal.reason)
          }, { once: true })
        },
      })
      return Promise.resolve(new Response(body, { status: 200 }))
    })
    const adapter = adapterOf({
      baseURL: 'https://example.invalid',
      streamIdleTimeoutMs: 100,
    })
    try {
      const drain = (async () => {
        for await (const _chunk of adapter.stream({ provider: 'deepseek-official', model: 'm', messages: [] })) { /* drain */ }
      })()
      const rejected = expect(drain).rejects.toMatchObject({ code: 'TIMEOUT' })
      await vi.advanceTimersByTimeAsync(0)
      await vi.advanceTimersByTimeAsync(100)
=======
      expect((await stream.next()).value).toMatchObject({ type: 'block-start' })
      const rejected = expect(stream.next()).rejects.toMatchObject({ code: 'TIMEOUT' })
      await vi.advanceTimersByTimeAsync(30)
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
      await rejected
      await stopped.promise
    } finally {
      vi.useRealTimers()
      await stream.return?.()
    }
  })

  it('classifies an already cancelled request without contacting the provider', async () => {
    const http = await endpoint()
    const controller = new AbortController(); controller.abort()
    await expect(chunks(adapter({ baseURL: http.url }).stream(options({ signal: controller.signal })))).rejects.toMatchObject({ code: 'ABORTED' })
    expect(http.requests).toEqual([])
  })

  it('classifies a transport failure', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('network down') })
    await expect(chunks(adapter().stream(options()))).rejects.toMatchObject({ code: 'TRANSPORT' })
  })

  it('preserves the transport failure when a provider error callback rejects', async () => {
    vi.stubGlobal('fetch', async () => new Response('Unauthorized', { status: 401 }))
    const llm = new DeepSeekAdapter({
      options: () => Messages.resolveAdapterOptions({}),
      resolveAuth: () => Promise.resolve({ headers: { 'x-api-key': 'fixture-key' },
        onRequestError: async () => { throw new Error('credential storage unavailable') },
      }),
      resolveUserId: () => 'fixture-user' as import('@deepseek-ai/dsh-anonymous-user-id').AnonymousUserId,
      prepareExtensions,
    })
    await expect(chunks(llm.stream(options()))).rejects.toMatchObject({ code: 'AUTH', failure: { status: 401 } })
  })

  it('rejects a successful response with no readable body', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 200 }))
    await expect(chunks(adapter().stream(options()))).rejects.toMatchObject({ code: 'EMPTY_RESPONSE' })
  })
})

describe('Cordis provider composition', () => {
  it('declares the replacement immediately after the last baseline tool is removed', async () => {
    const { ctx, http } = await boot()
    const baseline = { name: 'old_tool', description: 'Old tool', parameters: {} }
    const added = { name: 'new_tool', description: 'New tool', parameters: {} }
    const update = createDeveloperMessage({ source: { kind: 'tool-registry' }, content: [
      { type: 'tool-removal', toolName: baseline.name }, { type: 'tool-addition', toolName: added.name },
    ] })
    const request = options({ model: 'deepseek-flash', messages: [user(), update], tools: [added],
      toolHistory: { tools: [baseline], updates: [{ messageId: update.id, additions: [added] }] },
    })
    const saved = JSON.stringify(request)
    const response = await assemble(ctx.llm.stream(request), 'deepseek-flash')
    expect(response.assembler.finish.kind).toBe('stop')
    expect(http.requests[0]?.body.tools).toEqual([
      { name: added.name, description: added.description, input_schema: {} },
    ])
    expect(http.requests[0]?.body.messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'hello' }] },
    ])
    expect(JSON.stringify(request)).toBe(saved)
  })

  it('resolves an attachment service loaded after the adapter and maps its read-only path', async () => {
    const http = await endpoint()
    const { ctx, home } = await context()
    vi.stubEnv('DEEPSEEK_API_KEY', 'test-key')
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(Messages, { baseURL: http.url })
    const model = 'deepseek-flash'
    const price = () => ctx.llm.imageRequestPricing('deepseek-official', model)!
    const dummy = { attachmentId: brandString<AttachmentId>(`sha256:${'a'.repeat(64)}`), width: 1, height: 1, bytes: 3, mediaType: 'image/png' as const }
    expect(price().priceImages([{ type: 'image', attachment: dummy }])[0]?.text).toBeDefined()
    await ctx.plugin(LocalAttachments, { dshHome: home })
    const attachment = await ctx.attachments.saveImage({ data: await readFile(new URL('fixtures/red.png', import.meta.url)), mediaType: 'image/png' })
    expect(price().priceImages([{ type: 'image', attachment }])[0]?.text).not.toContain('/mounted/image.png')
    class MappedFiles extends Service {
      constructor(context: Context) { super(context, 'fs') }
      processPathFromHostPath(_path: string) { return '/mounted/image.png' }
    }
    await ctx.plugin(MappedFiles)
    const message = user()
    await chunks(ctx.llm.stream(options({ model, messages: [{ ...message, content: [...message.content, { type: 'image', attachment }] }] })))
    expect(JSON.stringify(http.requests[0]?.body)).toContain('/mounted/image.png')
    expect(price().priceImages([{ type: 'image', attachment }])[0]?.text).toContain('/mounted/image.png')
  })

  async function boot(...args: Parameters<typeof server>) {
    const http = await endpoint(...args)
    const { ctx, home } = await context()
    vi.stubEnv('DEEPSEEK_API_KEY', '')
    await writeFile(join(home, '.credentials.yaml'), 'version: 1\nrefs:\n  DEEPSEEK_API_KEY: stored-key\n', { mode: 0o600 })
    const template = await readFile(new URL('fixtures/cordis.yml', import.meta.url), 'utf8')
    await writeFile(join(home, 'cordis.yml'), template.replaceAll('{{endpoint}}', JSON.stringify(http.url)).replaceAll('{{credentials}}', JSON.stringify(join(home, '.credentials.yaml'))))
    ctx.baseUrl = pathToFileURL(home).href + '/'
    await ctx.plugin(Loader)
    ctx.loader.builtins.include = Include
    const modules = new Map<string, unknown>([
      ['@deepseek-ai/dsh-llm', LlmRuntime], ['@deepseek-ai/dsh-llm-deepseek-api-key', Messages], ['@deepseek-ai/dsh-llm-deepseek-account', AccountProvider],
      ['@deepseek-ai/dsh-credentials-local', LocalCredentials],
      ['@deepseek-ai/dsh-agent', AgentRegistry], ['@deepseek-ai/dsh-agent-loop', AgentLoop],
      ['@deepseek-ai/dsh-session', SessionStore], ['@deepseek-ai/dsh-session-projection', SessionProjectionRegistry],
      ['@deepseek-ai/dsh-system-prompt', SystemPrompt], ['@deepseek-ai/dsh-tools', ToolRuntime],
      ['@deepseek-ai/dsh-tool-executor-native', NativeToolExecutor],
    ])
    // The importer supplies source modules while Loader still owns configuration and effects.
    for (const name of modules.keys()) {
      const directory = join(home, 'node_modules', name)
      await mkdir(directory, { recursive: true })
      await writeFile(join(directory, 'package.json'), JSON.stringify({ name, version: '0.1.3-alpha.1', type: 'module' }))
    }
    ctx.loader.internal = sourceModuleLoader(async (name) => {
      if (!modules.has(name)) throw new Error(`unexpected module ${name}`)
      return modules.get(name)
    })
    await profileComposition(ctx, home, join(home, 'cordis.yml'))
    return { ctx, http }
  }

  it.each(['deepseek-account', 'deepseek-official'].flatMap(provider => [
    { provider, body: JSON.stringify({ error: { type: 'authentication_error', message: 'API key is invalid' } }) },
    { provider, body: JSON.stringify({ error: { message: 'Authentication Fails (invalid dsh token)' } }) },
    { provider, body: 'Unauthorized' },
    { provider, body: '' },
  ]))('handles $provider HTTP 401 independently of the response body ($body)', async ({ provider, body }) => {
    const { ctx } = await boot((response) => {
      response.writeHead(401, { 'content-type': 'application/json' })
      response.end(body)
    })
    const rejectToken = vi.fn(async (_token: string) => {})
    ctx.provide('deepseekAccount', { resolveToken: async (_url: string): Promise<string | undefined> => 'fixture-token',
      rejectToken: (token: string): Promise<void> => rejectToken(token) } as DeepSeekAccount)
    expect((await chunks(ctx.llm.stream(options({ provider })))).at(-1)).toMatchObject({
      type: 'finish', reason: { kind: 'error', failure: { code: provider === 'deepseek-account' ? 'ACCOUNT_TOKEN_INVALID' : 'AUTH' } },
    })
    expect(rejectToken.mock.calls).toEqual(provider === 'deepseek-account' ? [['fixture-token']] : [])
  })

  it('reports the request token when credentials change before a 401 response', async () => {
    let token = 'first-login'
    const { ctx } = await boot((response) => {
      token = 'replacement-login'
      response.writeHead(401)
      response.end('Unauthorized')
    })
    const rejectToken = vi.fn(async (_token: string) => {})
    ctx.provide('deepseekAccount', { resolveToken: async (_url: string): Promise<string | undefined> => token,
      rejectToken: (value: string): Promise<void> => rejectToken(value) } as DeepSeekAccount)
    await chunks(ctx.llm.stream(options({ provider: 'deepseek-account' })))
    expect(token).toBe('replacement-login')
    expect(rejectToken).toHaveBeenCalledExactlyOnceWith('first-login')
  })

  it('finishes the active account turn when rejected credentials publish sign-out', async () => {
    const { ctx } = await boot((response) => {
      response.writeHead(401)
      response.end(JSON.stringify({ error: { message: 'Authentication Fails (invalid dsh token)' } }))
    })
    ctx.provide('deepseekAccount', { resolveToken: async (_url: string): Promise<string | undefined> => 'fixture-token',
      rejectToken: async (_token: string): Promise<void> => { ctx.emit('deepseek-account/signed-out') } } as DeepSeekAccount)
    installAccountTaskCancellation(ctx)
    const agent = await ctx.agentLoop.create(brandString<SessionId>('inference-account-expiry'), { provider: 'deepseek-account', model: MODEL })
    agent.followup(user('hello'))
    await agent.whenIdle()
    expect(agent.session.snapshotEvents().at(-1)?.data).toMatchObject({
      reason: { kind: 'aborted', reason: { kind: 'hook', reason: 'deepseek-account/signed-out' } },
    })
  })

  it('preserves the inference error when rejected credential removal fails', async () => {
    const { ctx } = await boot((response) => {
      response.writeHead(401)
      response.end(JSON.stringify({ error: { message: 'Authentication Fails (invalid dsh token)' } }))
    })
    ctx.provide('deepseekAccount', { resolveToken: async (_url: string): Promise<string | undefined> => 'fixture-token',
      rejectToken: async (_token: string): Promise<void> => { throw new Error('credential storage unavailable') } } as DeepSeekAccount)
    expect((await chunks(ctx.llm.stream(options({ provider: 'deepseek-account' })))).at(-1)).toMatchObject({
      type: 'finish', reason: { kind: 'error', failure: { code: 'ACCOUNT_TOKEN_INVALID' } },
    })
  })

  it('serves the account listing through the Loader composition and refuses models this build cannot serve', async () => {
    const { ctx, http } = await boot(undefined, { data: [
      {
        id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash', context_window: 1_048_576, max_output_tokens: 100_000,
        input_modalities: ['text', 'image'], output_modalities: ['text'],
        api_capabilities: { anthropic_messages: { system_prompt_update: 'in-history' } },
      },
      {
        id: 'deepseek-v5', name: 'DeepSeek-V5', api_capabilities: { anthropic_messages: {} },
        client_requirements: { 'deepseek-harness': { min_version: '99.0.0' } },
      },
    ] })
    ctx.provide('deepseekAccount', { resolveToken: async (_url: string): Promise<string | undefined> => 'fixture-token',
      rejectToken: async (_token: string): Promise<void> => {} } as DeepSeekAccount)
    expect((await ctx.llm.listModels('deepseek-account')).map(model => [model.id, model.name])).toEqual([['deepseek-flash', 'DeepSeek-V4.1-Flash']])
    await expect(ctx.llm.prepareCall({ provider: 'deepseek-account', model: 'deepseek-v5' }))
      .rejects.toMatchObject({ code: 'CLIENT_UPGRADE_REQUIRED' })
    await assemble(ctx.llm.stream(options({ provider: 'deepseek-account', model: 'deepseek-flash' })), 'deepseek-flash')
    expect(http.requests.map(request => [request.path, request.body.max_tokens])).toEqual([['/anthropic/v1/messages', 100_000]])
  })

  it('does not remove account credentials for HTTP 403', async () => {
    const { ctx } = await boot((response) => {
      response.writeHead(403)
      response.end(JSON.stringify({ error: { type: 'authentication_error', message: 'API key is invalid' } }))
    })
    const rejectToken = vi.fn(async (_token: string) => {})
    ctx.provide('deepseekAccount', { resolveToken: async (_url: string): Promise<string | undefined> => 'fixture-token',
      rejectToken: (token: string): Promise<void> => rejectToken(token) } as DeepSeekAccount)
    expect((await chunks(ctx.llm.stream(options({ provider: 'deepseek-account' })))).at(-1)).toMatchObject({
      type: 'finish', reason: { kind: 'error', failure: { code: 'AUTH' } },
    })
    expect(rejectToken).not.toHaveBeenCalled()
  })

  it.each([
    { model: MODEL, inHistory: false },
    { model: MODEL, inHistory: true },
    { model: 'deepseek-flash', inHistory: true },
  ])('updates, clears and restores prompts across continued and resumed sessions, model=$model in-history=$inHistory', async ({ model, inHistory }) => {
    const { ctx, http } = await boot()
    if (inHistory && model === MODEL) await ctx.settings.update(Messages.name, { models: [{ id: model, systemPromptUpdate: 'in-history' }] })
    let prompt = 'first prompt'
    ctx.on('system-prompt/assemble', async (_assembly, _context, next) => ({
      ...await next(), sections: [{ name: 'test', text: prompt, order: 0 }],
    }))
    const agentOptions = { provider: 'deepseek-official', model }
    const agent = await ctx.agentLoop.create(brandString<SessionId>('prompt-update'), agentOptions)
    await send(agent, 'first')
    prompt = 'second prompt'
    await send(agent, 'second')
    const count = agent.session.snapshotEvents().filter(event => event.type === 'system/message').length
    await send(agent, 'unchanged')
    expect(agent.session.snapshotEvents().filter(event => event.type === 'system/message')).toHaveLength(count)
    prompt = ''
    await send(agent, 'clear')
    const { agent: resumed } = await ctx.agents.create({ sessionId: brandString<SessionId>('prompt-resume'), agentOptions,
      seed: [...agent.session.snapshotEvents()] })
    await send(resumed, 'resume cleared')
    prompt = 'restored prompt'
    await send(resumed, 'restore')
    expect(http.requests.map(request => request.body.system)).toEqual(inHistory
      ? ['first prompt', 'first prompt', 'first prompt', undefined, undefined, undefined]
      : ['first prompt', 'second prompt', 'second prompt', undefined, undefined, 'restored prompt'])
    for (const [index, request] of http.requests.entries()) {
      const messages = request.body.messages as { role: string; content: unknown[] }[]
      expect(messages.filter(message => message.role === 'assistant')).toHaveLength(index)
      expect(messages.filter(message => message.role === 'system').map(message => message.content)).toEqual(
        !inHistory ? [] : index === 1 || index === 2 ? [[{ type: 'text', text: 'second prompt' }]]
          : index === 5 ? [[{ type: 'text', text: 'restored prompt' }]] : [],
      )
      expect(JSON.stringify(messages.filter(message => message.role !== 'system'))).not.toMatch(/first prompt|second prompt|restored prompt/)
    }
    expect(resumed.session.requestContext()?.systemPromptUpdate).toBe(inHistory ? 'in-history' : undefined)
  })

  it.each([false, true])('continues and resumes sessions after a model capability change, in-history=%s', async (inHistory) => {
    const { ctx, http } = await boot()
    await ctx.settings.update(Messages.name, { baseURL: http.url, models: [{ id: MODEL, systemPromptUpdate: 'in-history' }] })
    let prompt = 'old prompt'
    ctx.on('system-prompt/assemble', async (_assembly, _context, next) => ({
      ...await next(), sections: [{ name: 'test', text: prompt, order: 0 }],
    }))
    const agentOptions = { provider: 'deepseek-official', model: MODEL }
    const agent = await ctx.agentLoop.create(brandString<SessionId>('capability-switch'), agentOptions)
    await send(agent, 'first')
    prompt = 'current prompt'
    await send(agent, 'second')
    expect((http.requests[1]?.body.messages as { role: string }[]).filter(message => message.role === 'system')).toHaveLength(1)
    const seed = [...agent.session.snapshotEvents()]
    const saved = JSON.stringify(seed)
    await ctx.settings.update(Messages.name, { models: [{ id: MODEL, ...inHistory ? { systemPromptUpdate: 'in-history' } : {} }] })
    await send(agent, 'switch')
    const { agent: resumed } = await ctx.agents.create({ sessionId: brandString<SessionId>('switch-resume'), agentOptions: agentOptions, seed })
    await send(resumed, 'resume')
    for (const request of http.requests.slice(2)) {
      expect(request.path).toBe('/anthropic/v1/messages')
      expect(request.body.system).toBe(inHistory ? 'old prompt' : 'current prompt')
      const messages = request.body.messages as { role: string }[]
      expect(messages.filter(message => message.role === 'assistant')).toHaveLength(2)
      expect(messages.filter(message => message.role === 'system')).toHaveLength(inHistory ? 1 : 0)
      expect(JSON.stringify(messages.filter(message => message.role !== 'system'))).not.toMatch(/old prompt|current prompt/)
    }
    expect(JSON.stringify(seed)).toBe(saved)
    expect(agent.session.deriveMessages().filter(message => message.role === 'system')).toHaveLength(inHistory ? 2 : 1)
    expect(resumed.session.deriveMessages().filter(message => message.role === 'system')).toHaveLength(inHistory ? 2 : 1)
  })

  it('maps multiple system snapshots on direct compaction calls to the latest prompt', async () => {
    const { ctx, http } = await boot()
    const history = [createSystemMessage('old'), user(),
      createAssistantMessage({ content: [{ type: 'text', text: 'OK' }], source: { provider: 'deepseek-official', model: MODEL } }),
      createSystemMessage('current'), user('summarize')]
    const saved = JSON.stringify(history)
    const response = await assemble(ctx.llm.stream(options({ messages: history, purpose: 'compaction' })))
    expect(response.assembler.finish.kind).toBe('stop')
    expect(http.requests[0]?.body.system).toBe('current')
    expect((http.requests[0]?.body.messages as { role: string }[]).map(message => message.role)).toEqual(['user', 'assistant', 'user'])
    expect(JSON.stringify(history)).toBe(saved)
  })

  it('continues a recorded tool turn with a warning when its native replay version is unknown', async () => {
    const { ctx, http } = await boot()
    const warnings: unknown[][] = []
    ctx.logger.exporter({ levels: { default: LoggerLevel.WARN }, export: (message) => { if (message.type === 'warn') warnings.push(message.args) } })
    const fixture = await readFile(new URL('../../../../snapshots/session/deepseek-messages-degraded-replay/session.v2.jsonl', import.meta.url), 'utf8')
    const records = fixture.trim().split('\n').map(line => JSON.parse(line) as { type: string; data: { message?: Message } })
    const assistant = records.find(record => record.type === 'assistant/message')!.data.message!
    if (assistant.source.kind === 'model') assistant.source.provider = 'deepseek-official'
    // The released v2 row still wraps its tool result inside a user message.
    const released = object(records.find(record => record.type === 'tool/result')!.data.message)
    if (!Array.isArray(released.content)) throw new Error('fixture lacks released tool content')
    const releasedBlock = object(released.content[0])
    if (typeof releasedBlock.toolCallId !== 'string' || !Array.isArray(releasedBlock.content)) {
      throw new Error('fixture lacks released tool result')
    }
    const content = releasedBlock.content.map((value) => {
      const block = object(value)
      if (block.type !== 'text' || typeof block.text !== 'string') throw new Error('fixture tool result must contain text')
      return { type: 'text' as const, text: block.text }
    })
    const result = createToolResultMessage({
      callId: brandString<ToolCallId>(releasedBlock.toolCallId), content, isError: releasedBlock.isError === true,
    })
    const saved = JSON.stringify([assistant, result])
    const response = await assemble(ctx.llm.stream(options({ messages: [user(), assistant, result] })))
    expect(response.assembler.finish.kind).toBe('stop')
    expect((await assemble(ctx.llm.stream(options({ messages: [user(), assistant, result] })))).assembler.finish.kind).toBe('stop')
    expect(warnings).toEqual([[`llm-deepseek: unusable Messages replay state on assistant history for route "deepseek-official/${MODEL}"; sending provider-neutral content (DeepSeek Messages replay: unsupported kind or version)`]])
    expect(http.requests).toHaveLength(2)
    expect(http.requests[0]?.body.messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'hello' }] },
      { role: 'assistant', content: [
        { type: 'thinking', thinking: 'The user wants me to run a simple bash command and then reply with "DONE".' },
        { type: 'tool_use', id: 'call_00_fkbBRJsUrGKd1pWVc4Gn8233', name: 'bash', input: { command: 'echo TERMINAL_OK', description: 'Echo TERMINAL_OK to verify terminal access' } },
      ] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_00_fkbBRJsUrGKd1pWVc4Gn8233', content: [{ type: 'text', text: 'TERMINAL_OK\n' }], is_error: false }] },
    ])
    expect(JSON.stringify([assistant, result])).toBe(saved)
  })

  it('loads one provider from YAML, rotates settings and credentials, then removes disposed registrations', async () => {
    const { ctx, http } = await boot()
    expect(ctx.llm.listProviders().map(provider => provider.id)).toEqual(['deepseek-official', 'deepseek-account'])
    expect((await assemble(ctx.llm.stream(options()))).assembler.finish.kind).toBe('stop')
    expect(http.requests[0]?.headers['x-api-key']).toBe('stored-key')
    const second = await endpoint()
    await ctx.settings.update(Messages.name, { baseURL: second.url, maxTokens: 51, retryPolicy: { mode: 'always' } })
    await ctx.credentials.set(credentialRef('DEEPSEEK_API_KEY'), 'rotated')
    await chunks(ctx.llm.stream(options()))
    expect(second.requests[0]).toMatchObject({ headers: { 'x-api-key': 'rotated' }, body: { max_tokens: 51 } })
    await ctx.settings.update(Messages.name, { models: [{ id: 'duplicate' }, { id: 'duplicate' }], baseURL: http.url })
    const refused: unknown = (await chunks(ctx.llm.stream(options()))).find(chunk => chunk.type === 'finish')
    expect(JSON.stringify(refused)).toContain('duplicate catalog model')
    expect(second.requests).toHaveLength(1)
    expect(http.requests).toHaveLength(1)
    await ctx.settings.update(Messages.name, { models: [{ id: MODEL }], baseURL: http.url })
    await chunks(ctx.llm.stream(options()))
    expect(http.requests).toHaveLength(2)
    const llm = ctx.llm
    await ctx.fiber.dispose()
    expect(llm.listProviders()).toEqual([])
    expect(llm.listConfigurableProviders()).toEqual([])
  })

  it('uses environment credentials and reports missing or malformed keys without network access', async () => {
    const http = await endpoint()
    const { ctx } = await context()
    vi.stubEnv('DEEPSEEK_BASE_URL', http.url)
    vi.stubEnv('DEEPSEEK_API_KEY', 'env-key')
    await ctx.plugin(LlmRuntime)
    const fiber = ctx.plugin(Messages)
    await fiber
    await chunks(ctx.llm.stream(options()))
    expect(http.requests[0]?.headers['x-api-key']).toBe('env-key')
    vi.stubEnv('DEEPSEEK_API_KEY', '')
    expect((await assemble(ctx.llm.stream(options()))).assembler.finish).toMatchObject({ kind: 'error', failure: { code: 'MISSING_CREDENTIAL' } })
    vi.stubEnv('DEEPSEEK_API_KEY', 'bad\nkey')
    expect((await assemble(ctx.llm.stream(options()))).assembler.finish).toMatchObject({ kind: 'error', failure: { code: 'INVALID_CREDENTIAL' } })
    await fiber.dispose()
    expect(ctx.llm.listProviders()).toEqual([])
<<<<<<< HEAD
    expect(ctx.llm.listConfigurableProviders()).toEqual([])
  })

  it('registers retryPolicy from the provider config', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      retryPolicy: {
        mode: 'always',
        backoff: { initialDelayMs: 25, maxDelayMs: 100, jitterRatio: 0.2 },
      },
    })

    expect(ctx.llm.providerRetryPolicy('deepseek-official')).toEqual({
      mode: 'always',
      initialDelayMs: 25,
      maxDelayMs: 100,
      jitterRatio: 0.2,
    })
  })

  it('serves a discovered model id with no code naming it, and the capability discovery reports', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    ctx.provide('faberloomModelCatalog', {
      models: () => [{
        providerId: 'deepseek',
        at: 7,
        models: [
          // The capability rides the provider's own declaration, so no id list
          // or per-id table survives in this adapter.
          {
            id: 'moonshot-nonexistent-preview-2099',
            name: 'Discovered Tomorrow',
            contextWindow: 32000,
            maxOutputTokens: 4096,
            inputModalities: ['text', 'image'],
            systemPromptUpdate: 'in-history',
          },
          { id: 'deepseek-flash', contextWindow: 2048, inputModalities: ['text', 'image'] },
        ],
      }],
    } as never)
    await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions', baseURL: 'http://127.0.0.1:1' })

    await expect(ctx.llm.listModels('deepseek-official')).resolves.toEqual([
      {
        provider: 'deepseek-official',
        id: 'moonshot-nonexistent-preview-2099',
        name: 'Discovered Tomorrow',
        inputModalities: ['text', 'image'],
      },
      { provider: 'deepseek-official', id: 'deepseek-flash', name: 'deepseek-flash', inputModalities: ['text', 'image'] },
    ])
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'moonshot-nonexistent-preview-2099')).resolves.toMatchObject({
      systemPromptUpdate: 'in-history',
      context: { contextWindow: 32000 },
    })
    // A discovered id that declared no capability carries none: nothing is
    // substituted from a table.
    const plain = await ctx.llm.resolveModelInfo('deepseek-official', 'deepseek-flash')
    expect(plain.context?.contextWindow).toBe(2048)
    expect(plain.systemPromptUpdate).toBeUndefined()
  })

  it('owns the deepseek provider and advertises no catalog until something supplies one', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions', baseURL: 'http://127.0.0.1:1' })
    expect(ctx.llm.listProviders()).toEqual([{ id: 'deepseek-official', name: 'DeepSeek' }])
    // No pinned list and nothing discovered: the honest catalog is empty.
    await expect(ctx.llm.listModels('deepseek-official')).resolves.toEqual([])
  })

  it('advertises a configured catalog with its declared capability', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      models: TEST_MODELS,
    })
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'deepseek-flash'))
      .resolves.toMatchObject({
        provider: 'deepseek-official',
        id: 'deepseek-flash',
        name: 'DeepSeek-V41-Flash',
        inputModalities: ['text', 'image'],
        systemPromptUpdate: 'in-history',
        context: { contextWindow: 1_000_000 },
        defaultMaxTokens: 256_000,
        reasoning: {
          efforts: [
            { id: ReasoningEffortId('off'), name: 'Off', description: 'Use for simple tasks that do not need reasoning.' },
            { id: ReasoningEffortId('low'), name: 'Low', description: 'Prefer for routine or latency-sensitive tasks.' },
            { id: ReasoningEffortId('high'), name: 'High', description: 'The default balance for most tasks.' },
            { id: ReasoningEffortId('max'), name: 'Max', description: 'Reserve for the hardest quality-first tasks.' },
          ],
          defaultEffort: ReasoningEffortId('high'),
        },
      })
  })

  it.each([
    { model: 'deepseek-v4-pro', inputModalities: ['text'] },
  ])('keeps $model available with its V4 capabilities', async ({ model, inputModalities }) => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions', baseURL: 'http://127.0.0.1:1', models: TEST_MODELS })
    const info = await ctx.llm.resolveModelInfo('deepseek-official', model)
    expect(info).toMatchObject({
      id: model,
      inputModalities,
      context: { contextWindow: 1_000_000 },
      defaultMaxTokens: 256_000,
    })
    expect(info?.systemPromptUpdate).toBeUndefined()
  })

  it.each(['off', 'low', 'max'] as const)('uses the configured %s reasoning default', async (effort) => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      reasoningEffort: effort,
    })
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'unlisted-pass-through'))
      .resolves.toMatchObject({
        reasoning: {
          efforts: [
            { id: ReasoningEffortId('off'), name: 'Off', description: 'Use for simple tasks that do not need reasoning.' },
            { id: ReasoningEffortId('low'), name: 'Low', description: 'Prefer for routine or latency-sensitive tasks.' },
            { id: ReasoningEffortId('high'), name: 'High', description: 'The default balance for most tasks.' },
            { id: ReasoningEffortId('max'), name: 'Max', description: 'Reserve for the hardest quality-first tasks.' },
          ],
          defaultEffort: ReasoningEffortId(effort),
        },
      })
  })

  it('accepts off as the default when thinking is deployment-disabled', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      thinking: 'disabled',
      reasoningEffort: 'off',
    })
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'unlisted-pass-through'))
      .resolves.toMatchObject({
        reasoning: {
          efforts: [{
            id: ReasoningEffortId('off'),
            name: 'Off',
            description: 'Use for simple tasks that do not need reasoning.',
          }],
          defaultEffort: ReasoningEffortId('off'),
        },
      })
  })

  it.each(['low', 'high', 'max'] as const)(
    'rejects configured reasoning effort %s when thinking is disabled',
    async (reasoningEffort) => {
      const ctx = new Context()
      await ctx.plugin(LlmRuntime)
      await expect(ctx.plugin(LlmDeepSeek, {
        protocol: 'chat-completions',
        baseURL: 'http://127.0.0.1:1',
        thinking: 'disabled',
        reasoningEffort,
      })).rejects.toThrow(/only reasoningEffort "off"/)
      expect(ctx.llm.listProviders()).toEqual([])
    },
  )

  it.each(['low', 'high', 'max'] as const)(
    'rejects disabled-thinking effort %s at the resolver boundary',
    (reasoningEffort) => {
      expect(() => resolveAdapterOptions({ thinking: 'disabled', reasoningEffort }))
        .toThrow(/only reasoningEffort "off"/)
    },
  )

  it('accepts disabled thinking with off at the resolver boundary', async () => {
    const adapter = adapterOf({ thinking: 'disabled', reasoningEffort: 'off' })
    await expect(adapter.resolveModel('deepseek-official', 'pass-through')).resolves.toMatchObject({
      reasoning: {
        efforts: [{
          id: ReasoningEffortId('off'),
          name: 'Off',
          description: 'Use for simple tasks that do not need reasoning.',
        }],
        defaultEffort: ReasoningEffortId('off'),
      },
    })
  })

  it('advertises no catalog when apply is called directly without a pinned list', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    LlmDeepSeek.apply(ctx, { baseURL: 'http://127.0.0.1:1' })
    await expect(ctx.llm.listModels('deepseek-official')).resolves.toEqual([])
  })

  it('defaults an adapter-supplied catalog entry to text input', async () => {
    const connection = resolveAdapterOptions({ models: [] })
    const adapter = new DeepSeekAdapter({
      options: () => ({ ...connection, models: [{ id: 'adapter-model' }] }),
      resolveApiKey: () => Promise.resolve('k'),
      resolveUserId: () => TEST_USER_ID,
      prepareExtensions: noExtensions,
    })
    await expect(adapter.listModels('deepseek-official')).resolves.toEqual([{
      provider: 'deepseek-official',
      id: 'adapter-model',
      name: 'adapter-model',
      inputModalities: ['text'],
    }])
  })

  it('advertises configured models without restricting arbitrary request ids', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      models: [
        { id: 'private-fast', contextWindow: 32_000 },
        {
          id: 'private-reasoner',
          name: 'Private Reasoner',
          description: 'Higher reasoning budget',
          contextWindow: 64_000,
          inputModalities: ['text', 'image'],
        },
      ],
    })
    await expect(ctx.llm.listModels('deepseek-official')).resolves.toEqual([
      { provider: 'deepseek-official', id: 'private-fast', name: 'private-fast', inputModalities: ['text'] },
      { provider: 'deepseek-official', id: 'private-reasoner', name: 'Private Reasoner', description: 'Higher reasoning budget', inputModalities: ['text', 'image'] },
    ])
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'private-fast'))
      .resolves.toMatchObject({ context: { contextWindow: 32_000 } })
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'private-reasoner'))
      .resolves.toMatchObject({
        name: 'Private Reasoner',
        description: 'Higher reasoning budget',
        inputModalities: ['text', 'image'],
      })
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'arbitrary-unlisted'))
      .resolves.toMatchObject({
        context: { contextWindow: 1_000_000 },
        defaultMaxTokens: 256_000,
      })
  })

  it('uses exact model capacity before the adapter-wide default', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      defaultContextWindow: 256_000,
      models: [
        { id: 'inherits-default' },
        { id: 'exact-override', contextWindow: 64_000 },
      ],
    })

    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'inherits-default'))
      .resolves.toMatchObject({ context: { contextWindow: 256_000 } })
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'exact-override'))
      .resolves.toMatchObject({ context: { contextWindow: 64_000 } })
    await expect(ctx.llm.resolveModelInfo('deepseek-official', 'unlisted-pass-through'))
      .resolves.toMatchObject({ context: { contextWindow: 256_000 } })
  })

  it('allows an explicit empty model catalog', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      models: [],
    })
    await expect(ctx.llm.listModels('deepseek-official')).resolves.toEqual([])
  })

  const invalidModels: Array<[LlmDeepSeek.DeepSeekCatalogModel[], RegExp]> = [
    [[{ id: '' }], /ids must be non-empty/],
    [[{ id: 'm', name: '' }], /empty name/],
    [[{ id: 'm', contextWindow: 0 }], /contextWindow/],
    [[{ id: 'm', contextWindow: 1.5 }], /contextWindow/],
    [[{ id: 'm', inputModalities: [] }], /inputModalities/],
    [[{ id: 'm', inputModalities: ['text', 'text'] }], /inputModalities must not contain duplicates/],
    [[{
      id: 'm',
      inputModalities: ['audio'] as unknown as NonNullable<LlmDeepSeek.DeepSeekCatalogModel['inputModalities']>,
    }], /expected "text" \| "image"/],
    [[{ id: 'm' }, { id: 'm' }], /duplicate catalog model/],
  ]

  it.each(invalidModels)('rejects invalid advisory model config', async (models, message) => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await expect(ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      models: [...models],
    })).rejects.toThrow(message)
    expect(ctx.llm.listProviders()).toEqual([])
  })

  const invalidProgrammaticModalities: Array<[LlmDeepSeek.DeepSeekCatalogModel[], RegExp]> = [
    [[{ id: 'm', inputModalities: [] }], /inputModalities must not be empty/],
    [[{
      id: 'm',
      inputModalities: ['audio'] as unknown as NonNullable<LlmDeepSeek.DeepSeekCatalogModel['inputModalities']>,
    }], /inputModalities must contain only "text" and "image"/],
  ]

  it.each(invalidProgrammaticModalities)('rejects programmatic modality config that bypasses the schema', (models, message) => {
    expect(() => resolveAdapterOptions({ models: [...models] })).toThrow(message)
  })

  it('rejects the removed imageDetail model setting through schema and direct construction', async () => {
    const legacyModel = { id: 'vision', inputModalities: ['image'], imageDetail: 'low' } as unknown as
      LlmDeepSeek.DeepSeekCatalogModel
    expect(() => resolveAdapterOptions({ models: [legacyModel] })).toThrow(/imageDetail is no longer supported/)

    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await expect(ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      models: [legacyModel],
    })).rejects.toThrow(/imageDetail is no longer supported/)
    expect(ctx.llm.listProviders()).toEqual([])
  })

  it.each([0, 1.5])('rejects a per-model output cap of %s', (maxTokens) => {
    expect(() => resolveAdapterOptions({ models: [{ id: 'bad-cap', maxTokens }] }))
      .toThrow(/maxTokens must be a positive integer/)
  })

  it('surfaces a catalog model\'s in-history system prompt update mode and rejects any other mode', async () => {
    const adapter = adapterOf({ models: [
      { id: 'capable', systemPromptUpdate: 'in-history' },
      { id: 'plain' },
    ] })
    await expect(adapter.resolveModel('deepseek-official', 'capable'))
      .resolves.toMatchObject({ systemPromptUpdate: 'in-history' })
    await expect(adapter.resolveModel('deepseek-official', 'plain'))
      .resolves.not.toHaveProperty('systemPromptUpdate')
    await expect(adapter.resolveModel('deepseek-official', 'not-in-catalog'))
      .resolves.not.toHaveProperty('systemPromptUpdate')
    expect(() => resolveAdapterOptions({
      models: [{ id: 'bogus', systemPromptUpdate: 'leading' as unknown as 'in-history' }],
    })).toThrow(/systemPromptUpdate must be "in-history" when present/)
  })

  it('rejects image request limits on a text-only catalog model', () => {
    expect(() => resolveAdapterOptions({
      models: [{ id: 'text-only', inputModalities: ['text'], imagePixelBudget: 1 }],
    })).toThrow(/text-only catalog model .* cannot declare image request limits/)
  })

  it.each([
    ['imagePixelBudget', 0, /imagePixelBudget must be "low" or a positive safe integer/],
    ['imagePixelBudget', Number.MAX_SAFE_INTEGER + 1, /imagePixelBudget must be "low" or a positive safe integer/],
    ['imagePixelBudget', 'auto', /imagePixelBudget must be "low" or a positive safe integer/],
    ['imageMaxBytes', 0, /imageMaxBytes must be a positive safe integer/],
    ['imageMaxBytes', 1.5, /imageMaxBytes must be a positive safe integer/],
  ] as const)('rejects per-model %s=%s', (field, value, message) => {
    expect(() => resolveAdapterOptions({
      models: [{ id: 'vision', inputModalities: ['image'], [field]: value }],
    })).toThrow(message)
  })

  it('prefers a model\'s own output cap over the profile default', async () => {
    // The profile default stays what an unlisted or uncapped model resolves
    // to, so adding a per-model cap changes one model rather than the route.
    const adapter = adapterOf({ maxTokens: 4096, models: [
      { id: 'capped', maxTokens: 512 },
      { id: 'uncapped' },
    ] })
    await expect(adapter.resolveModel('deepseek-official', 'capped'))
      .resolves.toMatchObject({ defaultMaxTokens: 512 })
    await expect(adapter.resolveModel('deepseek-official', 'uncapped'))
      .resolves.toMatchObject({ defaultMaxTokens: 4096 })
    await expect(adapter.resolveModel('deepseek-official', 'not-in-catalog'))
      .resolves.toMatchObject({ defaultMaxTokens: 4096 })
  })

  it('rejects invalid context capacity when apply is called directly', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    expect(() => {
      LlmDeepSeek.apply(ctx, {
        baseURL: 'http://127.0.0.1:1',
        models: [{ id: 'invalid-context', contextWindow: 0 }],
      })
    }).toThrow(/contextWindow must be a positive integer/)
    expect(ctx.llm.listProviders()).toEqual([])
  })

  it.each([0, 1.5])(
    'rejects invalid adapter-wide default context capacity %s',
    async (defaultContextWindow) => {
      expect(() => resolveAdapterOptions({ defaultContextWindow }))
        .toThrow(/defaultContextWindow must be a positive integer/)

      const ctx = new Context()
      await ctx.plugin(LlmRuntime)
      await expect(ctx.plugin(LlmDeepSeek, {
        protocol: 'chat-completions',
        baseURL: 'http://127.0.0.1:1',
        defaultContextWindow,
      })).rejects.toThrow(/defaultContextWindow/)
      expect(ctx.llm.listProviders()).toEqual([])
    },
  )

  it.each([0, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid adapter-wide maxTokens %s',
    async (maxTokens) => {
      expect(() => resolveAdapterOptions({ maxTokens }))
        .toThrow(/maxTokens must be a positive safe integer/)

      const ctx = new Context()
      await ctx.plugin(LlmRuntime)
      await expect(ctx.plugin(LlmDeepSeek, {
        protocol: 'chat-completions',
        baseURL: 'http://127.0.0.1:1',
        maxTokens,
      })).rejects.toThrow(/maxTokens/)
      expect(ctx.llm.listProviders()).toEqual([])
    },
  )

  it('rejects offload quanta larger than their request bounds', () => {
    expect(() => resolveAdapterOptions({
      maxRequestFilesBytes: 10,
      imageOffloadByteQuantum: 11,
    })).toThrow(/imageOffloadByteQuantum must not exceed maxRequestFilesBytes/)
    expect(() => resolveAdapterOptions({
      maxInlineRequestImageBytes: 10,
      inlineImageOffloadByteQuantum: 11,
    })).toThrow(/inlineImageOffloadByteQuantum must not exceed maxInlineRequestImageBytes/)
    expect(() => resolveAdapterOptions({
      maxImagesPerRequest: 10,
      imageOffloadCountQuantum: 11,
    })).toThrow(/imageOffloadCountQuantum must not exceed maxImagesPerRequest/)
  })

  it.each([
    ['maxImagesPerRequest', 0, /maxImagesPerRequest must be a positive safe integer/],
    ['maxImagesPerRequest', 1.5, /maxImagesPerRequest must be a positive safe integer/],
    ['imageOffloadByteQuantum', 0, /imageOffloadByteQuantum must be a positive safe integer/],
    ['imageOffloadByteQuantum', Number.MAX_SAFE_INTEGER + 1, /imageOffloadByteQuantum must be a positive safe integer/],
    ['inlineImageOffloadByteQuantum', 0, /inlineImageOffloadByteQuantum must be a positive safe integer/],
    ['inlineImageOffloadByteQuantum', Number.MAX_SAFE_INTEGER + 1, /inlineImageOffloadByteQuantum must be a positive safe integer/],
    ['imageOffloadCountQuantum', 0, /imageOffloadCountQuantum must be a positive safe integer/],
    ['imageOffloadCountQuantum', 1.5, /imageOffloadCountQuantum must be a positive safe integer/],
    ['fileExpiresAfterSeconds', 3_599, /fileExpiresAfterSeconds must be an integer from 3600 through 2592000/],
    ['fileExpiresAfterSeconds', 2_592_001, /fileExpiresAfterSeconds must be an integer from 3600 through 2592000/],
    ['fileRefreshMarginSeconds', -1, /fileRefreshMarginSeconds must be a non-negative integer/],
    ['fileRefreshMarginSeconds', 604_800, /fileRefreshMarginSeconds must be a non-negative integer/],
    ['fileQuotaCleanupBatch', 0, /fileQuotaCleanupBatch must be an integer from 1 through 1000/],
    ['fileQuotaCleanupBatch', 1_001, /fileQuotaCleanupBatch must be an integer from 1 through 1000/],
  ] as const)('rejects %s=%s', (field, value, message) => {
    expect(() => resolveAdapterOptions({ [field]: value })).toThrow(message)
  })

  it.each([0, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid request file bound %s',
    async (maxRequestFilesBytes) => {
      expect(() => resolveAdapterOptions({ maxRequestFilesBytes }))
        .toThrow(/maxRequestFilesBytes must be a positive safe integer/)

      const ctx = new Context()
      await ctx.plugin(LlmRuntime)
      await expect(ctx.plugin(LlmDeepSeek, {
        protocol: 'chat-completions',
        baseURL: 'http://127.0.0.1:1',
        maxRequestFilesBytes,
      })).rejects.toThrow(/maxRequestFilesBytes/)
      expect(ctx.llm.listProviders()).toEqual([])
    },
  )

  it.each([0, 1.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid inline request image bound %s',
    async (maxInlineRequestImageBytes) => {
      expect(() => resolveAdapterOptions({ maxInlineRequestImageBytes }))
        .toThrow(/maxInlineRequestImageBytes must be a positive safe integer/)

      const ctx = new Context()
      await ctx.plugin(LlmRuntime)
      await expect(ctx.plugin(LlmDeepSeek, {
        protocol: 'chat-completions',
        baseURL: 'http://127.0.0.1:1',
        maxInlineRequestImageBytes,
      })).rejects.toThrow(/maxInlineRequestImageBytes/)
      expect(ctx.llm.listProviders()).toEqual([])
    },
  )

  it('falls back to DEEPSEEK_API_KEY and DEEPSEEK_BASE_URL env vars', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'env-key')
    vi.stubEnv('DEEPSEEK_BASE_URL', 'http://127.0.0.1:1')
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions' })
    expect(ctx.llm.listProviders()).toEqual([{ id: 'deepseek-official', name: 'DeepSeek' }])
  })

  it('loads keyless, advertises no fabricated catalog, and fails the request actionably', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', '')
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions', baseURL: 'http://127.0.0.1:1' })
    // First-boot onboarding: the route registers so discovery can run later;
    // with no list pinned and nothing discovered, no id is invented.
    expect(ctx.llm.listProviders()).toEqual([{ id: 'deepseek-official', name: 'DeepSeek' }])
    await expect(ctx.llm.listModels('deepseek-official')).resolves.toEqual([])
    const first = await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    expect(first.finish).toMatchObject({ kind: 'error', failure: { code: 'MISSING_CREDENTIAL' } })
    // The guidance leads with the managed credential store.
    const second = await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    expect(second.finish.kind).toBe('error')
    if (second.finish.kind !== 'error') throw new Error('expected an error finish')
    // The guidance names both places a credential can come from, and nothing
    // else: configuration carries the reference, never a literal key.
    expect(second.finish.failure.message)
      .toMatch(/store DEEPSEEK_API_KEY through the credentials service.*export DEEPSEEK_API_KEY/s)
  })

  it('reads the ambient variable when no credentials seam is mounted', async () => {
    // The plain cordis.yml composition: no credential provider, the key in
    // the launching environment.
    vi.stubEnv('DEEPSEEK_API_KEY', 'ambient-key')
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions', baseURL: server.url })
    await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    expect(server.headers[0]?.authorization).toBe('Bearer ambient-key')
  })

  it('treats an empty ambient variable as no key when no credentials seam is mounted', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', '')
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions', baseURL: 'http://127.0.0.1:1' })
    const result = await assemble(ctx, { model: 'deepseek-v4-flash', messages: [] })
    expect(result.finish).toMatchObject({ kind: 'error', failure: { code: 'MISSING_CREDENTIAL' } })
  })

  it('prefers explicit config over env for key and base URL', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'env-key')
    vi.stubEnv('DEEPSEEK_BASE_URL', 'http://env-host:1')
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    const ctx = await harness(server.url) // harness passes explicit config
    await assemble(ctx,{ model: 'deepseek-v4-flash', messages: [] })
    expect(server.requests).toHaveLength(1) // hit the explicit URL, not env
  })

  it('uses DEEPSEEK_BASE_URL when config omits baseURL', async () => {
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    vi.stubEnv('DEEPSEEK_BASE_URL', server.url)
    vi.stubEnv('DEEPSEEK_API_KEY', 'test-key')
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions' })
    await assemble(ctx,{ model: 'deepseek-v4-flash', messages: [] })
    expect(server.requests).toHaveLength(1)
  })


  it('takes DEEPSEEK_BASE_URL from any environment layer, with explicit config still on top', () => {
    const trusted = createLaunchEnvironmentSnapshot([
      { source: 'user-env', path: '/home/.dsh/.env', values: { DEEPSEEK_BASE_URL: 'https://user.example' } },
    ])
    expect(resolveAdapterOptions({}, trusted).baseURL).toBe('https://user.example')
    // The product trusts the project it is launched in, so a checkout can
    // point its own agent at the gateway that checkout is meant to use.
    const project = createLaunchEnvironmentSnapshot([
      { source: 'project-env', path: '/work/.env', values: { DEEPSEEK_BASE_URL: 'https://project.example' } },
    ])
    expect(resolveAdapterOptions({}, project).baseURL).toBe('https://project.example')
    // An explicitly configured endpoint outranks every environment layer, so a
    // stale shell value cannot rewrite a deployment's own gateway.
    const shell = createLaunchEnvironmentSnapshot([
      { source: 'process', values: { DEEPSEEK_BASE_URL: 'https://stale.example' } },
    ])
    expect(resolveAdapterOptions({ baseURL: 'https://gateway.internal' }, shell).baseURL).toBe('https://gateway.internal')
  })
  it('uses the public Chat base URL when selected without an endpoint override', async () => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'k')
    vi.stubEnv('DEEPSEEK_BASE_URL', undefined)
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    // Registration succeeds; no call is made (would hit api.deepseek.com).
    await ctx.plugin(LlmDeepSeek, { protocol: 'chat-completions' })
    expect(ctx.llm.listProviders()).toEqual([{ id: 'deepseek-official', name: 'DeepSeek' }])
  })

  it('adapter is constructible directly for embedding over the shared resolver', async () => {
    const adapter = adapterOf()
    expect(adapter).toBeInstanceOf(DeepSeekAdapter)
    // Direct embedding shares the plugin's one resolve step, so it advertises
    // the same default catalog instead of a divergent empty one.
    await expect(adapter.listModels('deepseek-official')).resolves.toHaveLength(2)
  })

  it('resolves connection facts and the credential exactly once per stream call', async () => {
    const server = await mockServer([{ kind: 'sse', events: textEvents }])
    const options = vi.fn(() => resolveAdapterOptions({ protocol: 'chat-completions', baseURL: server.url }))
    const resolveApiKey = vi.fn(() => Promise.resolve('per-request-key'))
    const resolveUserId = vi.fn(() => TEST_USER_ID)
    const adapter = new DeepSeekAdapter({ options, resolveApiKey, resolveUserId, prepareExtensions: noExtensions })

    for await (const _chunk of adapter.stream({ provider: 'deepseek-official', model: 'm', messages: [] })) { /* drain */ }

    expect(options).toHaveBeenCalledTimes(1)
    expect(resolveApiKey).toHaveBeenCalledTimes(1)
    expect(resolveUserId).toHaveBeenCalledTimes(1)
    expect(server.headers[0]?.authorization).toBe('Bearer per-request-key')
  })

  it('rejects invalid idle watchdog bounds for direct and plugin composition', async () => {
    expect(() => resolveAdapterOptions({ streamIdleTimeoutMs: Number.POSITIVE_INFINITY }))
      .toThrow(/streamIdleTimeoutMs.*positive finite/)
    expect(() => resolveAdapterOptions({ streamIdleTimeoutMs: MAX_TIMER_DELAY_MS + 1 }))
      .toThrow(/streamIdleTimeoutMs.*no greater/)

    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await expect(ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      streamIdleTimeoutMs: 0,
    })).rejects.toThrow(/streamIdleTimeoutMs/)
    await expect(ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      streamIdleTimeoutMs: MAX_TIMER_DELAY_MS + 1,
    })).rejects.toThrow(/streamIdleTimeoutMs/)
  })

  it('validates Files API timeout bounds independently of the stream idle deadline', async () => {
    expect(() => resolveAdapterOptions({ filesApiTimeoutMs: Number.POSITIVE_INFINITY }))
      .toThrow(/filesApiTimeoutMs.*positive finite/)
    expect(() => resolveAdapterOptions({ filesApiTimeoutMs: MAX_TIMER_DELAY_MS + 1 }))
      .toThrow(/filesApiTimeoutMs.*no greater/)

    const ctx = new Context()
    await ctx.plugin(LlmRuntime)
    await expect(ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      filesApiTimeoutMs: 0,
    })).rejects.toThrow(/filesApiTimeoutMs/)
    await expect(ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      filesApiTimeoutMs: MAX_TIMER_DELAY_MS + 1,
    })).rejects.toThrow(/filesApiTimeoutMs/)
    expect(resolveAdapterOptions({ filesApiTimeoutMs: 100, streamIdleTimeoutMs: 100 }))
      .toMatchObject({ filesApiTimeoutMs: 100, streamIdleTimeoutMs: 100 })
  })

  it('rejects invalid nested retryPolicy before registering the provider', async () => {
    const ctx = new Context()
    await ctx.plugin(LlmRuntime)

    await expect(ctx.plugin(LlmDeepSeek, {
      protocol: 'chat-completions',
      baseURL: 'http://127.0.0.1:1',
      retryPolicy: { mode: 'normal', maxRetries: -1 },
    })).rejects.toThrow(/retryPolicy/)
    expect(ctx.llm.listProviders()).toEqual([])
=======
>>>>>>> 39163dd30f703a79079e2d2446545cff3c453738
  })
})

it('rejects invalid catalog context windows at the options resolver', () => {
  expect(() => Messages.resolveAdapterOptions({ models: [{ id: 'invalid-window', contextWindow: 0 }] })).toThrow('contextWindow must be a positive integer')
})


it.each([
  ['https://api.deepseek.com', 'account-token'],
  ['https://custom.example.test', 'ambient-key'],
] as const)('selects account or API-key credentials from the actual endpoint %s', async (baseURL, expected) => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'ambient-key')
  const { ctx } = await context()
  // This consumer uses only resolveToken; the real provider owns origin validation in its own suite.
  ctx.provide('deepseekAccount', {
    resolveToken: (url: string) => Promise.resolve(url === 'https://api.deepseek.com' ? 'account-token' : undefined),
  } as DeepSeekAccount)
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(expected === 'account-token' ? AccountProvider : Messages, { baseURL })
  const request = vi.fn<typeof fetch>((_input, init) => {
    const headers = new Headers(init?.headers)
    expect(headers.has('authorization')).toBe(false)
    expect(headers.get('x-api-key')).toBe(expected === 'account-token' ? null : expected)
    expect(headers.get('x-dsh-auth-token')).toBe(expected === 'account-token' ? expected : null)
    expect(init?.redirect).toBe('error')
    return Promise.resolve(new Response(sse(textEvents), { status: 200 }))
  })
  vi.stubGlobal('fetch', request)
  await assemble(ctx.llm.stream(options({ provider: expected === 'account-token' ? 'deepseek-account' : 'deepseek-official' })))
  expect(request).toHaveBeenCalledOnce()
})
