import type { PlaceholderError } from './placeholder-validator';

/** The five locales a company can customise (en-US is the English dictionary of the engine). */
export const CUSTOMIZER_LOCALES = ['it-CH', 'it-IT', 'de-CH', 'fr-CH', 'en-US'] as const;
export type CustomizerLocale = (typeof CUSTOMIZER_LOCALES)[number];

/** BLOCK: statutory text, cannot be customised. WARN: fiscal label, customisable after an acknowledgement. */
export type ProtectionMode = 'BLOCK' | 'WARN';

export type TextOrigin = 'system' | 'override' | 'preset' | 'legacy';

/** Payload of the `translations.updated` event the API pushes on `tenant.{tenantId}.translations`. */
export interface TranslationsUpdatedEvent {
  readonly localeCodes: readonly string[];
  readonly updatedKeys: readonly string[];
  readonly truncated?: boolean;
  readonly newETag?: string | null;
  readonly versionHash?: string | null;
  readonly etags?: Readonly<Record<string, string>>;
  readonly versionHashes?: Readonly<Record<string, string>>;
}

/** Connection settings of the live channel (GET /i18n/realtime). */
export interface TranslationRealtimeConfig {
  readonly enabled: boolean;
  readonly key: string | null;
  readonly host: string | null;
  readonly port: number | null;
  readonly scheme: string | null;
  readonly channel: string;
  readonly event: string;
  readonly auth_endpoint: string;
}

/** One locale of a dictionary entry in the explorer and the editor. */
export interface EntryLocale {
  readonly system: string | null;
  readonly custom: string | null;
  readonly effective: string | null;
  readonly is_overridden: boolean;
  readonly origin: TextOrigin;
}

export interface EntryPlaceholder {
  readonly token: string;
  readonly name: string;
  readonly style: string;
  readonly type: string;
}

/** A key of the dictionary explorer with its locales side by side. */
export interface DictionaryEntry {
  readonly resource_key: string;
  readonly module_scope: string;
  readonly is_fiscal_protected: boolean;
  readonly protection_mode: ProtectionMode | null;
  readonly protection_reason_key: string | null;
  readonly placeholders: readonly EntryPlaceholder[];
  readonly is_overridden: boolean;
  readonly locales: Readonly<Partial<Record<CustomizerLocale, EntryLocale>>>;
}

export interface EntriesQuery {
  readonly search?: string;
  readonly key?: string;
  readonly module_scope?: string;
  readonly locale?: CustomizerLocale;
  readonly overridden_only?: boolean;
  readonly fiscal_protected?: boolean;
  readonly page?: number;
  readonly per_page?: number;
}

export interface EntriesMeta {
  readonly total: number;
  readonly current_page: number;
  readonly per_page: number;
  readonly last_page: number;
  readonly modules: readonly string[];
  readonly locales: readonly CustomizerLocale[];
}

export interface OverrideInput {
  readonly resource_key: string;
  readonly locale_code: CustomizerLocale;
  readonly value: string;
}

export interface BundleRef {
  readonly version_hash: string;
  readonly etag: string;
}

export interface SaveOverridesResult {
  readonly saved: number;
  readonly reset: number;
  readonly locales: readonly string[];
  readonly keys: readonly string[];
  readonly bundles: Readonly<Record<string, BundleRef>>;
}

export interface ResetOverridesResult {
  readonly deleted: number;
  readonly locales: readonly string[];
  readonly keys: readonly string[];
  readonly bundles: Readonly<Record<string, BundleRef>>;
}

export interface ResetOverridesRequest {
  readonly keys?: readonly string[];
  readonly locale_codes?: readonly CustomizerLocale[];
  readonly module_scope?: string;
  readonly all?: boolean;
}

export interface RejectedOverride {
  readonly resource_key: string;
  readonly locale_code: string;
  readonly value: string;
  readonly status: string;
  readonly reason: string | null;
  readonly errors: readonly PlaceholderError[];
  readonly fiscal_protection_mode?: ProtectionMode | null;
  readonly will_apply?: boolean;
}

export interface PresetApplication {
  readonly id: string;
  readonly applied_at: string;
  readonly overwrite_manual_overrides: boolean;
  readonly applied_keys: number;
  readonly skipped_keys: number;
  readonly outdated: boolean;
}

export interface TerminologyPreset {
  readonly vertical_code: string;
  readonly name_key: string;
  readonly description_key: string | null;
  readonly auto_apply_on_module_activation: boolean;
  readonly version_hash: string;
  readonly key_counts: Readonly<Record<string, number>>;
  readonly total_keys: number;
  readonly applied: boolean;
  readonly application: PresetApplication | null;
}

export interface PresetPreviewRow {
  readonly resource_key: string;
  readonly locale_code: CustomizerLocale;
  readonly module_scope: string;
  readonly current_value: string | null;
  readonly preset_value: string;
  readonly manual_value: string | null;
  readonly status: string;
}

export interface PresetApplyResult {
  readonly preset: string;
  readonly applied: Readonly<Record<string, number>>;
  readonly skipped: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly overwritten: Readonly<Record<string, number>>;
}

export interface PresetRollbackResult {
  readonly preset: string;
  readonly reverted: Readonly<Record<string, number>>;
  readonly restored: Readonly<Record<string, number>>;
}

export type ExportFormat = 'json' | 'xliff' | 'csv';
export type ExportScope = 'overrides' | 'all';

export interface ExportRequest {
  readonly format: ExportFormat;
  readonly scope: ExportScope;
  readonly locale?: CustomizerLocale;
  readonly module?: string;
  readonly xliff_version?: '1.2' | '2.0';
}

export interface TranslationImportReport {
  readonly dry_run: boolean;
  readonly summary: {
    readonly total: number;
    readonly valid: number;
    readonly warnings: number;
    readonly rejected: number;
    readonly applied: number;
  };
  readonly valid: readonly RejectedOverride[];
  readonly warnings: readonly RejectedOverride[];
  readonly rejected: readonly RejectedOverride[];
}

/** The answer of the bundle endpoint with `include_metadata=true`, per key. */
export interface BundleMetadata {
  readonly defaultSystemValue: string | null;
  readonly customTenantValue: string | null;
  readonly isOverridden: boolean;
  readonly origin: TextOrigin;
  readonly isFiscalProtected: boolean;
  readonly protectionMode: ProtectionMode | null;
  readonly protectionReasonKey: string | null;
  readonly moduleScope: string;
  readonly placeholders: readonly string[];
}

/** Dictionary key of the dictionaries held by the I18nService for a customizer locale code (`en-US` is `en`). */
export function dictionaryKeyOfLocaleCode(code: string): string {
  return code === 'en-US' ? 'en' : code;
}

/** Customizer locale code of a dictionary key held by the I18nService (`en` is `en-US`); null for the plain languages. */
export function localeCodeOfDictionaryKey(key: string): CustomizerLocale | null {
  if (key === 'en') {
    return 'en-US';
  }
  return (CUSTOMIZER_LOCALES as readonly string[]).includes(key) ? (key as CustomizerLocale) : null;
}
