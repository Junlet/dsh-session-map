import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  appendApprovalAuditRecord,
  auditFileName,
  auditFilePath,
  createApprovalAudit,
  readApprovalAudit,
  type ApprovalAuditTarget,
} from './approval-audit'

/** One throwaway audit directory per test. */
const roots: string[] = []

async function auditRoot(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-mcp-audit-'))
  roots.push(dir)
  return dir
}

afterEach(async () => {
  for (const dir of roots.splice(0)) await rm(dir, { recursive: true, force: true })
})

const CONTEXT = {
  server: 'srv',
  tool: 'b',
  toolName: 'mcp__srv__b',
  callId: 'call-1',
  argKeys: ['command'],
} as const

describe('approval audit store', () => {
  it('writes the three record kinds and reads them back in order', async () => {
    const root = await auditRoot()
    const target: ApprovalAuditTarget = { dir: join(root, 'approvals'), sessionId: 'session-1' }
    const audit = createApprovalAudit(target, CONTEXT)
    audit?.asked('approval-1', '2026-12-04T00:00:00.000Z')
    audit?.decided('approval-1', 'always', true, '2026-12-04T00:00:01.000Z')
    audit?.policyChanged({
      from: 'ask',
      to: 'allow',
      approvalId: 'approval-1',
      at: '2026-12-04T00:00:02.000Z',
    })

    const records = readApprovalAudit(target.dir, target.sessionId)
    expect(records.map(record => record.kind)).toEqual(['asked', 'decided', 'policy-changed'])
    expect(records[0]).toMatchObject({
      v: 1,
      kind: 'asked',
      sessionId: 'session-1',
      id: 'approval-1',
      server: 'srv',
      tool: 'b',
      toolName: 'mcp__srv__b',
      callId: 'call-1',
      argKeys: ['command'],
    })
    expect(records[1]).toMatchObject({ kind: 'decided', outcome: 'always', policyWritten: true })
    expect(records[2]).toMatchObject({ kind: 'policy-changed', from: 'ask', to: 'allow' })
  })

  it('creates the directory on first write and returns no records before that', async () => {
    const root = await auditRoot()
    const dir = join(root, 'nested', 'approvals')
    expect(readApprovalAudit(dir, 'session-2')).toEqual([])

    appendApprovalAuditRecord({ dir, sessionId: 'session-2' }, {
      v: 1,
      kind: 'decided',
      sessionId: 'session-2',
      at: '2026-12-04T00:00:00.000Z',
      id: 'approval-2',
      outcome: 'deny',
      policyWritten: false,
    })
    expect(readApprovalAudit(dir, 'session-2')).toHaveLength(1)
  })

  it('skips a torn tail and records from another format version', async () => {
    const root = await auditRoot()
    const dir = join(root, 'approvals')
    const file = auditFilePath(dir, 'session-3')
    await appendApprovalAuditRecord({ dir, sessionId: 'session-3' }, {
      v: 1,
      kind: 'asked',
      sessionId: 'session-3',
      at: '2026-12-04T00:00:00.000Z',
      id: 'approval-3',
      server: 'srv',
      tool: 'b',
      toolName: 'mcp__srv__b',
      argKeys: [],
    })
    await writeFile(file, `${await readFile(file, 'utf8')}{"v":9,"kind":"future"}\n{"torn`)

    const records = readApprovalAudit(dir, 'session-3')
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ kind: 'asked', id: 'approval-3' })
  })

  it('keeps a session id from escaping the audit directory', async () => {
    expect(auditFileName('../../etc/passwd')).toBe('_.._etc_passwd.jsonl')
    expect(auditFileName('session-abc')).toBe('session-abc.jsonl')
    expect(auditFileName('')).toBe('session.jsonl')
    expect(auditFileName('a'.repeat(400)).length).toBeLessThanOrEqual(126)
    expect(auditFileName('...')).toBe('session.jsonl')
  })

  it('passes every record through the sink and propagates its throw', async () => {
    const written: string[] = []
    const target: ApprovalAuditTarget = { dir: '/nonexistent', sessionId: 'session-4' }
    const audit = createApprovalAudit(target, CONTEXT, (_target, record) => {
      written.push(record.kind)
    })
    audit?.asked('approval-4', '2026-12-04T00:00:00.000Z')
    expect(written).toEqual(['asked'])

    const failing = createApprovalAudit(target, CONTEXT, () => {
      throw new Error('disk full')
    })
    expect(() => failing?.asked('approval-4', '2026-12-04T00:00:00.000Z')).toThrow('disk full')
  })

  it('binds no writers when the call has no session', () => {
    expect(createApprovalAudit(undefined, CONTEXT)).toBeUndefined()
  })
})
