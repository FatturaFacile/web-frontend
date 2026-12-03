/** Plugin framework and extension marketplace (Mod 106). Every text of the screens comes from the dictionary (PLUGINS.*). */

export type PlgRisk = 'low' | 'medium' | 'high';
export type PlgCircuitState = 'CLOSED' | 'HALF_OPEN' | 'OPEN';
export type PlgHealth = 'healthy' | 'recovering' | 'tripped';
export type PlgCategory =
  'banking' | 'logistics' | 'payroll' | 'fiscal' | 'pos' | 'analytics' | 'productivity';
export type PlgSettingType = 'string' | 'integer' | 'number' | 'boolean';
export type PlgSettingValue = string | number | boolean;
export type PlgWidgetType = 'kpi' | 'table' | 'text';

export const PLG_CATEGORIES: readonly PlgCategory[] = [
  'banking',
  'logistics',
  'payroll',
  'fiscal',
  'pos',
  'analytics',
  'productivity',
];

export interface PlgPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface PlgEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PlgPageMeta;
}

/** RFC 7807 refusal: the `code` names the cause (`PLUGINS.ERR.<code>`), `detail` is localised by the API. */
export interface PlgProblem {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]> | { path: string; rule: string }[];
  context?: Record<string, string | number | null | unknown[]>;
}

/** A property of the JSON schema of the plugin settings. `title` and `description` are plugin localization keys. */
export interface PlgSchemaProperty {
  type: PlgSettingType;
  title?: string;
  description?: string;
  default?: PlgSettingValue;
  enum?: PlgSettingValue[];
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: 'email' | 'uri';
  minimum?: number;
  maximum?: number;
  'x-secret'?: boolean;
}

export interface PlgConfigSchema {
  type?: 'object';
  required?: string[];
  properties: Record<string, PlgSchemaProperty>;
}

export type PlgSettings = Record<string, PlgSettingValue>;

export interface PlgPermission {
  scope: string;
  risk: PlgRisk;
}

export interface PlgInstalledRef {
  id: string;
  installed_version: string;
  is_enabled: boolean;
  circuit_breaker_state: PlgCircuitState;
}

export interface PlgCatalogPlugin {
  plugin_id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  license: string;
  category: PlgCategory;
  min_core_version: string;
  max_core_version: string | null;
  is_verified: boolean;
  package_sha256: string;
  signing_key_fingerprint: string;
  i18n_prefix: string;
  required_permissions: PlgPermission[];
  allowed_outbound_domains: string[];
  extension_points: string[];
  hooks: string[];
  ui_slots: string[];
  has_migrations: boolean;
  locales: string[];
  config_schema: PlgConfigSchema | null;
  readme?: string | null;
  installed: PlgInstalledRef | null;
  update_available: boolean;
}

export interface PlgInstalledPlugin {
  id: string;
  plugin_id: string;
  name: string | null;
  category: PlgCategory | null;
  is_verified: boolean;
  i18n_prefix: string;
  installed_version: string;
  catalog_version: string | null;
  update_available: boolean;
  is_enabled: boolean;
  circuit_breaker_state: PlgCircuitState;
  health: PlgHealth;
  consecutive_failures: number;
  circuit_opened_at: string | null;
  installed_at: string | null;
  granted_permissions: string[];
  allowed_outbound_domains: string[];
  config_schema: PlgConfigSchema | null;
  settings: PlgSettings;
}

export interface PlgExecution {
  id: string;
  plugin_id: string;
  hook_event_name: string;
  extension_point: string | null;
  duration_ms: number;
  success: boolean;
  error_log: string | null;
  executed_at: string;
}

export interface PlgWidgetColumn {
  key: string;
  label_key: string;
}

/** A declarative widget: data only, never markup. The keys are plugin localization keys. */
export interface PlgWidget {
  id: string;
  type: PlgWidgetType;
  title_key: string;
  value?: string | null;
  unit?: string | null;
  columns?: PlgWidgetColumn[];
  rows?: Record<string, string>[];
  text_key?: string | null;
}

export interface PlgSlotPlugin {
  plugin_id: string;
  i18n_prefix: string;
  name: string;
  available: boolean;
  widgets: PlgWidget[];
}

export interface PlgSlot {
  slot: string;
  plugins: PlgSlotPlugin[];
}

export interface PlgConsent {
  accepted_permissions: string[];
  accepted_domains: string[];
}

export interface PlgInstallPayload extends PlgConsent {
  plugin_id: string;
  settings: PlgSettings;
}

export interface PlgUpgradePayload extends PlgConsent {
  accept_breaking: boolean;
  settings: PlgSettings;
}

export interface PlgCatalogFilters {
  category?: PlgCategory | null;
  search?: string | null;
  verified?: boolean | null;
  installed?: boolean | null;
  page?: number;
  per_page?: number;
}

export interface PlgLogFilters {
  plugin_id?: string | null;
  success?: boolean | null;
  page?: number;
  per_page?: number;
}
