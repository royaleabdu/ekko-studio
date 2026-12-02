import { existsSync } from 'fs'

export function isDockerContainer(): boolean {
  return existsSync('/.dockerenv') || process.env.container === 'docker'
}

/**
 * Periodic agent/plugin update checks shell out to `npm`/CLIs. On a single-threaded
 * server those subprocess calls (and their synchronous variants) can stall the event
 * loop for the subprocess duration — which in a container without fast network can be
 * tens of seconds, freezing all HTTP. Default to disabled inside Docker; operators can
 * re-enable with HERMES_WEB_UI_DISABLE_UPDATE_CHECKS=0.
 */
export function updateChecksDisabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = String(env.HERMES_WEB_UI_DISABLE_UPDATE_CHECKS ?? '').trim().toLowerCase()
  if (['1', 'true', 'yes', 'on'].includes(raw)) return true
  if (['0', 'false', 'no', 'off'].includes(raw)) return false
  return isDockerContainer()
}
