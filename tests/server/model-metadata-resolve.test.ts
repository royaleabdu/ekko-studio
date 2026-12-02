import { describe, expect, it } from 'vitest'
import { resolveCatalogModel } from '../../packages/server/src/modules/studio/services/models/model-metadata'
import type { ModelCatalog } from '../../packages/server/src/modules/studio/services/models/model-catalog'

const catalog: ModelCatalog = {
  openai: { api: 'https://api.openai.com/v1', models: { 'gpt-4o': { name: 'GPT-4o' } } },
  anthropic: { api: 'https://api.anthropic.com/v1', models: { 'claude-3': { name: 'Claude 3' } } },
  customprov: { models: { 'my-model': { name: 'My Model' } } },
}

describe('resolveCatalogModel (fallback index preserves behavior)', () => {
  it('resolves by provider', () => {
    const match = resolveCatalogModel(catalog, { provider: 'openai', model: 'gpt-4o' })
    expect(match?.provider).toBe('openai')
    expect(match?.modelId).toBe('gpt-4o')
  })

  it('resolves by baseUrl', () => {
    const match = resolveCatalogModel(catalog, { baseUrl: 'https://api.anthropic.com/v1', model: 'claude-3' })
    expect(match?.provider).toBe('anthropic')
    expect(match?.modelId).toBe('claude-3')
  })

  it('falls back to a model-name scan across all providers', () => {
    const match = resolveCatalogModel(catalog, { model: 'my-model' })
    expect(match?.provider).toBe('customprov')
    expect(match?.modelId).toBe('my-model')
  })

  it('finds tail matches through the fallback index', () => {
    const match = resolveCatalogModel(catalog, { model: 'vendor/my-model' })
    expect(match?.provider).toBe('customprov')
    expect(match?.modelId).toBe('my-model')
  })

  it('returns undefined for an unknown model', () => {
    expect(resolveCatalogModel(catalog, { model: 'does-not-exist' })).toBeUndefined()
  })
})