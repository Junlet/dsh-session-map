import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { deleteSession } from './host-delete'

const SESSION_ID = 'session-12345678-1234-1234-1234-123456789abc'
const SESSION_DIRECTORY = 'session-12345678-1234-1234-1234-123456789abc'
const temporaryDirectories: string[] = []

/**
 * Build a Host context whose controller and persistence answer for one Session.
 * @param options - the refusal state and the DSH home to use.
 * @returns the fake context and the artifact paths.
 */
async function fixture(options: {
  readonly running?: boolean
  readonly attached?: boolean
  readonly home?: string
} = {}): Promise<{
  readonly ctx: Context
  readonly home: string
  readonly artifact: string
  readonly cache: string
}> {
  const home = options.home ?? await mkdtemp(join(tmpdir(), 'dsh-delete-'))
  if (options.home === undefined) temporaryDirectories.push(home)
  const directory = join(home, 'sessions', 'project', SESSION_DIRECTORY)
  await mkdir(directory, { recursive: true })
  const artifact = join(directory, 'session.v4.jsonl.zstd')
  await writeFile(artifact, 'conversation')
  const cache = join(home, 'storages', 'session_projcache', 'sessions', SESSION_ID + '.json')
  await mkdir(join(cache, '..'), { recursive: true })
  await writeFile(cache, '{"title":"temporary"}')
  const ctx = {
    get(name: string): unknown {
      if (name === 'sessionController') {
        return {
          async list(): Promise<unknown> {
            return {
              items: [{
                sessionId: SESSION_ID,
                running: options.running === true,
                agentAvailable: options.attached === true,
                blank: false,
              }],
            }
          },
        }
      }
      if (name === 'sessionPersistence') {
        return {
          async stat(): Promise<unknown> {
            return { location: { kind: 'jsonl', path: artifact } }
          },
        }
      }
      return undefined
    },
    dshHomePath: (...segments: string[]): string => join(home, ...segments),
  } as unknown as Context
  return { ctx, home, artifact, cache }
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

describe('deleteSession', () => {
  it('removes the artifact directory and the projection cache', async () => {
    const { ctx, artifact, cache } = await fixture()
    const result = await deleteSession(ctx, SESSION_ID)
    expect(result.status).toBe(200)
    expect(result.body.ok).toBe(true)
    await expect(stat(artifact)).rejects.toThrow()
    await expect(stat(cache)).rejects.toThrow()
  })

  it('keeps a running Session untouched', async () => {
    const { ctx, artifact } = await fixture({ running: true })
    const result = await deleteSession(ctx, SESSION_ID)
    expect(result.status).toBe(409)
    expect(result.body).toMatchObject({ ok: false, error: { code: 'running' } })
    await expect(stat(artifact)).resolves.toBeDefined()
  })

  it('keeps an attached Session untouched', async () => {
    const { ctx, artifact } = await fixture({ attached: true })
    const result = await deleteSession(ctx, SESSION_ID)
    expect(result.status).toBe(409)
    expect(result.body).toMatchObject({ ok: false, error: { code: 'attached' } })
    await expect(stat(artifact)).resolves.toBeDefined()
  })
})
