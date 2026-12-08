/**
 * Host half of permanent Session deletion.
 *
 * "Permanent" is implemented as a move into `DSH_HOME/session-trash`: the JSONL
 * artifact and its projection cache are kept verbatim under a per-delete entry,
 * so an accidental deletion stays recoverable. The trash directory is not
 * scanned by the Session list, so a trashed Session disappears immediately.
 * One restore route moves the entry back to its recorded original path.
 *
 * @module dsh-session-map/session-map/host-delete
 */
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { errorMessage } from '../git-workspace/git'
import {
  isTrustedRequest,
  readJsonBody,
  sendJson,
  type RouteRequest,
  type RouteResponse,
  type WebServerService,
} from '../git-workspace/host-http'
import {
  SESSION_DELETE_ROUTE,
  type SessionDeleteEnvelope,
  type SessionTrashEntry,
  type SessionTrashList,
} from './delete'

/** Structural view of the context's untyped service lookup. */
interface ServiceLocator {
  get(name: string): unknown
}

/** One Session summary as the controller lists it. */
interface SessionSummary {
  readonly sessionId: string
  readonly running: boolean
  readonly agentAvailable: boolean
  readonly blank: boolean
}

/** The controller's list answer. */
interface SessionListValue {
  readonly items: readonly SessionSummary[]
}

/** The Host Session controller face this route needs. */
interface SessionControllerService {
  list(request: Record<string, never>, signal: AbortSignal): Promise<SessionListValue>
}

/** One materialized persistence snapshot. */
interface PersistenceSnapshot {
  readonly location?: { readonly path: string } | undefined
}

/** The persistence service this route reads before deleting. */
interface SessionPersistenceService {
  stat(sessionId: string, options?: { readonly signal?: AbortSignal }): Promise<PersistenceSnapshot | undefined>
}

/** Contexts may carry the resolved DSH home as a path helper. */
interface HomeAwareContext {
  dshHomePath?: (...segments: string[]) => string
}

/** Accepted Session id shape; rejects separators and any traversal. */
const SESSION_ID = /^session-[0-9A-Za-z-]{8,}$/

/** Accepted trash entry id: `<sessionId>.<epochMillis>`. */
const TRASH_ID = /^session-[0-9A-Za-z-]{8,}\.[0-9]{10,16}$/

/** Trash directory under DSH_HOME. */
const TRASH_DIR = 'session-trash'

/** The metadata one trash entry records so a restore can put it back. */
interface TrashMeta {
  readonly sessionId: string
  readonly trashId: string
  readonly deletedAt: number
  readonly originalPath: string
  readonly kind: 'dir' | 'file'
}

/**
 * Read one optional service through the context's untyped lookup.
 * @param ctx - Host context.
 * @param name - service key.
 * @returns the service, or undefined when absent.
 */
function lookup<T>(ctx: Context, name: string): T | undefined {
  const found = (ctx as unknown as ServiceLocator).get(name)
  return found === undefined ? undefined : found as T
}

/**
 * Resolve the DSH home without depending on a package that may not be present.
 * @param ctx - Host context.
 * @returns a helper joining segments under the DSH home.
 */
function homePath(ctx: Context): (...segments: string[]) => string {
  const candidate = (ctx as unknown as HomeAwareContext).dshHomePath
  if (typeof candidate === 'function') return candidate
  const configured = process.env.DSH_HOME
  const root = typeof configured === 'string' && configured.trim() !== ''
    ? resolve(configured.trim())
    : join(homedir(), '.dsh')
  return (...segments: string[]) => join(root, ...segments)
}

/** The trash root path. */
function trashRoot(ctx: Context): string {
  return homePath(ctx)(TRASH_DIR)
}

/** Whether one path exists. */
async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

/** The projection-cache file for one Session. */
function projectionCacheFile(ctx: Context, sessionId: string): string {
  return join(homePath(ctx)('storages', 'session_projcache', 'sessions'), sessionId + '.json')
}

/**
 * Resolve the materialized artifact path and its kind. JSONL stores a Session
 * in a `session-<id>` directory; an older flat layout stores one file.
 * @param snapshot - persistence metadata with the artifact location.
 * @returns the path and kind.
 */
function artifactOf(snapshot: PersistenceSnapshot): { path: string; kind: 'dir' | 'file' } {
  const artifact = snapshot.location?.path
  if (typeof artifact !== 'string' || artifact === '') throw new Error('无法识别会话文件位置')
  const directory = dirname(artifact)
  const directoryName = basename(directory)
  const artifactName = basename(artifact)
  if (directoryName.startsWith('session-')) return { path: directory, kind: 'dir' }
  if (artifactName.startsWith('session-')) return { path: artifact, kind: 'file' }
  // Refuse an unexpected location rather than moving an unrelated directory.
  throw new Error('无法识别会话文件位置')
}

/**
 * Move one Session's artifact and projection cache into the trash.
 * @param ctx - Host context.
 * @param sessionId - the Session being deleted.
 * @param snapshot - persistence metadata with the artifact location.
 * @returns the trash entry id.
 */
async function moveToTrash(ctx: Context, sessionId: string, snapshot: PersistenceSnapshot): Promise<string> {
  const artifact = artifactOf(snapshot)
  const deletedAt = Date.now()
  const trashId = `${sessionId}.${deletedAt}`
  const entry = join(trashRoot(ctx), trashId)
  await mkdir(entry, { recursive: true })
  const stored = join(entry, artifact.kind === 'dir' ? 'session' : 'session.jsonl')
  await rename(artifact.path, stored)
  try {
    await rename(projectionCacheFile(ctx, sessionId), join(entry, 'projcache.json'))
  } catch {
    // A Session that never checkpointed a projection has no cache to keep.
  }
  const meta: TrashMeta = { sessionId, trashId, deletedAt, originalPath: artifact.path, kind: artifact.kind }
  await writeFile(join(entry, 'meta.json'), JSON.stringify(meta), 'utf8')
  return trashId
}

/**
 * Read one trash entry's metadata.
 * @param ctx - Host context.
 * @param trashId - the entry id.
 * @returns its metadata.
 */
async function readTrashMeta(ctx: Context, trashId: string): Promise<TrashMeta> {
  const raw = await readFile(join(trashRoot(ctx), trashId, 'meta.json'), 'utf8')
  const parsed: unknown = JSON.parse(raw)
  if (typeof parsed !== 'object' || parsed === null) throw new Error('回收站条目已损坏')
  const record = parsed as { readonly sessionId?: unknown; readonly originalPath?: unknown }
  if (typeof record.sessionId !== 'string' || record.sessionId === '') throw new Error('回收站条目缺少会话 id')
  if (typeof record.originalPath !== 'string' || record.originalPath === '') throw new Error('回收站条目缺少原路径')
  return {
    sessionId: record.sessionId,
    trashId,
    deletedAt: Number((parsed as { readonly deletedAt?: unknown }).deletedAt) || 0,
    originalPath: record.originalPath,
    kind: (parsed as { readonly kind?: unknown }).kind === 'file' ? 'file' : 'dir',
  }
}

/**
 * Move one trash entry back to its recorded original path.
 * @param ctx - Host context.
 * @param trashId - the entry id.
 * @returns the restore envelope.
 */
async function restoreFromTrash(
  ctx: Context,
  trashId: string,
): Promise<{ status: number; body: SessionDeleteEnvelope }> {
  if (!TRASH_ID.test(trashId)) {
    return { status: 400, body: { ok: false, error: { code: 'bad-request', message: 'trashId is not a trash entry id' } } }
  }
  let meta: TrashMeta
  try {
    meta = await readTrashMeta(ctx, trashId)
  } catch (error: unknown) {
    return { status: 404, body: { ok: false, error: { code: 'not-found', message: errorMessage(error) } } }
  }
  if (await pathExists(meta.originalPath)) {
    return {
      status: 409,
      body: { ok: false, error: { code: 'exists', message: '原位置已有同名会话，未覆盖' } },
    }
  }
  const entry = join(trashRoot(ctx), trashId)
  try {
    await mkdir(dirname(meta.originalPath), { recursive: true })
    await rename(join(entry, meta.kind === 'dir' ? 'session' : 'session.jsonl'), meta.originalPath)
    const cache = join(entry, 'projcache.json')
    if (await pathExists(cache)) {
      await mkdir(dirname(projectionCacheFile(ctx, meta.sessionId)), { recursive: true })
      await rename(cache, projectionCacheFile(ctx, meta.sessionId))
    }
    await rm(entry, { recursive: true, force: true })
    return { status: 200, body: { ok: true } }
  } catch (error: unknown) {
    return { status: 500, body: { ok: false, error: { code: 'internal', message: errorMessage(error) } } }
  }
}

/**
 * List recoverable trash entries, newest first.
 * @param ctx - Host context.
 * @returns the envelope the settings page reads.
 */
async function listTrash(ctx: Context): Promise<SessionTrashList> {
  let names: string[] = []
  try {
    names = await readdir(trashRoot(ctx))
  } catch {
    return { ok: true, items: [] }
  }
  const items: SessionTrashEntry[] = []
  for (const name of names) {
    if (!TRASH_ID.test(name)) continue
    try {
      const meta = await readTrashMeta(ctx, name)
      items.push({ trashId: name, sessionId: meta.sessionId, deletedAt: meta.deletedAt })
    } catch {
      // A partially written entry is not recoverable; leave it out of the list.
    }
  }
  items.sort((left, right) => right.deletedAt - left.deletedAt)
  return { ok: true, items }
}

/**
 * Permanently delete one Session after checking it is neither running nor
 * attached. The route answers a stable envelope so the canvas can retry an
 * attached Session after the conversation view releases it.
 * @param ctx - Host context.
 * @param sessionId - the Session to delete.
 * @returns the envelope to send back.
 */
export async function deleteSession(
  ctx: Context,
  sessionId: string,
): Promise<{ status: number; body: SessionDeleteEnvelope }> {
  const controller = lookup<SessionControllerService>(ctx, 'sessionController')
  if (controller === undefined) {
    return { status: 503, body: { ok: false, error: { code: 'internal', message: '会话控制器不可用' } } }
  }
  let summary: SessionSummary | undefined
  try {
    const list = await controller.list({}, new AbortController().signal)
    summary = list.items.find(item => item.sessionId === sessionId)
  } catch (error: unknown) {
    return { status: 500, body: { ok: false, error: { code: 'internal', message: errorMessage(error) } } }
  }
  if (summary?.running === true) {
    return { status: 409, body: { ok: false, error: { code: 'running', message: '会话正在运行，停止后才能彻底删除' } } }
  }
  if (summary?.agentAvailable === true) {
    return { status: 409, body: { ok: false, error: { code: 'attached', message: '会话仍在会话区保持打开，请切换离开后再试' } } }
  }

  const persistence = lookup<SessionPersistenceService>(ctx, 'sessionPersistence')
  if (persistence === undefined) {
    return { status: 503, body: { ok: false, error: { code: 'internal', message: '会话持久化服务不可用' } } }
  }
  let snapshot: PersistenceSnapshot | undefined
  try {
    snapshot = await persistence.stat(sessionId, { signal: new AbortController().signal })
  } catch (error: unknown) {
    return { status: 500, body: { ok: false, error: { code: 'internal', message: errorMessage(error) } } }
  }
  if (snapshot === undefined || snapshot.location === undefined) {
    return {
      status: 409,
      body: { ok: false, error: { code: 'not-persisted', message: '该会话还没有写入本地存储，无法删除' } },
    }
  }

  try {
    const trashId = await moveToTrash(ctx, sessionId, snapshot)
    return { status: 200, body: { ok: true, trashId } }
  } catch (error: unknown) {
    return { status: 500, body: { ok: false, error: { code: 'internal', message: errorMessage(error) } } }
  }
}

/**
 * Install the permanent-delete command, the trash listing, and the restore
 * command.
 * @param ctx - plugin context carrying the web server.
 */
export function installSessionDeleteHost(ctx: Context): void {
  const webServer = lookup<WebServerService>(ctx, 'webServer')
  if (webServer === undefined) return

  const handler = async (request: RouteRequest, response: RouteResponse): Promise<void> => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    const method = (request.method ?? 'GET').toUpperCase()
    const path = url.pathname
    const isSession = path === `${SESSION_DELETE_ROUTE}/session`
    const isTrash = path === `${SESSION_DELETE_ROUTE}/trash`
    const isRestore = path === `${SESSION_DELETE_ROUTE}/restore`
    if (!isSession && !isTrash && !isRestore) {
      sendJson(response, 404, {
        ok: false,
        error: { code: 'not-found', message: `unknown endpoint: ${method} ${path}` },
      })
      return
    }
    if (isSession && method !== 'POST') {
      sendJson(response, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use POST' } })
      return
    }
    if (isTrash && method !== 'GET') {
      sendJson(response, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use GET' } })
      return
    }
    if (isRestore && method !== 'POST') {
      sendJson(response, 405, { ok: false, error: { code: 'method-not-allowed', message: 'use POST' } })
      return
    }
    if (!isTrustedRequest(request)) {
      sendJson(response, 403, {
        ok: false,
        error: { code: 'forbidden', message: 'this command is only available to the local app' },
      })
      return
    }

    if (isTrash) {
      sendJson(response, 200, await listTrash(ctx))
      return
    }

    const body = await readJsonBody(request, 4096)
    if (!body.ok) {
      sendJson(response, body.status, { ok: false, error: { code: 'bad-request', message: body.message } })
      return
    }
    const value = body.value as { readonly sessionId?: unknown; readonly trashId?: unknown } | null
    if (isSession) {
      const sessionId = value?.sessionId
      if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) {
        sendJson(response, 400, {
          ok: false,
          error: { code: 'bad-request', message: 'sessionId is not a Session id' },
        })
        return
      }
      const result = await deleteSession(ctx, sessionId)
      sendJson(response, result.status, result.body)
      return
    }
    const trashId = value?.trashId
    if (typeof trashId !== 'string') {
      sendJson(response, 400, { ok: false, error: { code: 'bad-request', message: 'trashId is missing' } })
      return
    }
    const result = await restoreFromTrash(ctx, trashId)
    sendJson(response, result.status, result.body)
  }

  ctx.effect(
    () => webServer.register({ kind: 'prefix', path: SESSION_DELETE_ROUTE, handler }),
    'session-map: permanent delete route',
  )
}
