/**
 * Transient provider / model conditions worth retrying instead of failing a run.
 *
 * Free-tier and self-hosted providers (e.g. a rolling router such as omniroute)
 * routinely return rate limits, overload, "model is loading / switching", or
 * transient network drops. A coding-agent turn that dies on those is the
 * "Run ended; unfinished steps remain" symptom. These helpers let every harness
 * (ACP, Codex, Claude, Grok, DSH, OpenCode, …) wait and resume automatically.
 *
 * This is intentionally conservative: only clearly transient signatures match,
 * so a genuine bug or auth error still fails the run as before.
 */

const TRANSIENT_PATTERNS: RegExp[] = [
  // HTTP status codes that mean "come back later".
  /\b(?:429|500|502|503|504|529)\b/,
  /rate[\s_-]?limit/i,
  /too many requests/i,
  /quota (?:exceeded|exhausted)/i,
  /overloaded/i,
  /capacity/i,
  /server busy/i,
  /try again (?:later|in)/i,
  /temporarily unavailable/i,
  /service unavailable/i,
  // Model lifecycle on a rolling / multi-model router.
  /model (?:is )?(?:loading|not loaded|unavailable|not ready|warming up|initializing|switching)/i,
  /(?:loading|warming up|initializing) (?:the )?model/i,
  /model (?:not found|does not exist|was not found)/i,
  /no (?:available )?model/i,
  // Empty / truncated provider output (a rolling model can return nothing).
  /empty (?:response|output|completion)/i,
  /returned (?:an? )?empty/i,
  /no output/i,
  // Transient transport failures.
  /econnreset/i,
  /etimedout/i,
  /econnrefused/i,
  /eai_again/i,
  /socket hang up/i,
  /fetch failed/i,
  /network (?:error|timeout|failure)/i,
  /connection (?:reset|closed|refused|aborted)/i,
  /premature close/i,
]

/** True when an error message looks like a transient provider/model condition. */
export function isTransientProviderError(message: unknown): boolean {
  if (!message) return false
  const text = String(message)
  if (!text.trim()) return false
  return TRANSIENT_PATTERNS.some(pattern => pattern.test(text))
}

/** Short human label for why a failure was treated as transient (for the user notice). */
export function transientReasonText(message: unknown): string {
  const text = String(message || '')
  if (/rate[\s_-]?limit|too many requests|\b429\b/i.test(text)) return 'rate limit'
  if (/overloaded|capacity|busy|\b50[23]\b|\b529\b/i.test(text)) return 'overloaded'
  if (/model|loading|switching|warming|initializing/i.test(text)) return 'model rolling/switching'
  if (/empty|no output/i.test(text)) return 'empty output'
  if (/econnreset|etimedout|socket|network|fetch failed|connection|premature close/i.test(text)) return 'network'
  return 'temporarily unavailable'
}

export interface RetrySettings {
  /** Max retry attempts after the initial failure. 0 disables retry. */
  maxAttempts: number
  /** Base backoff delay (ms) for attempt 1. */
  baseDelayMs: number
  /** Cap on any single backoff delay (ms). */
  maxDelayMs: number
}

/** Read retry tuning from env, with safe defaults and clamping. */
export function retrySettingsFromEnv(env: NodeJS.ProcessEnv = process.env): RetrySettings {
  const int = (value: string | undefined, fallback: number): number => {
    const parsed = Number.parseInt(String(value ?? ''), 10)
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback
  }
  const maxAttempts = int(env.HERMES_CODING_AGENT_RETRY_MAX, 6)
  const baseDelayMs = int(env.HERMES_CODING_AGENT_RETRY_BASE_MS, 3_000)
  const maxDelayMs = int(env.HERMES_CODING_AGENT_RETRY_MAX_DELAY_MS, 90_000)
  return {
    maxAttempts: Math.min(20, maxAttempts),
    baseDelayMs: Math.min(60_000, baseDelayMs || 3_000),
    maxDelayMs: Math.min(10 * 60_000, Math.max(1_000, maxDelayMs)),
  }
}

/**
 * Exponential backoff with full jitter, capped at `maxDelayMs`.
 * `attempt` is 1-based (the first retry uses ~baseDelayMs).
 */
export function retryDelayMs(attempt: number, settings: RetrySettings): number {
  const exponential = settings.baseDelayMs * 2 ** Math.max(0, attempt - 1)
  const capped = Math.min(settings.maxDelayMs, exponential)
  // Full jitter in [0.5, 1.0] * capped to spread out concurrent retries.
  return Math.round(capped * (0.5 + Math.random() * 0.5))
}