/**
 * Where this bundle keeps state, resolved once.
 *
 * Several seats store files beside the profile: the MCP manager's OAuth store,
 * the usage cache, and the MCP approval audit. A second copy of the
 * `$DSH_HOME` rule drifts the moment the product changes how it reads that
 * variable, so every seat imports the rule from here.
 *
 * @module dsh-session-map/dsh-home
 */
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

/**
 * Resolve `$DSH_HOME` the way the product does: a set, non-blank override wins
 * over `<home>/.dsh`; both forms come back absolute.
 * @param env - environment to read.
 * @param home - OS home directory.
 * @returns absolute DSH home.
 */
export function resolveDshHome(
  env: Readonly<Record<string, string | undefined>> = process.env,
  home: string = homedir(),
): string {
  const override = typeof env.DSH_HOME === 'string' ? env.DSH_HOME.trim() : ''
  return override === '' ? resolve(join(home, '.dsh')) : resolve(override)
}

/** This plugin's own state directory under one DSH home. */
export function sessionMapStateDir(dshHome: string): string {
  return join(dshHome, 'session-map')
}

/** Directory holding the MCP approval audit trail, one file per session. */
export function approvalAuditDir(dshHome: string): string {
  return join(sessionMapStateDir(dshHome), 'approvals')
}
