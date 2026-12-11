import { describe, expect, it } from 'vitest';
import { AiProviderCatalogEntry, AiRoutingPolicy } from '@core';
import {
  budgetStatus,
  connectivityErrorKey,
  connectivityPayload,
  draftFromPolicy,
  draftIssues,
  formatMoney,
  newDraft,
  problemText,
  providerOptions,
  residencyConflicts,
  toPayload,
  usesCloud,
  withProvider,
} from './ai-orchestrator.util';

const entry = (
  provider: AiProviderCatalogEntry['provider'],
  local: boolean,
  embeddings = true,
): AiProviderCatalogEntry => ({
  provider,
  is_local: local,
  requires_api_key: !local,
  supports_embeddings: embeddings,
  default_base_url: local ? 'http://localhost:11434' : 'https://api.example.com',
  model_presets: [`${provider}-model`],
});

const catalog = [
  entry('GoogleGemini', false),
  entry('OpenAi', false),
  entry('AnthropicClaude', false, false),
  entry('LocalOllama', true),
  entry('LocalVllm', true),
];

const policy = (changes: Partial<AiRoutingPolicy> = {}): AiRoutingPolicy => ({
  id: 'p-1',
  task_capability: 'ChatCopilot',
  primary_provider: 'LocalOllama',
  model_identifier: 'llama3.3:70b',
  endpoint_base_url: 'http://gpu01:11434',
  has_api_key: false,
  api_key_last4: null,
  fallback_provider: null,
  fallback_model_identifier: null,
  fallback_endpoint_base_url: null,
  has_fallback_api_key: false,
  data_residency_mode: 'CloudAllowed',
  enable_pii_scrubbing_before_cloud_call: true,
  monthly_token_budget_cap_amount: null,
  budget_currency: 'CHF',
  degrade_to_local_on_budget_exceeded: true,
  is_active: true,
  updated_at: null,
  ...changes,
});

describe('providerOptions', () => {
  it('disables every cloud provider under the strict local mode', () => {
    const options = providerOptions(catalog, 'StrictLocalOnPremiseOnly', 'ChatCopilot');

    expect(
      options.filter((option) => option.allowed).map((option) => option.entry.provider),
    ).toEqual(['LocalOllama', 'LocalVllm']);
    expect(options.find((option) => option.entry.provider === 'OpenAi')?.reason).toBe('residency');
  });

  it('keeps cloud providers selectable under the regional mode with a hint', () => {
    const options = providerOptions(catalog, 'EuChRegionOnly', 'ChatCopilot');

    expect(options.every((option) => option.allowed)).toBe(true);
    expect(options.find((option) => option.entry.provider === 'GoogleGemini')?.reason).toBe(
      'regionalEndpoint',
    );
    expect(options.find((option) => option.entry.provider === 'LocalVllm')?.reason).toBeNull();
  });

  it('refuses a provider without embeddings for the embedding capability', () => {
    const options = providerOptions(catalog, 'CloudAllowed', 'TextEmbeddingsRag');

    expect(options.find((option) => option.entry.provider === 'AnthropicClaude')).toMatchObject({
      allowed: false,
      reason: 'embeddings',
    });
    expect(options.filter((option) => option.allowed)).toHaveLength(4);
  });
});

describe('residency', () => {
  it('lists the capabilities a stricter mode would refuse', () => {
    const policies = [
      policy(),
      policy({ task_capability: 'DocumentVisionOcr', primary_provider: 'OpenAi' }),
      policy({ task_capability: 'AnomalyClassification', fallback_provider: 'GoogleGemini' }),
    ];

    expect(residencyConflicts('StrictLocalOnPremiseOnly', policies, catalog)).toEqual([
      'DocumentVisionOcr',
      'AnomalyClassification',
    ]);
    expect(residencyConflicts('CloudAllowed', policies, catalog)).toEqual([]);
  });

  it('accepts a cloud route under the regional mode only with an endpoint', () => {
    const withEndpoint = policy({
      primary_provider: 'OpenAi',
      endpoint_base_url: 'https://eu.api.openai.com/v1',
    });
    const without = policy({ primary_provider: 'OpenAi', endpoint_base_url: null });

    expect(residencyConflicts('EuChRegionOnly', [withEndpoint], catalog)).toEqual([]);
    expect(residencyConflicts('EuChRegionOnly', [without], catalog)).toEqual(['ChatCopilot']);
  });

  it('knows whether a policy still uses the cloud', () => {
    expect(usesCloud(policy(), catalog)).toBe(false);
    expect(usesCloud(policy({ fallback_provider: 'OpenAi' }), catalog)).toBe(true);
  });
});

describe('drafts', () => {
  it('starts local with the default model of the capability', () => {
    expect(newDraft('DocumentVisionOcr')).toMatchObject({
      primary_provider: 'LocalOllama',
      model_identifier: 'qwen2.5vl:7b',
      enable_pii_scrubbing_before_cloud_call: true,
    });
  });

  it('never carries a key from the stored policy and sends nulls for blanks', () => {
    const draft = draftFromPolicy(policy({ has_api_key: true, api_key_last4: '1234' }));

    expect(draft.api_key).toBe('');
    expect(toPayload(draft, 'CloudAllowed')).toMatchObject({
      api_key: null,
      fallback_provider: null,
      fallback_model_identifier: null,
      data_residency_mode: 'CloudAllowed',
    });
  });

  it('puts the model and endpoint of the new provider and clears the key', () => {
    const draft = { ...newDraft('ChatCopilot'), api_key: 'secret', remove_api_key: true };

    expect(withProvider(draft, 'primary', 'OpenAi', catalog)).toMatchObject({
      primary_provider: 'OpenAi',
      model_identifier: 'OpenAi-model',
      endpoint_base_url: '',
      api_key: '',
      remove_api_key: false,
    });
    expect(withProvider(draft, 'fallback', 'LocalVllm', catalog)).toMatchObject({
      fallback_provider: 'LocalVllm',
      fallback_endpoint_base_url: 'http://localhost:11434',
    });
    expect(withProvider(draft, 'fallback', '', catalog).fallback_provider).toBe('');
  });

  it('builds the connectivity body of the fallback route', () => {
    const draft = {
      ...newDraft('ChatCopilot'),
      fallback_provider: 'OpenAi' as const,
      fallback_model_identifier: ' gpt-4o ',
      fallback_api_key: ' sk-1 ',
    };

    expect(connectivityPayload('ChatCopilot', draft, 'fallback')).toEqual({
      task_capability: 'ChatCopilot',
      target: 'fallback',
      provider: 'OpenAi',
      model: 'gpt-4o',
      endpoint_base_url: null,
      api_key: 'sk-1',
    });
  });
});

describe('draftIssues', () => {
  it('asks for a model, and for a key of a cloud provider unless the stored one is kept', () => {
    const cloud = {
      ...newDraft('ChatCopilot'),
      primary_provider: 'OpenAi' as const,
      model_identifier: '',
    };

    expect(draftIssues(cloud, undefined, 'CloudAllowed', catalog)).toEqual(['model', 'primaryKey']);

    const stored = policy({ primary_provider: 'OpenAi', has_api_key: true });
    expect(
      draftIssues({ ...cloud, model_identifier: 'gpt-4o' }, stored, 'CloudAllowed', catalog),
    ).toEqual([]);
    expect(
      draftIssues(
        { ...cloud, model_identifier: 'gpt-4o', remove_api_key: true },
        stored,
        'CloudAllowed',
        catalog,
      ),
    ).toEqual(['primaryKey']);
  });

  it('does not reuse the key of another provider', () => {
    const stored = policy({ primary_provider: 'GoogleGemini', has_api_key: true });
    const draft = { ...newDraft('ChatCopilot'), primary_provider: 'OpenAi' as const };

    expect(draftIssues(draft, stored, 'CloudAllowed', catalog)).toEqual(['primaryKey']);
  });

  it('reports the residency problems of both routes', () => {
    const draft = {
      ...newDraft('ChatCopilot'),
      primary_provider: 'OpenAi' as const,
      endpoint_base_url: '',
      api_key: 'k',
      fallback_provider: 'GoogleGemini' as const,
      fallback_model_identifier: 'g',
      fallback_api_key: 'k',
    };

    expect(draftIssues(draft, undefined, 'StrictLocalOnPremiseOnly', catalog)).toEqual([
      'primaryResidency',
      'fallbackResidency',
    ]);
    expect(draftIssues(draft, undefined, 'EuChRegionOnly', catalog)).toEqual([
      'primaryRegionalEndpoint',
      'fallbackRegionalEndpoint',
    ]);
    expect(
      draftIssues(
        { ...draft, endpoint_base_url: 'https://eu', fallback_endpoint_base_url: 'https://eu' },
        undefined,
        'EuChRegionOnly',
        catalog,
      ),
    ).toEqual([]);
  });
});

describe('helpers', () => {
  it('maps the budget utilisation to a progress status', () => {
    expect(budgetStatus(null)).toBe('normal');
    expect(budgetStatus(40)).toBe('normal');
    expect(budgetStatus(85)).toBe('active');
    expect(budgetStatus(100)).toBe('exception');
  });

  it('formats an API decimal with its currency', () => {
    expect(formatMoney('12.5', 'CHF')).toBe('12.50 CHF');
    expect(formatMoney('0.123456', 'EUR', 4)).toBe('0.1235 EUR');
    expect(formatMoney(null, 'CHF')).toBe('—');
  });

  it('keys a diagnosis by the stable code of the API', () => {
    expect(connectivityErrorKey({ error_code: 'model_not_found' })).toBe(
      'AI_ORCH.ERR.model_not_found',
    );
    expect(connectivityErrorKey({ error_code: null })).toBe('AI_ORCH.ERR.http_error');
  });

  it('reads the translated detail of an API problem', () => {
    expect(problemText({ error: { detail: 'Blocked.', code: 'x' } })).toBe('Blocked.');
    expect(problemText({ error: { message: 'Nope' } })).toBe('Nope');
    expect(problemText(new Error('boom'))).toBeNull();
  });
});
