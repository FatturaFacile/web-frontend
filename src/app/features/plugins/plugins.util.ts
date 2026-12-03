import { HttpErrorResponse } from '@angular/common/http';
import {
  PlgCatalogPlugin,
  PlgCircuitState,
  PlgConfigSchema,
  PlgHealth,
  PlgProblem,
  PlgRisk,
  PlgSchemaProperty,
  PlgSettings,
  PlgSettingValue,
} from '@core';

/** Module key of the access rules (config/permissions.php `plugins`) and of the feature flag. */
export const PLUGINS_MODULE = 'plugins';

/** The server shows a stored secret as this mask and keeps the stored value when it is sent back unchanged. */
export const PLUGIN_SECRET_MASK = '********';

// --- Outcome of a write ---

export interface PlgOutcome {
  ok: boolean;
  /** Stable code of the refusal (`PLUGINS.ERR.<code>`). */
  code: string | null;
  /** Text the API localised for the refusal. */
  message: string | null;
  /** Values of the placeholders of the refusal. */
  context: Record<string, string | number>;
}

export const PLG_OK: PlgOutcome = { ok: true, code: null, message: null, context: {} };

export function problemOf(error: unknown): PlgProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as PlgProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): PlgOutcome {
  const problem = problemOf(error);
  const text = [problem?.detail, problem?.message].find((value) => !!value?.trim()) ?? null;
  const context: Record<string, string | number> = {};

  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    if (typeof value === 'string' || typeof value === 'number') {
      context[key] = value;
    }
  }

  return { ok: false, code: problem?.code ?? null, message: text, context };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<PlgOutcome> {
  try {
    await work();
    return PLG_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/**
 * The text of a refusal: the dictionary text of its code, otherwise the message the API sent, otherwise the generic text.
 * `translate` returns the key itself when the dictionary has no text for it.
 */
export function errorText(
  outcome: PlgOutcome,
  translate: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (outcome.code) {
    const key = `PLUGINS.ERR.${outcome.code}`;
    const text = translate(key, outcome.context);
    if (text !== key) {
      return text;
    }
  }

  return outcome.message ?? translate('PLUGINS.MSG.error');
}

// --- Dictionary keys ---

/** Localization key of a plugin text: the plugin bundle is registered under the prefix the API sends (`PLG.<plugin id>.`). */
export function pluginText(prefix: string, key: string): string {
  return `${prefix}${key}`;
}

export const permissionKey = (scope: string): string => `PLUGINS.PERM.${scope}`;
export const permissionHelpKey = (scope: string): string => `PLUGINS.PERM_DESC.${scope}`;
export const riskKey = (risk: PlgRisk): string => `PLUGINS.RISK.${risk}`;
export const categoryKey = (category: string): string => `PLUGINS.CATEGORY.${category}`;
export const hookKey = (event: string): string => `PLUGINS.HOOK.${event.replaceAll('.', '_')}`;
export const slotKey = (slot: string): string => `PLUGINS.SLOT_NAME.${slot.replaceAll('.', '_')}`;
export const extensionKey = (point: string): string => `PLUGINS.EXT.${point}`;
export const circuitKey = (state: PlgCircuitState): string => `PLUGINS.HEALTH.state_${state}`;
export const circuitHelpKey = (state: PlgCircuitState): string =>
  `PLUGINS.HEALTH.state_help_${state}`;

// --- Colours ---

export function riskColor(risk: PlgRisk): 'green' | 'orange' | 'red' {
  return risk === 'low' ? 'green' : risk === 'medium' ? 'orange' : 'red';
}

export function healthColor(health: PlgHealth): 'green' | 'orange' | 'red' {
  return health === 'healthy' ? 'green' : health === 'recovering' ? 'orange' : 'red';
}

export function highestRisk(risks: readonly PlgRisk[]): PlgRisk {
  return risks.includes('high') ? 'high' : risks.includes('medium') ? 'medium' : 'low';
}

// --- Versions ---

/** A new major version may break the plugin: the administrator has to accept it. */
export function isMajorChange(from: string, to: string): boolean {
  return majorOf(from) !== majorOf(to);
}

function majorOf(version: string): number {
  const major = Number.parseInt(version.split('.')[0] ?? '', 10);
  return Number.isFinite(major) ? major : 0;
}

/** The consent payload of a catalog plugin: exactly the scopes and hosts it requests. */
export function consentOf(plugin: PlgCatalogPlugin): {
  accepted_permissions: string[];
  accepted_domains: string[];
} {
  return {
    accepted_permissions: plugin.required_permissions.map((permission) => permission.scope),
    accepted_domains: [...plugin.allowed_outbound_domains],
  };
}

// --- Dynamic settings form ---

export type PlgFieldKind = 'text' | 'secret' | 'number' | 'switch' | 'select';

export interface PlgField {
  name: string;
  kind: PlgFieldKind;
  type: PlgSchemaProperty['type'];
  /** Plugin localization key of the label (the schema `title`), or the property name when the plugin gave none. */
  labelKey: string;
  helpKey: string | null;
  required: boolean;
  options: PlgSettingValue[];
  property: PlgSchemaProperty;
}

export function fieldKindOf(property: PlgSchemaProperty): PlgFieldKind {
  if (property.enum && property.enum.length > 0) {
    return 'select';
  }
  if (property.type === 'boolean') {
    return 'switch';
  }
  if (property.type === 'integer' || property.type === 'number') {
    return 'number';
  }
  return property['x-secret'] === true ? 'secret' : 'text';
}

/** The fields of the form of a schema, in the order of its properties. */
export function settingFields(schema: PlgConfigSchema | null): PlgField[] {
  if (!schema) {
    return [];
  }

  const required = new Set(schema.required ?? []);

  return Object.entries(schema.properties).map(([name, property]) => ({
    name,
    kind: fieldKindOf(property),
    type: property.type,
    labelKey: property.title ?? name,
    helpKey: property.description ?? null,
    required: required.has(name),
    options: property.enum ?? [],
    property,
  }));
}

/** The values to start the form with: the stored ones, completed with the defaults of the schema. */
export function initialSettings(
  schema: PlgConfigSchema | null,
  current: PlgSettings = {},
): Record<string, PlgSettingValue | null> {
  const values: Record<string, PlgSettingValue | null> = {};

  for (const field of settingFields(schema)) {
    const stored = current[field.name];
    values[field.name] =
      stored ?? field.property.default ?? (field.kind === 'switch' ? false : null);
  }

  return values;
}

export interface PlgFieldError {
  /** Dictionary key of the text (`PLUGINS.CONFIG.err_*`). */
  key: string;
  params: Record<string, string | number>;
}

/** The client side check of one field: the same rules as the server, so the administrator sees the mistake before the request. */
export function fieldError(
  field: PlgField,
  value: PlgSettingValue | null | undefined,
): PlgFieldError | null {
  const empty = value === null || value === undefined || value === '';

  if (empty) {
    return field.required ? { key: 'PLUGINS.CONFIG.err_required', params: {} } : null;
  }

  const property = field.property;

  if (property.enum && !property.enum.includes(value)) {
    return { key: 'PLUGINS.CONFIG.err_enum', params: {} };
  }

  if (property.type === 'string') {
    return stringError(property, value);
  }

  if (property.type === 'boolean') {
    return typeof value === 'boolean' ? null : { key: 'PLUGINS.CONFIG.err_type', params: {} };
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return { key: 'PLUGINS.CONFIG.err_type', params: {} };
  }

  if (property.type === 'integer' && !Number.isInteger(value)) {
    return { key: 'PLUGINS.CONFIG.err_type', params: {} };
  }

  if (property.minimum !== undefined && value < property.minimum) {
    return { key: 'PLUGINS.CONFIG.err_minimum', params: { limit: property.minimum } };
  }

  if (property.maximum !== undefined && value > property.maximum) {
    return { key: 'PLUGINS.CONFIG.err_maximum', params: { limit: property.maximum } };
  }

  return null;
}

function stringError(property: PlgSchemaProperty, value: PlgSettingValue): PlgFieldError | null {
  if (typeof value !== 'string') {
    return { key: 'PLUGINS.CONFIG.err_type', params: {} };
  }

  // A secret shown as the mask is the stored value: it passes without being checked again.
  if (property['x-secret'] === true && value === PLUGIN_SECRET_MASK) {
    return null;
  }

  if (property.minLength !== undefined && value.length < property.minLength) {
    return { key: 'PLUGINS.CONFIG.err_min_length', params: { limit: property.minLength } };
  }

  if (property.maxLength !== undefined && value.length > property.maxLength) {
    return { key: 'PLUGINS.CONFIG.err_max_length', params: { limit: property.maxLength } };
  }

  if (property.pattern !== undefined && !safeRegex(property.pattern).test(value)) {
    return { key: 'PLUGINS.CONFIG.err_pattern', params: {} };
  }

  if (property.format === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return { key: 'PLUGINS.CONFIG.err_email', params: {} };
  }

  if (property.format === 'uri' && !/^https:\/\/[^\s/$.?#][^\s]*$/i.test(value)) {
    return { key: 'PLUGINS.CONFIG.err_uri', params: {} };
  }

  return null;
}

function safeRegex(pattern: string): RegExp {
  try {
    return new RegExp(pattern, 'u');
  } catch {
    return /^$/;
  }
}

/** The errors of every field of the form, by property name. */
export function settingsErrors(
  schema: PlgConfigSchema | null,
  values: Record<string, PlgSettingValue | null>,
): Record<string, PlgFieldError> {
  const errors: Record<string, PlgFieldError> = {};

  for (const field of settingFields(schema)) {
    const error = fieldError(field, values[field.name]);
    if (error) {
      errors[field.name] = error;
    }
  }

  return errors;
}

/** The payload to send: blank optional values are left out, the server completes them with its defaults. */
export function settingsPayload(
  schema: PlgConfigSchema | null,
  values: Record<string, PlgSettingValue | null>,
): PlgSettings {
  const payload: PlgSettings = {};

  for (const field of settingFields(schema)) {
    const value = values[field.name];
    if (value !== null && value !== undefined && value !== '') {
      payload[field.name] = value;
    }
  }

  return payload;
}

// --- Execution log ---

/** First line of an error log: the summary shown in the table before the stack trace is expanded. */
export function firstLine(text: string | null): string {
  return (text ?? '').split(/\r?\n/, 1)[0] ?? '';
}
