import {
  AiCapability,
  AiConnectivityResult,
  AiPolicyPayload,
  AiProviderCatalogEntry,
  AiProviderId,
  AiResidencyMode,
  AiRoutingPolicy,
} from '@core';

/** Local model the console proposes for a capability: the technical names of the Ollama library, never a translated text. */
export const DEFAULT_LOCAL_MODEL: Readonly<Record<AiCapability, string>> = {
  ChatCopilot: 'llama3.3:70b',
  DocumentVisionOcr: 'qwen2.5vl:7b',
  TextEmbeddingsRag: 'nomic-embed-text',
  CodeAndFormulaGeneration: 'qwen2.5-coder:32b',
  AnomalyClassification: 'llama3.3:70b',
};

export const DEFAULT_LOCAL_ENDPOINT = 'http://localhost:11434';

/** The masked entities the privacy guardrail shows in place of the real values: acronyms stay untranslated. */
export const PII_PREVIEW_ENTITIES: readonly { acronym: string; placeholder: string }[] = [
  { acronym: 'AHV', placeholder: '[AHV_01]' },
  { acronym: 'CF', placeholder: '[CF_01]' },
  { acronym: 'P.IVA', placeholder: '[PIVA_01]' },
  { acronym: 'UID', placeholder: '[UID_CH_01]' },
  { acronym: 'IBAN', placeholder: '[IBAN_01]' },
];

/** What an administrator edits for one capability; the keys are only ever sent, never read back. */
export interface PolicyDraft {
  primary_provider: AiProviderId;
  model_identifier: string;
  endpoint_base_url: string;
  api_key: string;
  remove_api_key: boolean;
  fallback_provider: AiProviderId | '';
  fallback_model_identifier: string;
  fallback_endpoint_base_url: string;
  fallback_api_key: string;
  remove_fallback_api_key: boolean;
  enable_pii_scrubbing_before_cloud_call: boolean;
  is_active: boolean;
}

export interface ProviderOption {
  entry: AiProviderCatalogEntry;
  /** Whether the residency mode (and the capability) lets the provider be chosen. */
  allowed: boolean;
  /** Dictionary key of the reason it is not allowed. */
  reason: 'residency' | 'regionalEndpoint' | 'embeddings' | null;
}

/** Whether a provider may be used under a residency mode: strict means a local server only, the regional mode needs an explicit endpoint. */
export function providerAllowedByResidency(
  mode: AiResidencyMode,
  entry: AiProviderCatalogEntry,
  endpoint: string,
): boolean {
  if (mode === 'StrictLocalOnPremiseOnly') {
    return entry.is_local;
  }

  if (mode === 'EuChRegionOnly') {
    return entry.is_local || endpoint.trim() !== '';
  }

  return true;
}

/**
 * The providers of the catalogue with the reason each one is refused, so a select can disable it and say why. Under the regional mode a
 * cloud provider can be picked (its regional endpoint is typed after) but carries the hint, and the draft cannot be saved without it.
 */
export function providerOptions(
  catalog: readonly AiProviderCatalogEntry[],
  mode: AiResidencyMode,
  capability: AiCapability,
): ProviderOption[] {
  return catalog.map((entry) => {
    if (capability === 'TextEmbeddingsRag' && !entry.supports_embeddings) {
      return { entry, allowed: false, reason: 'embeddings' };
    }

    if (mode === 'StrictLocalOnPremiseOnly' && !entry.is_local) {
      return { entry, allowed: false, reason: 'residency' };
    }

    if (mode === 'EuChRegionOnly' && !entry.is_local) {
      return { entry, allowed: true, reason: 'regionalEndpoint' };
    }

    return { entry, allowed: true, reason: null };
  });
}

export type DraftIssue =
  | 'model'
  | 'primaryResidency'
  | 'primaryRegionalEndpoint'
  | 'primaryKey'
  | 'fallbackResidency'
  | 'fallbackRegionalEndpoint'
  | 'fallbackKey';

/**
 * What stops a draft from being saved, mirroring the rules of the API (which stays the authority): a model, a provider that the
 * residency mode allows (a regional endpoint for a cloud provider under the regional mode) and an API key for a cloud provider, given
 * now or kept from the stored policy of the same provider.
 */
export function draftIssues(
  draft: PolicyDraft,
  stored: AiRoutingPolicy | undefined,
  mode: AiResidencyMode,
  catalog: readonly AiProviderCatalogEntry[],
): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const find = (provider: AiProviderId | '') =>
    catalog.find((entry) => entry.provider === provider);
  const primary = find(draft.primary_provider);
  const fallback = find(draft.fallback_provider);

  if (draft.model_identifier.trim() === '') {
    issues.push('model');
  }

  if (primary !== undefined) {
    if (mode === 'StrictLocalOnPremiseOnly' && !primary.is_local) {
      issues.push('primaryResidency');
    } else if (!providerAllowedByResidency(mode, primary, draft.endpoint_base_url)) {
      issues.push('primaryRegionalEndpoint');
    }

    const kept =
      stored !== undefined &&
      stored.primary_provider === draft.primary_provider &&
      stored.has_api_key &&
      !draft.remove_api_key;

    if (primary.requires_api_key && draft.api_key.trim() === '' && !kept) {
      issues.push('primaryKey');
    }
  }

  if (fallback !== undefined) {
    if (mode === 'StrictLocalOnPremiseOnly' && !fallback.is_local) {
      issues.push('fallbackResidency');
    } else if (!providerAllowedByResidency(mode, fallback, draft.fallback_endpoint_base_url)) {
      issues.push('fallbackRegionalEndpoint');
    }

    const kept =
      stored !== undefined &&
      stored.fallback_provider === draft.fallback_provider &&
      stored.has_fallback_api_key &&
      !draft.remove_fallback_api_key;

    if (fallback.requires_api_key && draft.fallback_api_key.trim() === '' && !kept) {
      issues.push('fallbackKey');
    }
  }

  return issues;
}

/** Whether a policy of the company still routes to a cloud provider (primary or fallback). */
export function usesCloud(
  policy: Pick<AiRoutingPolicy, 'primary_provider' | 'fallback_provider'>,
  catalog: readonly AiProviderCatalogEntry[],
): boolean {
  const cloud = new Set(catalog.filter((entry) => !entry.is_local).map((entry) => entry.provider));

  return (
    cloud.has(policy.primary_provider) ||
    (policy.fallback_provider !== null && cloud.has(policy.fallback_provider))
  );
}

/** The capabilities that would conflict with a stricter residency mode (the API refuses the change while any remains). */
export function residencyConflicts(
  mode: AiResidencyMode,
  policies: readonly AiRoutingPolicy[],
  catalog: readonly AiProviderCatalogEntry[],
): AiCapability[] {
  const byProvider = new Map(catalog.map((entry) => [entry.provider, entry]));
  const refused = (provider: AiProviderId | null, endpoint: string | null) => {
    const entry = provider === null ? undefined : byProvider.get(provider);

    return entry !== undefined && !providerAllowedByResidency(mode, entry, endpoint ?? '');
  };

  return policies
    .filter(
      (policy) =>
        refused(policy.primary_provider, policy.endpoint_base_url) ||
        refused(policy.fallback_provider, policy.fallback_endpoint_base_url),
    )
    .map((policy) => policy.task_capability);
}

export function newDraft(capability: AiCapability): PolicyDraft {
  return {
    primary_provider: 'LocalOllama',
    model_identifier: DEFAULT_LOCAL_MODEL[capability],
    endpoint_base_url: DEFAULT_LOCAL_ENDPOINT,
    api_key: '',
    remove_api_key: false,
    fallback_provider: '',
    fallback_model_identifier: '',
    fallback_endpoint_base_url: '',
    fallback_api_key: '',
    remove_fallback_api_key: false,
    enable_pii_scrubbing_before_cloud_call: true,
    is_active: true,
  };
}

export function draftFromPolicy(policy: AiRoutingPolicy): PolicyDraft {
  return {
    primary_provider: policy.primary_provider,
    model_identifier: policy.model_identifier,
    endpoint_base_url: policy.endpoint_base_url ?? '',
    api_key: '',
    remove_api_key: false,
    fallback_provider: policy.fallback_provider ?? '',
    fallback_model_identifier: policy.fallback_model_identifier ?? '',
    fallback_endpoint_base_url: policy.fallback_endpoint_base_url ?? '',
    fallback_api_key: '',
    remove_fallback_api_key: false,
    enable_pii_scrubbing_before_cloud_call: policy.enable_pii_scrubbing_before_cloud_call,
    is_active: policy.is_active,
  };
}

/** The draft after another provider was picked: the model and endpoint of the new provider replace the old ones, and a key never carries over. */
export function withProvider(
  draft: PolicyDraft,
  target: 'primary' | 'fallback',
  provider: AiProviderId | '',
  catalog: readonly AiProviderCatalogEntry[],
): PolicyDraft {
  const entry = catalog.find((candidate) => candidate.provider === provider);
  const model = entry?.model_presets[0] ?? '';
  const endpoint = entry?.is_local ? entry.default_base_url : '';

  return target === 'primary'
    ? {
        ...draft,
        primary_provider: (provider || draft.primary_provider) as AiProviderId,
        model_identifier: model || draft.model_identifier,
        endpoint_base_url: endpoint,
        api_key: '',
        remove_api_key: false,
      }
    : {
        ...draft,
        fallback_provider: provider,
        fallback_model_identifier: model,
        fallback_endpoint_base_url: endpoint,
        fallback_api_key: '',
        remove_fallback_api_key: false,
      };
}

const blankToNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

export function toPayload(draft: PolicyDraft, mode: AiResidencyMode): AiPolicyPayload {
  return {
    primary_provider: draft.primary_provider,
    model_identifier: draft.model_identifier.trim(),
    endpoint_base_url: blankToNull(draft.endpoint_base_url),
    api_key: blankToNull(draft.api_key),
    remove_api_key: draft.remove_api_key,
    fallback_provider: draft.fallback_provider === '' ? null : draft.fallback_provider,
    fallback_model_identifier:
      draft.fallback_provider === '' ? null : blankToNull(draft.fallback_model_identifier),
    fallback_endpoint_base_url:
      draft.fallback_provider === '' ? null : blankToNull(draft.fallback_endpoint_base_url),
    fallback_api_key: draft.fallback_provider === '' ? null : blankToNull(draft.fallback_api_key),
    remove_fallback_api_key: draft.remove_fallback_api_key,
    data_residency_mode: mode,
    enable_pii_scrubbing_before_cloud_call: draft.enable_pii_scrubbing_before_cloud_call,
    is_active: draft.is_active,
  };
}

/** The body of a connectivity test for the primary or fallback route of a draft. */
export function connectivityPayload(
  capability: AiCapability,
  draft: PolicyDraft,
  target: 'primary' | 'fallback',
) {
  return target === 'primary'
    ? {
        task_capability: capability,
        target,
        provider: draft.primary_provider,
        model: blankToNull(draft.model_identifier),
        endpoint_base_url: blankToNull(draft.endpoint_base_url),
        api_key: blankToNull(draft.api_key),
      }
    : {
        task_capability: capability,
        target,
        provider: draft.fallback_provider === '' ? null : draft.fallback_provider,
        model: blankToNull(draft.fallback_model_identifier),
        endpoint_base_url: blankToNull(draft.fallback_endpoint_base_url),
        api_key: blankToNull(draft.fallback_api_key),
      };
}

/** Dictionary key of the diagnosis of a failed test (the stable code of the API). */
export function connectivityErrorKey(result: Pick<AiConnectivityResult, 'error_code'>): string {
  return `AI_ORCH.ERR.${result.error_code ?? 'http_error'}`;
}

/** Ant Design status of the budget progress bar from the utilisation. */
export function budgetStatus(percent: number | null): 'normal' | 'active' | 'exception' {
  if (percent === null) {
    return 'normal';
  }

  return percent >= 100 ? 'exception' : percent >= 80 ? 'active' : 'normal';
}

/** The amount of an API decimal string with the currency, or a dash when there is none. */
export function formatMoney(amount: string | null, currency: string, digits = 2): string {
  return amount === null ? '—' : `${Number(amount).toFixed(digits)} ${currency}`;
}

/** The text of a failed request: the translated detail of the API problem, or nothing. */
export function problemText(error: unknown): string | null {
  const body = (error as { error?: { detail?: unknown; message?: unknown } } | null)?.error;

  if (typeof body?.detail === 'string') {
    return body.detail;
  }

  return typeof body?.message === 'string' ? body.message : null;
}
