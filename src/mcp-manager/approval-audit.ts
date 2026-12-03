/**
 * Durable, log-only records of MCP approval decisions.
 *
 * These events never enter the model transcript. They make a session replay
 * explain who approved what, which option they chose, and whether a permission
 * change was persisted; without them a session log only shows a tool call and
 * its result.
 *
 * @module dsh-session-map/mcp-manager/approval-audit
 */
import type { ToolPermission } from './model'

/** Terminal outcomes recorded for one request. */
export type McpApprovalAuditOutcome =
  | 'allow'
  | 'deny'
  | 'always'
  | 'timeout'
  | 'cancel'
  | 'unavailable'

/** One request that reached the browser queue. */
export interface McpApprovalAskedEvent {
  /** Request identity shared with the decided event. */
  readonly id: string
  readonly server: string
  readonly tool: string
  readonly toolName: string
  /** Correlated tool call, when the caller supplied one. */
  readonly callId?: string
  /** Argument names only; values never enter the log. */
  readonly argKeys: readonly string[]
  /** ISO timestamp. */
  readonly at: string
}

/** How one request ended. */
export interface McpApprovalDecidedEvent {
  readonly id: string
  readonly outcome: McpApprovalAuditOutcome
  /** Whether an `always` answer successfully rewrote the policy file. */
  readonly policyWritten: boolean
  /** ISO timestamp. */
  readonly at: string
}

/** One persisted MCP tool permission change. */
export interface McpToolPolicyChangedEvent {
  readonly server: string
  readonly tool: string
  readonly from: ToolPermission
  readonly to: ToolPermission
  /** Approval that caused the change, when it came from a card. */
  readonly approvalId?: string
  /** ISO timestamp. */
  readonly at: string
}

declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    /** Log-only: an MCP call started waiting for the browser card. */
    'mcp/approval-asked': McpApprovalAskedEvent
    /** Log-only: the card's terminal outcome. */
    'mcp/approval-decided': McpApprovalDecidedEvent
    /** Log-only: a tool permission was persisted. */
    'mcp/tool-policy-changed': McpToolPolicyChangedEvent
  }
}

/** Structural session face; the real Session satisfies it. */
export interface AuditSessionLike {
  append(type: string, data: unknown): unknown
}

/** Stable facts shared by every event of one request. */
export interface ApprovalAuditContext {
  readonly server: string
  readonly tool: string
  readonly toolName: string
  readonly callId?: string
  readonly argKeys: readonly string[]
}

/** Typed writer for the three audit events. */
export interface ApprovalAudit {
  /** Append the asked event; a throw must fail the request closed. */
  asked(id: string, at: string): void
  /** Append the decided event. */
  decided(id: string, outcome: McpApprovalAuditOutcome, policyWritten: boolean, at: string): void
  /** Append a persisted policy change. */
  policyChanged(change: {
    readonly from: ToolPermission
    readonly to: ToolPermission
    readonly approvalId?: string
    readonly at: string
  }): void
}

/**
 * Bind audit writers to one session.
 * @param session - the requesting call's session, when it has one.
 * @param context - request identity shared by the events.
 * @returns writers, or undefined without a session.
 */
export function createApprovalAudit(
  session: AuditSessionLike | undefined,
  context: ApprovalAuditContext,
): ApprovalAudit | undefined {
  if (session === undefined) return undefined
  return {
    asked(id, at) {
      session.append('mcp/approval-asked', {
        id,
        server: context.server,
        tool: context.tool,
        toolName: context.toolName,
        ...context.callId === undefined ? {} : { callId: context.callId },
        argKeys: context.argKeys,
        at,
      })
    },
    decided(id, outcome, policyWritten, at) {
      session.append('mcp/approval-decided', { id, outcome, policyWritten, at })
    },
    policyChanged(change) {
      session.append('mcp/tool-policy-changed', {
        server: context.server,
        tool: context.tool,
        from: change.from,
        to: change.to,
        ...change.approvalId === undefined ? {} : { approvalId: change.approvalId },
        at: change.at,
      })
    },
  }
}

/** Argument names for the audit trail; never the values. */
export function argumentKeys(value: unknown): string[] {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return []
  return Object.keys(value)
}
