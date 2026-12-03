import { HttpErrorResponse } from '@angular/common/http';
import {
  BsiActionType,
  BsiBalance,
  BsiBatchStatus,
  BsiColumnMappings,
  BsiDirection,
  BsiFileFormat,
  BsiLineError,
  BsiMatchField,
  BsiNumberFormat,
  BsiOverride,
  BsiParserConfig,
  BsiPreviewLine,
  BsiProblem,
  BsiProfile,
  BsiProfileDocument,
  BsiReconStatus,
  BsiRule,
  BsiRuleDraftPayload,
  BsiRulePayload,
  BsiRuleTestRequest,
  BsiRuleTestResult,
  BsiStatementField,
  BsiSuggestedMapping,
  BsiTestSample,
  BsiTotals,
  BsiWarning,
} from '@core';

/** Module key of the access map: the pages are guarded like the other treasury pages. */
export const BANK_IMPORT_MODULE = 'treasury';

/** Wait after the last keystroke before the live tester asks the API. */
export const TESTER_DEBOUNCE_MS = 300;

/** Samples the tester sends at most (the API refuses more). */
export const MAX_TEST_SAMPLES = 500;

/** Largest statement file the API accepts. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Rows of the sample table of the column mapper that are shown. */
export const SAMPLE_ROWS = 40;

/** Prefix of the translation keys the API puts in the name of a system rule. */
export const SYSTEM_RULE_KEY_PREFIX = 'BANK_IMPORT.RULE.';

export const ACCEPTED_EXTENSIONS: readonly string[] = [
  'mt940',
  'sta',
  '940',
  'swi',
  'mt942',
  'bai',
  'bai2',
  'ofx',
  'qfx',
  'qif',
  'csv',
  'tsv',
  'txt',
  'xlsx',
  'xls',
  'ods',
];

/** Value of the `nzAccept` input of the upload. */
export const ACCEPT_ATTRIBUTE = ACCEPTED_EXTENSIONS.map((extension) => `.${extension}`).join(',');

const TABULAR_EXTENSIONS: readonly string[] = ['csv', 'tsv', 'txt', 'xlsx', 'xls', 'ods'];

// --- Files ---

export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}

export type FileRefusal = 'extension' | 'size' | 'empty';

/** Why a file cannot be used (the API checks again; this spares a doomed upload), or null when it is fine. */
export function fileRefusal(
  file: Pick<File, 'name' | 'size'>,
  maxBytes: number = MAX_FILE_BYTES,
): FileRefusal | null {
  if (!ACCEPTED_EXTENSIONS.includes(extensionOf(file.name))) {
    return 'extension';
  }
  if (file.size <= 0) {
    return 'empty';
  }
  return file.size > maxBytes ? 'size' : null;
}

/** The statement format a file extension stands for; `auto` when the extension does not tell. */
export function formatOfFileName(fileName: string): BsiFileFormat | 'auto' {
  switch (extensionOf(fileName)) {
    case 'mt940':
    case 'sta':
    case '940':
    case 'swi':
      return 'mt940';
    case 'mt942':
      return 'mt942';
    case 'bai':
    case 'bai2':
      return 'bai2';
    case 'ofx':
    case 'qfx':
      return 'ofx';
    case 'qif':
      return 'qif';
    case 'csv':
    case 'tsv':
    case 'txt':
      return 'csv';
    case 'xlsx':
    case 'xls':
    case 'ods':
      return 'xlsx';
    default:
      return 'auto';
  }
}

/** Whether the reader settings and the column mapper matter: spreadsheets and delimited text only. */
export function isTabularFile(
  fileName: string,
  profileFormat: BsiFileFormat | null | undefined = null,
): boolean {
  if (profileFormat) {
    return profileFormat === 'csv' || profileFormat === 'xlsx';
  }
  return TABULAR_EXTENSIONS.includes(extensionOf(fileName));
}

// --- Refusals of the API ---

/** What a store write answers: the screens show the refusal of the API through the dictionary. */
export interface BsiOutcome {
  ok: boolean;
  /** Code of the refusal (`balance_mismatch`, ...): the text is `BANK_IMPORT.ERR.<code>`. Null on success. */
  code: string | null;
  /** Message of the refusal localised by the API (used when the dictionary has no text for the code). */
  message: string | null;
  /** Values of the placeholders of the refusal (`{discrepancy}`, `{column}`). */
  context: Record<string, string | number>;
}

export const BSI_OK: BsiOutcome = { ok: true, code: null, message: null, context: {} };

export function problemOf(error: unknown): BsiProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as BsiProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem, its `context` and the message the API localised. */
export function failureOf(error: unknown): BsiOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const text = [problem?.detail, problem?.message].find((value) => !!value?.trim()) ?? null;
  const context: Record<string, string | number> = {};

  for (const [key, value] of Object.entries(problem?.context ?? {})) {
    if (value !== null && value !== undefined) {
      context[key] = value;
    }
  }

  return { ok: false, code: problem?.code ?? null, message: text ?? firstFieldError, context };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<BsiOutcome> {
  try {
    await work();
    return BSI_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

export function errorKey(code: string | null): string {
  return code ? `BANK_IMPORT.ERR.${code}` : 'BANK_IMPORT.HINT.UNKNOWN_ERROR';
}

/**
 * The text of a refusal: the dictionary text of its code with the `context` as parameters, otherwise the message the
 * API sent, otherwise the generic text. `translate` returns the key itself when the dictionary has no text for it.
 */
export function errorText(outcome: BsiOutcome, translate: TranslateFn): string {
  if (outcome.code) {
    const key = errorKey(outcome.code);
    const text = translate(key, outcome.context);
    if (text !== key) {
      return text;
    }
  }
  return outcome.message ?? translate('BANK_IMPORT.HINT.UNKNOWN_ERROR');
}

/** Text of an error of one line of the preview (`code` or `code:detail`, already split). */
export function lineErrorText(error: BsiLineError, translate: TranslateFn): string {
  const key = errorKey(error.code);
  const text = translate(key, {
    detail: error.detail ?? '',
    column: error.detail ?? '',
    field: '',
  });
  return text === key && error.detail ? `${error.code}: ${error.detail}` : text;
}

export function warningText(warning: BsiWarning, translate: TranslateFn): string {
  const key = `BANK_IMPORT.WARN.${warning.code}`;
  const text = translate(key, { detail: warning.detail ?? '' });
  return text === key && warning.detail ? `${warning.code}: ${warning.detail}` : text;
}

// --- Rules and profiles that the API names with a dictionary key ---

/** System rules carry a translation key in `name`; the names of the rules of the company are free text. */
export function isRuleNameKey(name: string | null | undefined): boolean {
  return !!name && name.startsWith(SYSTEM_RULE_KEY_PREFIX);
}

export function ruleDisplayName(name: string | null | undefined, translate: TranslateFn): string {
  if (!name) {
    return '';
  }
  return isRuleNameKey(name) ? translate(name) : name;
}

/** Description of a profile: the text of the company profiles, the dictionary text of the system presets. */
export function profileDescription(profile: BsiProfile, translate: TranslateFn): string {
  if (profile.description) {
    return profile.description;
  }
  if (profile.is_system_preset) {
    const key = `BANK_IMPORT.PRESET.${profile.code}.DESC`;
    const text = translate(key);
    return text === key ? '' : text;
  }
  return '';
}

// --- Parser config ---

export const BSI_DELIMITER_KEYS = ['auto', 'comma', 'semicolon', 'tab', 'pipe'] as const;
export type BsiDelimiterKey = (typeof BSI_DELIMITER_KEYS)[number];

const DELIMITER_VALUES: Record<BsiDelimiterKey, string> = {
  auto: 'auto',
  comma: ',',
  semicolon: ';',
  tab: '\t',
  pipe: '|',
};

/** Dictionary key id of a delimiter value (`BANK_IMPORT.V.DELIMITER.<id>`). */
export function delimiterKeyOf(value: string | null | undefined): BsiDelimiterKey {
  const found = BSI_DELIMITER_KEYS.find((key) => DELIMITER_VALUES[key] === value);
  return found ?? 'auto';
}

export function delimiterValueOf(key: BsiDelimiterKey): string {
  return DELIMITER_VALUES[key];
}

/** Number formats the API lists in its meta; used until the meta is loaded. */
export const FALLBACK_NUMBER_FORMATS: readonly BsiNumberFormat[] = [
  { id: 'swiss', decimal_separator: '.', thousands_separator: "'" },
  { id: 'european', decimal_separator: ',', thousands_separator: '.' },
  { id: 'us', decimal_separator: '.', thousands_separator: ',' },
  { id: 'plain_comma', decimal_separator: ',', thousands_separator: null },
  { id: 'plain_dot', decimal_separator: '.', thousands_separator: null },
];

/** The preset that stands for a pair of separators, or null for a custom pair. */
export function numberFormatIdOf(
  decimal: string | null | undefined,
  thousands: string | null | undefined,
  formats: readonly BsiNumberFormat[] = FALLBACK_NUMBER_FORMATS,
): string | null {
  const wantedDecimal = decimal ?? '.';
  const wantedThousands = thousands === undefined || thousands === '' ? null : thousands;
  const found = formats.find(
    (format) =>
      format.decimal_separator === wantedDecimal &&
      (format.thousands_separator ?? null) === wantedThousands,
  );
  return found ? `${found.id}` : null;
}

/** Applies a preset: the separators it stands for, or the config unchanged when the id is unknown. */
export function applyNumberFormat(
  config: BsiParserConfig,
  id: string,
  formats: readonly BsiNumberFormat[] = FALLBACK_NUMBER_FORMATS,
): BsiParserConfig {
  const format = formats.find((candidate) => `${candidate.id}` === id);
  if (!format) {
    return config;
  }
  return {
    ...config,
    decimal_separator: format.decimal_separator,
    thousands_separator: format.thousands_separator,
  };
}

export function defaultParserConfig(): BsiParserConfig {
  return {
    encoding: 'auto',
    delimiter: 'auto',
    enclosure: '"',
    escape: '\\',
    header_row_index: 0,
    skip_footer_rows: 0,
    date_format: 'auto',
    decimal_separator: ',',
    thousands_separator: '.',
    amount_mode: 'single_signed',
    column_mappings: {},
    sign_values: { credit: [], debit: [] },
    fee_mode: 'net_in_amount',
    currency: null,
    opening_balance_cell: null,
    closing_balance_cell: null,
    sheet_index: 0,
    skip_row_pattern: null,
    invert_sign: false,
  };
}

/** The config of a profile completed with the defaults (profiles may omit the settings they do not use). */
export function withDefaults(config: BsiParserConfig | null | undefined): BsiParserConfig {
  const base = defaultParserConfig();
  return {
    ...base,
    ...stripNulls(config ?? {}),
    column_mappings: { ...(config?.column_mappings ?? {}) },
    sign_values: {
      credit: [...(config?.sign_values?.credit ?? [])],
      debit: [...(config?.sign_values?.debit ?? [])],
    },
  };
}

function stripNulls(config: BsiParserConfig): BsiParserConfig {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    if (value !== null && value !== undefined) {
      result[key] = value;
    }
  }
  return result as BsiParserConfig;
}

/** Sends blank text settings as null and drops the mappings left empty. */
export function cleanParserConfig(config: BsiParserConfig): BsiParserConfig {
  const mappings: BsiColumnMappings = {};
  for (const [field, value] of Object.entries(config.column_mappings ?? {})) {
    if (value !== undefined && value !== null && value !== '') {
      mappings[field as BsiStatementField] = value;
    }
  }
  const blank = (value: string | null | undefined): string | null =>
    value === undefined || value === null || value.trim() === '' ? null : value.trim();

  return {
    ...config,
    currency: blank(config.currency)?.toUpperCase() ?? null,
    opening_balance_cell: blank(config.opening_balance_cell),
    closing_balance_cell: blank(config.closing_balance_cell),
    skip_row_pattern: blank(config.skip_row_pattern),
    column_mappings: mappings,
  };
}

/** Applies the mapping the API suggested to the reader settings. */
export function applySuggested(
  config: BsiParserConfig,
  suggested: BsiSuggestedMapping | null | undefined,
): BsiParserConfig {
  if (!suggested) {
    return config;
  }
  return {
    ...config,
    header_row_index: suggested.header_row_index,
    date_format: suggested.date_format ?? config.date_format,
    column_mappings: { ...suggested.column_mappings },
  };
}

// --- Column mapper ---

/** Title of each column: the cell of the header row, the placeholder `#n` when there is no header or the cell is empty. */
export function columnTitles(
  rows: readonly (readonly string[])[],
  headerRowIndex: number,
): string[] {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const header = headerRowIndex >= 0 ? (rows[headerRowIndex] ?? []) : [];
  return Array.from({ length: width }, (_, column) => {
    const title = (header[column] ?? '').trim();
    return title === '' ? `#${column + 1}` : title;
  });
}

function mappingMatchesColumn(
  value: string | number | undefined,
  column: number,
  title: string,
): boolean {
  if (value === undefined || value === null) {
    return false;
  }
  if (typeof value === 'number') {
    return value === column;
  }
  return value
    .split('|')
    .some((alternative) => alternative.trim().toLowerCase() === title.trim().toLowerCase());
}

/** The statement field a column is mapped to, or null. */
export function fieldOfColumn(
  mappings: BsiColumnMappings | null | undefined,
  titles: readonly string[],
  column: number,
): BsiStatementField | null {
  const title = titles[column] ?? '';
  for (const [field, value] of Object.entries(mappings ?? {})) {
    if (mappingMatchesColumn(value, column, title)) {
      return field as BsiStatementField;
    }
  }
  return null;
}

/**
 * Maps a column to a statement field (or clears it with null). A field has one column and a column has one field, so
 * the previous holder of the field and the previous field of the column are released first. Without a header row the
 * mapping is the column index, otherwise the header title.
 */
export function assignColumn(
  mappings: BsiColumnMappings | null | undefined,
  field: BsiStatementField | null,
  column: number,
  titles: readonly string[],
  headerRowIndex: number,
): BsiColumnMappings {
  const next: BsiColumnMappings = {};
  for (const [existing, value] of Object.entries(mappings ?? {})) {
    if (existing === field) {
      continue;
    }
    if (mappingMatchesColumn(value, column, titles[column] ?? '')) {
      continue;
    }
    next[existing as BsiStatementField] = value;
  }
  if (field) {
    next[field] = headerRowIndex >= 0 ? (titles[column] ?? column) : column;
  }
  return next;
}

/** Statement fields still missing for the amount mode and the booking date (the preview needs them). */
export function missingMappingFields(config: BsiParserConfig): BsiStatementField[] {
  const mappings = config.column_mappings ?? {};
  const has = (field: BsiStatementField): boolean =>
    mappings[field] !== undefined && mappings[field] !== null && mappings[field] !== '';
  const missing: BsiStatementField[] = [];

  if (!has('booking_date')) {
    missing.push('booking_date');
  }

  switch (config.amount_mode) {
    case 'separate_debit_credit':
      for (const field of ['debit_amount', 'credit_amount'] as const) {
        if (!has(field)) {
          missing.push(field);
        }
      }
      break;
    case 'sign_column':
      for (const field of ['amount', 'sign'] as const) {
        if (!has(field)) {
          missing.push(field);
        }
      }
      break;
    default:
      if (!has('amount')) {
        missing.push('amount');
      }
  }

  return missing;
}

/** Comma separated text of the values the sign column uses for credits or debits. */
export function signValuesText(values: readonly string[] | undefined): string {
  return (values ?? []).join(', ');
}

export function signValuesOf(text: string): string[] {
  return text
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value !== '');
}

// --- Highlighting of the live tester ---

export interface HighlightSegment {
  text: string;
  hit: boolean;
}

/**
 * Splits the text the pattern ran on around the matched part. `start` and `length` are CHARACTER (code point) offsets,
 * so the text is walked by code points, not by UTF-16 units: an emoji counts as one character like on the server.
 */
export function highlightSegments(
  text: string | null | undefined,
  start: number | null | undefined,
  length: number | null | undefined,
): HighlightSegment[] {
  const source = text ?? '';
  if (source === '') {
    return [];
  }
  if (start === null || start === undefined || length === null || length === undefined) {
    return [{ text: source, hit: false }];
  }

  const characters = Array.from(source);
  const from = Math.min(Math.max(start, 0), characters.length);
  const to = Math.min(from + Math.max(length, 0), characters.length);
  if (to <= from) {
    return [{ text: source, hit: false }];
  }

  return [
    { text: characters.slice(0, from).join(''), hit: false },
    { text: characters.slice(from, to).join(''), hit: true },
    { text: characters.slice(to).join(''), hit: false },
  ].filter((segment) => segment.text !== '');
}

/** The groups of a match that captured something, in order (`0` is the whole match). */
export function capturedGroups(result: BsiRuleTestResult): { name: string; value: string }[] {
  return Object.entries(result.groups ?? {})
    .filter((entry): entry is [string, string] => entry[1] !== null && entry[1] !== undefined)
    .map(([name, value]) => ({ name, value }));
}

// --- Balance banner ---

export type BalanceBannerKind = 'verified' | 'mismatch' | 'not_verifiable';

export interface BalanceBannerState {
  kind: BalanceBannerKind;
  alertType: 'success' | 'error' | 'info';
  /** Needs the checkbox that allows the discrepancy before the import. */
  needsConfirmation: boolean;
  discrepancy: string | null;
}

export function balanceBannerOf(balance: BsiBalance | null | undefined): BalanceBannerState | null {
  if (!balance) {
    return null;
  }
  if (balance.status === 'verified') {
    return { kind: 'verified', alertType: 'success', needsConfirmation: false, discrepancy: null };
  }
  if (balance.status === 'mismatch') {
    return {
      kind: 'mismatch',
      alertType: 'error',
      needsConfirmation: true,
      discrepancy: balance.discrepancy === null ? null : `${balance.discrepancy}`,
    };
  }
  return { kind: 'not_verifiable', alertType: 'info', needsConfirmation: false, discrepancy: null };
}

// --- Preview lines ---

export const PREVIEW_TABS = [
  'all',
  'ready',
  'duplicates',
  'direct_gl',
  'matched_refs',
  'errors',
] as const;
export type PreviewTab = (typeof PREVIEW_TABS)[number];

/** A line the commit would import: neither a duplicate nor a parse error. */
export function isLineImportable(line: BsiPreviewLine): boolean {
  return !line.is_duplicate && line.errors.length === 0;
}

export function hasExtractedRef(line: BsiPreviewLine): boolean {
  return !!(
    line.extracted_invoice_ref ||
    line.extracted_qr_scor_ref ||
    line.extracted_customer_code
  );
}

export function lineInTab(line: BsiPreviewLine, tab: PreviewTab): boolean {
  switch (tab) {
    case 'ready':
      return isLineImportable(line);
    case 'duplicates':
      return line.is_duplicate;
    case 'direct_gl':
      return line.posting_mode === 'direct_gl' && isLineImportable(line);
    case 'matched_refs':
      return hasExtractedRef(line);
    case 'errors':
      return line.errors.length > 0;
    default:
      return true;
  }
}

/** Counter of a filter tab from the totals of the preview. */
export function tabCount(totals: BsiTotals | null | undefined, tab: PreviewTab): number {
  if (!totals) {
    return 0;
  }
  switch (tab) {
    case 'ready':
      return totals.ready;
    case 'duplicates':
      return totals.duplicates;
    case 'direct_gl':
      return totals.direct_gl;
    case 'matched_refs':
      return totals.matched_refs;
    case 'errors':
      return totals.errors;
    default:
      return totals.all;
  }
}

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Colour class of a signed amount. */
export function amountTone(
  amount: string | number | null | undefined,
): 'negative' | 'positive' | 'zero' {
  const value = toNumber(amount);
  if (value < 0) {
    return 'negative';
  }
  return value > 0 ? 'positive' : 'zero';
}

/** A line the user changed by hand (or the rules changed) shows its mode; a ready line without a match stays in the queue. */
export function postingModeOf(
  line: BsiPreviewLine,
  overrides: Record<number, BsiOverride>,
): string {
  return overrides[line.line_number]?.posting_mode ?? line.posting_mode;
}

// --- Overrides ---

/** Overrides of the preview and the commit, ordered by line. */
export function overridesList(map: Record<number, BsiOverride>): BsiOverride[] {
  return Object.values(map).sort((left, right) => left.line_number - right.line_number);
}

/** Merges a change into the override of its line; an override that changes nothing is dropped. */
export function mergeOverride(
  map: Record<number, BsiOverride>,
  patch: BsiOverride,
): Record<number, BsiOverride> {
  const merged: BsiOverride = { ...(map[patch.line_number] ?? {}), ...patch };
  const next = { ...map };

  if (
    merged.posting_mode === undefined &&
    merged.rule === undefined &&
    merged.remember === undefined
  ) {
    delete next[patch.line_number];
  } else {
    next[patch.line_number] = merged;
  }

  return next;
}

export type OverrideIssue = 'gl_required' | null;

/** A line posted straight to the ledger needs the target account, except for the bank fees. */
export function overrideIssue(
  override: Pick<BsiOverride, 'posting_mode' | 'target_gl_account_id'>,
  line: BsiPreviewLine,
): OverrideIssue {
  if (override.posting_mode !== 'direct_gl') {
    return null;
  }
  const isFee = line.rule_matches.some((match) => match.action_type === 'extract_bank_fee');
  return !override.target_gl_account_id && !isFee ? 'gl_required' : null;
}

// --- Rule drafts ---

/** Form shape of a rule: text inputs stay text until `rulePayloadOf` types them. */
export interface RuleDraft {
  name: string;
  match_field: BsiMatchField;
  pattern: string;
  action_type: BsiActionType;
  extraction_group: string;
  direction: BsiDirection;
  min_amount: number | null;
  max_amount: number | null;
  currency: string;
  target_gl_account_id: string | null;
  stop_on_match: boolean;
  is_active: boolean;
  bank_expense: boolean;
  priority: number | null;
}

export function blankRuleDraft(): RuleDraft {
  return {
    name: '',
    match_field: 'description',
    pattern: '',
    action_type: 'extract_invoice_ref',
    extraction_group: '',
    direction: 'any',
    min_amount: null,
    max_amount: null,
    currency: '',
    target_gl_account_id: null,
    stop_on_match: false,
    is_active: true,
    bank_expense: false,
    priority: null,
  };
}

export function draftOfRule(rule: BsiRule): RuleDraft {
  return {
    name: rule.name,
    match_field: rule.match_field,
    pattern: rule.pattern,
    action_type: rule.action_type,
    extraction_group:
      rule.extraction_group === null || rule.extraction_group === undefined
        ? ''
        : `${rule.extraction_group}`,
    direction: rule.conditions?.direction ?? 'any',
    min_amount: numberOrNull(rule.conditions?.min_amount),
    max_amount: numberOrNull(rule.conditions?.max_amount),
    currency: rule.conditions?.currency ?? '',
    target_gl_account_id: rule.target_gl_account_id,
    stop_on_match: rule.stop_on_match,
    is_active: rule.is_active,
    bank_expense: rule.booking_template?.category === 'bank_expense',
    priority: rule.priority,
  };
}

export function numberOrNull(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Escapes the characters that mean something in a regular expression. */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/** A draft that starts from a line of the preview: the pattern is the counterparty (or the start of the text). */
export function draftOfLine(line: BsiPreviewLine): RuleDraft {
  const seed = (line.counterparty_name ?? line.description ?? '').trim().slice(0, 40);
  const posting = line.posting_mode;
  return {
    ...blankRuleDraft(),
    name: seed,
    match_field: line.counterparty_name ? 'counterparty_name' : 'description',
    pattern: seed === '' ? '' : escapeRegex(seed),
    action_type:
      posting === 'direct_gl'
        ? 'direct_gl_posting'
        : posting === 'ignored'
          ? 'ignore_line'
          : 'extract_invoice_ref',
    target_gl_account_id: line.target_gl_account_id,
    direction: toNumber(line.amount) < 0 ? 'debit' : 'credit',
  };
}

/** A rule needs a ledger account when it posts straight to the ledger, unless it books a bank expense. */
export function ruleNeedsGl(draft: Pick<RuleDraft, 'action_type' | 'bank_expense'>): boolean {
  return (
    (draft.action_type === 'direct_gl_posting' || draft.action_type === 'fx_difference') &&
    !draft.bank_expense
  );
}

export function isRuleDraftValid(draft: RuleDraft): boolean {
  if (draft.name.trim() === '' || draft.pattern.trim() === '') {
    return false;
  }
  return !ruleNeedsGl(draft) || !!draft.target_gl_account_id;
}

function extractionGroupOf(text: string): number | string | null {
  const trimmed = text.trim();
  if (trimmed === '') {
    return null;
  }
  return /^\d+$/.test(trimmed) ? Number.parseInt(trimmed, 10) : trimmed;
}

/** The fragment of a rule the tester, the overrides and the learn call understand. */
export function draftPayloadOf(draft: RuleDraft): BsiRuleDraftPayload {
  const hasConditions =
    draft.direction !== 'any' ||
    draft.min_amount !== null ||
    draft.max_amount !== null ||
    draft.currency.trim() !== '';

  const payload: BsiRuleDraftPayload = {
    name: draft.name.trim() === '' ? undefined : draft.name.trim(),
    match_field: draft.match_field,
    pattern: draft.pattern,
    action_type: draft.action_type,
    extraction_group: extractionGroupOf(draft.extraction_group),
    conditions: hasConditions
      ? {
          direction: draft.direction,
          min_amount: draft.min_amount,
          max_amount: draft.max_amount,
          currency: draft.currency.trim() === '' ? null : draft.currency.trim().toUpperCase(),
        }
      : null,
    target_gl_account_id: draft.target_gl_account_id,
    booking_template: draft.bank_expense ? { category: 'bank_expense' } : null,
  };

  return payload;
}

/** Body of POST / PUT bank-regex-rules. */
export function rulePayloadOf(draft: RuleDraft, profileId: string | null): BsiRulePayload {
  const fragment = draftPayloadOf(draft);
  return {
    bank_import_profile_id: profileId,
    name: draft.name.trim(),
    is_active: draft.is_active,
    stop_on_match: draft.stop_on_match,
    match_field: fragment.match_field,
    pattern: fragment.pattern,
    conditions: fragment.conditions ?? null,
    action_type: fragment.action_type,
    extraction_group: fragment.extraction_group ?? null,
    target_gl_account_id: fragment.target_gl_account_id ?? null,
    booking_template: fragment.booking_template ?? null,
    ...(draft.priority === null ? {} : { priority: draft.priority }),
  };
}

/** Samples of the tester: the lines of the current preview (capped at the maximum the API accepts). */
export function testSamplesOf(
  lines: readonly BsiPreviewLine[],
  max: number = MAX_TEST_SAMPLES,
): BsiTestSample[] {
  return lines.slice(0, max).map((line) => ({
    index: line.line_number,
    description: line.description ?? '',
    reference: line.external_tx_ref,
    counterparty_name: line.counterparty_name,
    counterparty_iban: line.counterparty_iban,
    amount: line.amount,
    currency: line.currency,
  }));
}

/** Body of the live tester, or null while there is nothing to test (empty pattern, no samples). */
export function ruleTestRequestOf(
  draft: RuleDraft,
  samples: readonly BsiTestSample[],
): BsiRuleTestRequest | null {
  if (draft.pattern.trim() === '' || samples.length === 0) {
    return null;
  }
  return {
    rule: draftPayloadOf(draft),
    samples: samples.slice(0, MAX_TEST_SAMPLES),
  };
}

// --- Profiles ---

/** Code of a new profile from its name: upper case words joined by underscores. */
export function profileCodeOf(name: string, suffix = ''): string {
  const base = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return [base === '' ? 'PROFILE' : base, suffix].filter((part) => part !== '').join('_');
}

export function exportFileName(document: BsiProfileDocument): string {
  return `${document.profile.code.toLowerCase()}.bank-profile.json`;
}

/** Reads the text of an exported profile; null when it is not one. */
export function parseProfileDocument(text: string): BsiProfileDocument | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object') {
      return null;
    }
    const candidate = parsed as Partial<BsiProfileDocument>;
    if (typeof candidate.version !== 'number' || !candidate.profile || !candidate.profile.code) {
      return null;
    }
    return { ...candidate, rules: candidate.rules ?? [] } as BsiProfileDocument;
  } catch {
    return null;
  }
}

// --- Colours ---

export function batchStatusColor(status: BsiBatchStatus | string): string {
  switch (status) {
    case 'reconciled':
      return 'green';
    case 'imported':
      return 'blue';
    case 'partially_imported':
      return 'orange';
    case 'failed':
      return 'red';
    default:
      return 'default';
  }
}

export function reconStatusColor(status: BsiReconStatus | string): string {
  switch (status) {
    case 'auto_matched':
    case 'manually_matched':
      return 'green';
    case 'posted_direct':
      return 'cyan';
    case 'ignored':
      return 'default';
    default:
      return 'gold';
  }
}

export function providerColor(provider: string): string {
  switch (provider) {
    case 'credit_card':
      return 'purple';
    case 'fintech':
      return 'geekblue';
    case 'psp':
      return 'magenta';
    default:
      return 'blue';
  }
}

// --- Mapping texts of the profile form ---

/** One text input per statement field: the header title(s) (`Header A|Header B`) or the column index. */
export type MappingTexts = Partial<Record<BsiStatementField, string>>;

export function mappingTextsOf(mappings: BsiColumnMappings | null | undefined): MappingTexts {
  const texts: MappingTexts = {};
  for (const [field, value] of Object.entries(mappings ?? {})) {
    if (value !== undefined && value !== null) {
      texts[field as BsiStatementField] = `${value}`;
    }
  }
  return texts;
}

/** Digits are a column index; anything else is the header title(s); blank inputs are dropped. */
export function mappingsOfTexts(texts: MappingTexts): BsiColumnMappings {
  const mappings: BsiColumnMappings = {};
  for (const [field, raw] of Object.entries(texts)) {
    const text = (raw ?? '').trim();
    if (text === '') {
      continue;
    }
    mappings[field as BsiStatementField] = /^\d+$/.test(text) ? Number.parseInt(text, 10) : text;
  }
  return mappings;
}

/** `yyyy-MM-dd` of a date in local time (the filters of the history take plain dates). */
export function isoDateOf(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Samples typed by hand (one line of text each) for the tester of the management page. */
export function manualSamplesOf(text: string, max: number = MAX_TEST_SAMPLES): BsiTestSample[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .slice(0, max)
    .map((description, index) => ({ index: index + 1, description }));
}
