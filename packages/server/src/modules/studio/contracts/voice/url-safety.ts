import { lookup } from 'dns/promises'
import { isIP } from 'net'
import { isPrivateWebhookAddress } from '../../services/webhooks/url-safety'

export function assertSafeTtsBaseUrl(url: URL, providerLabel: string) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${providerLabel} TTS baseUrl must use http or https`)
  }

  if (url.username || url.password) {
    throw new Error(`${providerLabel} TTS baseUrl must not include credentials`)
  }
}

function allowPrivateTtsBaseUrl(): boolean {
  const raw = String(process.env.HERMES_ALLOW_PRIVATE_TTS_BASEURL || '').trim().toLowerCase()
  return ['1', 'true', 'yes', 'on'].includes(raw)
}

function assertNotPrivateAddress(address: string, hostname: string, providerLabel: string) {
  if (allowPrivateTtsBaseUrl()) return
  if (isPrivateWebhookAddress(address)) {
    throw new Error(
      `${providerLabel} TTS baseUrl must not target a private or reserved network address (${hostname}). ` +
        'Set HERMES_ALLOW_PRIVATE_TTS_BASEURL=1 to allow a self-hosted/private provider.',
    )
  }
}

/**
 * Validates the shape of a TTS/STT base URL and, unlike the name alone suggests,
 * resolves the hostname and rejects private/reserved addresses (SSRF guard).
 * Reuses the webhook address classifier so both surfaces stay consistent.
 */
export async function assertSafeResolvedTtsBaseUrl(
  url: URL,
  providerLabel: string,
  lookupFn: typeof lookup = lookup,
): Promise<void> {
  assertSafeTtsBaseUrl(url, providerLabel)

  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  if (!hostname) {
    throw new Error(`${providerLabel} TTS baseUrl must include a hostname`)
  }

  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    if (!allowPrivateTtsBaseUrl()) {
      throw new Error(
        `${providerLabel} TTS baseUrl must not target a local hostname (${hostname}). ` +
          'Set HERMES_ALLOW_PRIVATE_TTS_BASEURL=1 to allow a self-hosted/private provider.',
      )
    }
    return
  }

  if (isIP(hostname)) {
    assertNotPrivateAddress(hostname, hostname, providerLabel)
    return
  }

  const addresses = await lookupFn(hostname, { all: true, verbatim: true })
  if (!addresses.length) {
    throw new Error(`${providerLabel} TTS baseUrl hostname did not resolve to an address`)
  }
  for (const item of addresses) {
    assertNotPrivateAddress(item.address, hostname, providerLabel)
  }
}

export function normalizeSafeTtsBaseUrl(baseUrl: string, providerLabel: string): string {
  const value = String(baseUrl || '').trim()
  if (!value) {
    return ''
  }

  const url = new URL(value)
  assertSafeTtsBaseUrl(url, providerLabel)
  return url.toString()
}