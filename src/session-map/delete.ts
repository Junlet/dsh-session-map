/**
 * Shared contract for the permanent-delete handshake.
 *
 * The browser cannot remove durable Session logs, so it posts one Session id to
 * a same-origin Host route. The route refuses running or still-attached
 * Sessions, deletes the JSONL artifact and the projection cache, and answers
 * with a small envelope the canvas can act on.
 *
 * @module dsh-session-map/session-map/delete
 */

/** Same-origin Host route family used by the permanent-delete action. */
export const SESSION_DELETE_ROUTE = '/plugin-session-map-delete'

/** Successful permanent deletion. The artifact moved into the trash. */
export interface SessionDeleteSuccess {
  readonly ok: true
  /** Id of the trash entry the Session was moved to. */
  readonly trashId?: string
}

/** One recoverable entry in the Session trash. */
export interface SessionTrashEntry {
  readonly trashId: string
  readonly sessionId: string
  readonly deletedAt: number
}

/** The trash listing answer. */
export interface SessionTrashList {
  readonly ok: true
  readonly items: readonly SessionTrashEntry[]
}

/** Refused permanent deletion with a stable code for the canvas. */
export interface SessionDeleteFailure {
  readonly ok: false
  readonly error: {
    readonly code: 'bad-request' | 'not-found' | 'running' | 'attached' | 'not-persisted' | 'internal' | 'exists'
    readonly message: string
  }
}

/** Body of the permanent-delete route. */
export type SessionDeleteEnvelope = SessionDeleteSuccess | SessionDeleteFailure

/** Error thrown by {@link requestSessionDelete} with the Host's stable code. */
export class SessionDeleteError extends Error {
  /** Stable refusal code from the Host envelope. */
  readonly code: SessionDeleteFailure['error']['code']

  /**
   * @param code - stable refusal code.
   * @param message - human-readable refusal.
   */
  constructor(code: SessionDeleteFailure['error']['code'], message: string) {
    super(message)
    this.name = 'SessionDeleteError'
    this.code = code
  }
}

/**
 * Ask the Host to permanently delete one Session and its local conversation.
 * @param sessionId - the Session to delete.
 * @throws {SessionDeleteError} when the Host refuses or the request fails.
 */
export async function requestSessionDelete(sessionId: string): Promise<void> {
  let response: Response
  try {
    response = await fetch(`${SESSION_DELETE_ROUTE}/session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    })
  } catch (cause: unknown) {
    throw new SessionDeleteError('internal', '无法连接本地删除接口：' + errorText(cause))
  }
  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new SessionDeleteError('internal', '删除接口返回了无法解析的响应')
  }
  if (
    typeof body !== 'object' || body === null
    || (body as { ok?: unknown }).ok !== true
  ) {
    const error = (body as { error?: { code?: unknown; message?: unknown } } | null)?.error
    const code = typeof error?.code === 'string'
      ? error.code as SessionDeleteFailure['error']['code']
      : 'internal'
    const message = typeof error?.message === 'string' ? error.message : '彻底删除失败'
    throw new SessionDeleteError(code, message)
  }
}

/**
 * Format one unknown rejection.
 * @param cause - the rejection reason.
 * @returns readable text.
 */
function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
