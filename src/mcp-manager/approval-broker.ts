/**
 * Host-side queue of MCP tool calls waiting for a human answer.
 *
 * The product's approval service rejects every ask when the session policy is
 * `'never'` (the Full access preset), which is exactly when a tool whose own
 * permission is 「问我」 should still stop. So the permission gate asks here
 * instead: `tools/pre-execute` waits for one browser decision, and the browser
 * polls this queue through the manager's same-origin routes.
 *
 * A request that nobody answers settles as `'deny'` after
 * {@link MCP_APPROVAL_TIMEOUT_MS}. Aborting the tool call settles it the same
 * way, so a cancelled turn never leaves a ghost card behind.
 *
 * @module dsh-session-map/mcp-manager/approval-broker
 */
import { randomUUID } from 'node:crypto'
import {
  isObject,
  type McpApprovalDecision,
  type McpApprovalField,
  type McpPendingApproval,
} from './model'

/** How long a pending approval waits for the browser before denying. */
export const MCP_APPROVAL_TIMEOUT_MS = 300_000

/** Argument rows the card shows before falling back to the raw block. */
const MAX_FIELDS = 6

/** Longest single argument value sent to the card. */
const MAX_FIELD_CHARS = 180

/** Longest raw argument document sent to the card. */
const MAX_RAW_CHARS = 4_000

/** One pending request plus its settlement handle. */
interface PendingEntry {
  readonly view: McpPendingApproval
  settle(decision: McpApprovalDecision): void
}

/** Requests currently waiting for an answer, keyed by id. */
const PENDING = new Map<string, PendingEntry>()

/** One call the gate wants a human to decide. */
export interface ApprovalRequestInput {
  /** Session the call belongs to; a call without one fails closed. */
  readonly sessionId: string | undefined
  readonly server: string
  readonly tool: string
  readonly toolName: string
  readonly arguments: unknown
  readonly signal?: AbortSignal | undefined
}

/**
 * Ask the browser for one decision.
 * @param input - call identity, arguments and cancellation.
 * @returns the decision; denial is also the timeout and abort outcome.
 */
export function requestToolApproval(input: ApprovalRequestInput): Promise<McpApprovalDecision> {
  const sessionId = input.sessionId
  if (sessionId === undefined || sessionId === '') return Promise.resolve('deny')

  const id = randomUUID()
  const { fields, raw } = summarizeArguments(input.arguments)

  return new Promise<McpApprovalDecision>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const onAbort = (): void => { settle('deny') }
    let settled = false

    const settle = (decision: McpApprovalDecision): void => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      input.signal?.removeEventListener('abort', onAbort)
      PENDING.delete(id)
      resolve(decision)
    }

    timer = setTimeout(() => { settle('deny') }, MCP_APPROVAL_TIMEOUT_MS)
    timer.unref?.()
    if (input.signal !== undefined) {
      if (input.signal.aborted) {
        settle('deny')
        return
      }
      input.signal.addEventListener('abort', onAbort, { once: true })
    }

    PENDING.set(id, {
      view: {
        id,
        sessionId,
        server: input.server,
        tool: input.tool,
        toolName: input.toolName,
        fields,
        raw,
        createdAt: new Date().toISOString(),
      },
      settle,
    })
  })
}

/**
 * List pending requests, oldest first.
 * @param sessionId - optional session filter.
 */
export function listPendingApprovals(sessionId?: string): McpPendingApproval[] {
  const out: McpPendingApproval[] = []
  for (const entry of PENDING.values()) {
    if (sessionId !== undefined && entry.view.sessionId !== sessionId) continue
    out.push(entry.view)
  }
  return out.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/**
 * Answer one pending request.
 * @param id - request id.
 * @param decision - the human's answer.
 * @returns whether a live request consumed the answer.
 */
export function answerPendingApproval(id: string, decision: McpApprovalDecision): boolean {
  const entry = PENDING.get(id)
  if (entry === undefined) return false
  entry.settle(decision)
  return true
}

/** Settle every request as denied; used when the Host tears down or in tests. */
export function clearPendingApprovals(): void {
  for (const entry of [...PENDING.values()]) entry.settle('deny')
}

/**
 * Render lossless call arguments as compact rows plus a truncated document.
 * @param value - parsed tool arguments.
 */
function summarizeArguments(value: unknown): {
  readonly fields: readonly McpApprovalField[]
  readonly raw: string
} {
  const raw = truncate(safeJson(value), MAX_RAW_CHARS)
  const fields: McpApprovalField[] = []
  if (isObject(value)) {
    for (const [key, item] of Object.entries(value).slice(0, MAX_FIELDS)) {
      const text = typeof item === 'string' ? item : safeJson(item)
      fields.push({ key, value: truncate(text, MAX_FIELD_CHARS) })
    }
  }
  return { fields, raw }
}

/**
 * JSON-stringify without throwing on a value JSON cannot carry.
 * @param value - any argument value.
 */
function safeJson(value: unknown): string {
  try {
    const text = JSON.stringify(value, null, 2)
    return text === undefined ? String(value) : text
  } catch {
    return String(value)
  }
}

/**
 * Cut a long value at a readable boundary.
 * @param text - source text.
 * @param max - maximum characters.
 */
function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`
}
