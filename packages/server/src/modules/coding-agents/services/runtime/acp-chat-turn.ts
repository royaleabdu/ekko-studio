import { updateManagedPromptFileSync } from '../prompt-file'
import { isolatedCodingAgentChildEnv } from './child-env'
import { requestAcpPermission } from '../../protocol/acp/permission'
import { NativeAcpTurn } from '../../protocol/acp/turn'
import { acpMcpServers, applyNativeAcpUpdate } from '../../protocol/acp/events'
import type { CodingAgentRunLaunch, ManagedCodingAgentRun } from './run-manager'
import type { NativeTurnHost } from './turn-host'
import { startNativeTurnProcess } from './native-turn-process'
import type { CodingAgentImageInput } from '../../protocol/types'

export function acpApprovalArgs(launch: Pick<CodingAgentRunLaunch, 'agentId' | 'cursorCli' | 'permissionMode' | 'args'>): string[] | undefined {
  if (launch.permissionMode !== 'ask') return
  if (launch.agentId === 'opencode') return ['acp']
  if (launch.agentId === 'antigravity') return ['acp', '--stdio']
  const unifiedCursor = launch.agentId === 'cursor' && launch.cursorCli === 'grok-build'
  if (launch.agentId !== 'grok' && !unifiedCursor) return
  const args = launch.args.filter(arg => arg !== '--no-auto-update' && arg !== '--always-approve')
  return ['--no-auto-update', '--permission-mode', 'default', ...args, 'agent', ...(unifiedCursor ? ['--no-leader'] : []), 'stdio']
}

export function startAcpChatTurn(definition: { name: string; acpArgs: readonly string[]; acpFullAccessArgs?: readonly string[]; standaloneArgs?: boolean }, run: ManagedCodingAgentRun, input: string, systemPrompt: string, host: NativeTurnHost, images: CodingAgentImageInput[] = []) {
  const isAsk = run.launch.permissionMode === 'ask'
  const acpArgs = isAsk ? definition.acpArgs : (definition.acpFullAccessArgs || definition.acpArgs)
  if (definition.standaloneArgs && run.launch.promptFile) updateManagedPromptFileSync(run.launch.promptFile, systemPrompt)
  const { child, text, session, finish, isFinished } = startNativeTurnProcess(run, input, systemPrompt, host, {
    name: definition.name, args: () => definition.standaloneArgs ? [...acpArgs] : [...run.launch.args, ...acpArgs],
    ...(definition.standaloneArgs && run.launch.mode === 'scoped' ? { env: isolatedCodingAgentChildEnv(run.launch.env) } : {}),
    emptyPrompt: images.length ? 'Inspect the attached images.' : '',
  })
  let usage: unknown
  let connection: NativeAcpTurn | undefined
  connection = new NativeAcpTurn(child, {
    session, usage: value => { usage = value }, permissionRequired: run.launch.approvalRequired,
    ...(isAsk ? {
      requestPermission: ({ toolCall, options }) => requestAcpPermission(definition.name, toolCall, options, host.requestApproval),
    } : {}),
    update: update => { if (!run.exited && !run.stoppedByUser && !isFinished()) { host.touch(); applyNativeAcpUpdate(update, host) } },
  })
  run.nativeAcpTurn = connection
  void connection.prompt({ cwd: run.launch.workspaceDir, text, images,
    nativeSessionId: run.nativeResumeReady ? run.launch.agentNativeSessionId : undefined,
    mcpServers: acpMcpServers(run.launch.nativeMcpServers || {}),
    model: run.launch.mode === 'global' ? run.launch.model : undefined,
    reasoningEffort: run.launch.mode === 'global' ? run.launch.reasoningEffort : undefined,
  }).then(reason => {
    // BUG-CHAT-001: `max_tokens` truncation used to be treated as a clean
    // success, so a cut-off reply was stored as if complete (no marker, no
    // continuation). Mark the in-memory assistant message as `length` for every
    // ACP agent (not just pi) so the UI can show the reply was truncated.
    if (reason === 'max_tokens') {
      const truncated = [...run.state.messages]
        .reverse()
        .find(message => message.runMarker === run.runMarker && message.role === 'assistant' && !message.tool_calls?.length)
      if (truncated) truncated.finish_reason = 'length'
    }
    finish(['end_turn', 'max_tokens'].includes(reason) ? undefined : `${definition.name} stopped: ${reason}`, usage)
  })
    .catch(error => { finish(host.processError(error)); host.terminate(child) })
    .finally(() => {
      connection?.dispose()
      if (run.nativeAcpTurn === connection) run.nativeAcpTurn = undefined
      if (host.isRunning(child)) run.currentChildKillTimer = setTimeout(() => host.forceKill(child), 1500)
    })
}
