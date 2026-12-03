import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { bundledNode, webUiHome, webuiDir } from './paths'

const DEFAULT_USERNAME = 'admin'
const EXEC_MAX_BUFFER = 1024 * 1024

function resolveNodeForWebUiCli(): string {
  try {
    const node = bundledNode()
    if (existsSync(node)) return node
  } catch {
    /* fall back to the current executable */
  }
  return process.execPath
}

function webUiCliScriptPath(): string {
  return join(webuiDir(), 'bin', 'hermes-web-ui.mjs')
}

async function runWebUiCliCommand(command: string): Promise<string> {
  const node = resolveNodeForWebUiCli()
  const script = webUiCliScriptPath()
  const home = webUiHome()

  return new Promise<string>((resolve, reject) => {
    execFile(node, [script, command], {
      cwd: webuiDir(),
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        HERMES_WEB_UI_HOME: home,
        HERMES_WEBUI_STATE_DIR: home,
      },
      maxBuffer: EXEC_MAX_BUFFER,
      windowsHide: true,
    }, (error, stdout, stderr) => {
      if (!error) {
        resolve(typeof stdout === 'string' ? stdout : '')
        return
      }
      const detail = typeof stderr === 'string' && stderr.trim() ? stderr.trim() : error.message
      reject(new Error(detail))
    })
  })
}

function parseGeneratedPassword(stdout: string): string {
  const match = stdout.match(/DEFAULT_LOGIN_PASSWORD=(\S+)/)
  return match?.[1] ?? ''
}

export async function resetDesktopDefaultLogin(): Promise<{ username: string; password: string }> {
  const resetOutput = await runWebUiCliCommand('reset-default-login')
  await runWebUiCliCommand('clear-login-locks')
  const password = parseGeneratedPassword(resetOutput)
  if (!password) {
    throw new Error('Reset login did not return a generated password; check the Web UI CLI output.')
  }
  return { username: DEFAULT_USERNAME, password }
}
