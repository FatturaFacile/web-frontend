import { HttpErrorResponse } from '@angular/common/http';
import {
  FxpAlertStatus,
  FxpBreachProposal,
  FxpCorridorPayload,
  FxpCorridorRule,
  FxpCorridorStatus,
  FxpCurrency,
  FxpFxSource,
  FxpMargin,
  FxpMarginDocument,
  FxpMarginDocumentLine,
  FxpMarginStatus,
  FxpPegSource,
  FxpPriceList,
  FxpPriceListPayload,
  FxpPriceTier,
  FxpPriceTierPayload,
  FxpProblem,
  FxpProposalStatus,
  FxpRepriceAction,
  FxpRoundingDirection,
  FxpRoundingPreviewPayload,
  FxpRoundingProfile,
  FxpRoundingProfilePayload,
  FxpRoundingStrategy,
} from '@core';

/** Module keys of the access map (`MODULE_ACCESS`): the price list screens and the margin guard of quotes and orders. */
export const FXP_MODULE = 'fx_pricing';
export const FXP_GUARD_MODULE = 'fx_pricing_guard';

/** Wait after the last keystroke before the live rounding tester asks the API. */
export const PREVIEW_DEBOUNCE_MS = 350;

/** Code of the refusal of the API when a quote or an order is approved, accepted or confirmed below the minimum margin. */
export const MARGIN_REFUSAL_CODE = 'margin_below_minimum';

/** Dictionary key of the placeholder shown when a value is absent. */
export const NO_VALUE = '—';

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API through the dictionary. */
export interface FxpOutcome {
  ok: boolean;
  /** Code of the refusal (`code_taken`, ...): the text is `FXP.ERR.<code>`. Null on success. */
  code: string | null;
  /** Message of the refusal, localised by the API (used when the dictionary has no text for the code). */
  message: string | null;
  /** Values of the placeholders of the refusal. */
  context: Record<string, string | number>;
}

export const FXP_OK: FxpOutcome = { ok: true, code: null, message: null, context: {} };

/** What a screen shows after a write: a success text key or the refusal of the API. */
export interface FxpFeedback {
  type: 'success' | 'error';
  /** Dictionary key of the success message. */
  key: string;
  outcome: FxpOutcome;
}

export function problemOf(error: unknown): FxpProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as FxpProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): FxpOutcome {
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
export async function attempt(work: () => Promise<unknown>): Promise<FxpOutcome> {
  try {
    await work();
    return FXP_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: FxpOutcome, successKey: string): FxpFeedback {
  return { type: outcome.ok ? 'success' : 'error', key: successKey, outcome };
}

/** Key of the dictionary text of a refusal code of the API. */
export function errorKey(code: string | null): string {
  return code ? `FXP.ERR.${code}` : 'FXP.UI.feedback.unknown';
}

/**
 * The text of a refusal: the dictionary text of its code, otherwise the message the API sent, otherwise the generic text.
 * `translate` returns the key itself when the dictionary has no text for it.
 */
export function errorText(
  outcome: FxpOutcome,
  translate: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (outcome.code) {
    const key = errorKey(outcome.code);
    const text = translate(key, outcome.context);
    if (text !== key) {
      return text;
    }
  }

  return outcome.message ?? translate('FXP.UI.feedback.unknown');
}

/** Whether an HTTP error is the refusal of the margin guard (HTTP 422 `margin_below_minimum`). */
export function isMarginRefusal(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.status === 422 &&
    problemOf(error)?.code === MARGIN_REFUSAL_CODE
  );
}

// --- Values (display only: the client never does arithmetic on prices, rates or percentages) ---

const DECIMAL_TEXT = /^-?\d+(\.\d+)?$/;

/** Whether a text is an exact decimal number. */
export function isDecimalText(value: string | null | undefined): value is string {
  return typeof value === 'string' && DECIMAL_TEXT.test(value);
}

/**
 * An exact decimal of the API shown with its meaningful decimals: trailing zeros beyond `minDecimals` are dropped and the
 * decimals are padded to `minDecimals` (`47.8300` -> `47.83`, `12` -> `12.00`). Pure text handling, no rounding.
 */
export function plainDecimal(value: string | number | null | undefined, minDecimals = 2): string {
  if (value === null || value === undefined || value === '') {
    return NO_VALUE;
  }
  const text = typeof value === 'number' ? String(value) : value.trim();
  if (!DECIMAL_TEXT.test(text)) {
    return text;
  }
  const [whole, fraction = ''] = text.split('.');
  let decimals = fraction;
  while (decimals.length > minDecimals && decimals.endsWith('0')) {
    decimals = decimals.slice(0, -1);
  }
  decimals = decimals.padEnd(minDecimals, '0');
  return decimals === '' ? whole : `${whole}.${decimals}`;
}

/** A percentage of the API: `plainDecimal` with the percent sign. */
export function percentText(value: string | number | null | undefined, minDecimals = 2): string {
  const text = plainDecimal(value, minDecimals);
  return text === NO_VALUE ? text : `${text} %`;
}

/** A money value with its currency code (`47.83 CHF`). */
export function moneyText(
  value: string | number | null | undefined,
  currency: string | null,
): string {
  const text = plainDecimal(value, 2);
  return text === NO_VALUE || !currency ? text : `${text} ${currency}`;
}

/** An exchange rate keeps four decimals at least (`0.9432`). */
export function rateText(value: string | number | null | undefined): string {
  return plainDecimal(value, 4);
}

/** Direction of a signed decimal of the API: the arrow carries it, so that the colour is not the only signal. */
export function signOf(value: string | null | undefined): 'up' | 'down' | 'flat' {
  if (!isDecimalText(value)) {
    return 'flat';
  }
  if (/^-?0+(\.0*)?$/.test(value)) {
    return 'flat';
  }
  return value.startsWith('-') ? 'down' : 'up';
}

/** A signed percentage with an explicit plus sign for increases (`+1.25 %`). */
export function signedPercentText(value: string | null | undefined): string {
  const text = percentText(value);
  return text !== NO_VALUE && signOf(value) === 'up' ? `+${text}` : text;
}

/** A finite number for a typed form value, or null for a blank field (the typed value is sent as it is). */
export function numberOrNull(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** Value of a `date` input for an ISO date or timestamp ('' when blank). */
export function dateInputOf(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : '';
}

// --- Colours (tags always carry a text label too, colour is never the only signal) ---

export function corridorColor(status: FxpCorridorStatus | null | undefined): string {
  switch (status) {
    case 'IN_CORRIDOR':
      return 'green';
    case 'WARNING':
      return 'orange';
    case 'BREACH_PROPOSAL_READY':
      return 'red';
    default:
      return 'default';
  }
}

export function marginColor(status: FxpMarginStatus | null | undefined): string {
  switch (status) {
    case 'OK':
      return 'green';
    case 'BREACHED':
      return 'error';
    default:
      return 'default';
  }
}

export function proposalColor(status: FxpProposalStatus): string {
  return status === 'PENDING' ? 'red' : status === 'APPLIED' ? 'green' : 'default';
}

export function alertColor(status: FxpAlertStatus | null | undefined): string {
  switch (status) {
    case 'BLOCKED':
      return 'error';
    case 'APPROVED_OVERRIDE':
      return 'green';
    case 'REJECTED':
      return 'volcano';
    default:
      return 'default';
  }
}

export function repriceActionColor(action: FxpRepriceAction): string {
  switch (action) {
    case 'UPDATE':
      return 'blue';
    case 'KEEP_OVERRIDE':
      return 'gold';
    case 'RECALCULATE_OVERRIDE':
      return 'purple';
    default:
      return 'default';
  }
}

// --- Price lists ---

/** Whether a corridor status needs the attention of the user (the banner of the price list). */
export function needsRepricing(list: Pick<FxpPriceList, 'pending_proposal'>): boolean {
  return list.pending_proposal !== null && list.pending_proposal.status === 'PENDING';
}

/**
 * Name of a rounding profile or of a price list: the dictionary text of the key of a shipped one (`FXP.ROUNDING.<CODE>`), the stored name
 * otherwise. `translate` returns the key itself when the dictionary has no text for it.
 */
export function nameOf(
  item: { name: string; name_key: string | null },
  translate: (key: string) => string,
): string {
  if (item.name_key) {
    const text = translate(item.name_key);
    if (text !== item.name_key) {
      return text;
    }
  }
  return item.name;
}

/** Editable copy of a price list (dates are the values of the native date inputs). */
export interface FxpPriceListFormValue {
  code: string;
  name: string;
  peg_source_type: FxpPegSource;
  base_price_list_id: string | null;
  base_currency: FxpCurrency;
  target_currency: FxpCurrency;
  pegged_fx_rate: number | null;
  fx_source: FxpFxSource;
  markup_percentage: number | null;
  rounding_profile_id: string | null;
  min_margin_percentage: number | null;
  fx_clause_enabled: boolean;
  fx_clause_threshold_pct: number | null;
  fx_clause_template_key: string;
  valid_from: string;
  valid_to: string;
  is_active: boolean;
}

export function blankPriceListForm(
  baseCurrency: FxpCurrency = 'EUR',
  targetCurrency: FxpCurrency = 'CHF',
  clauseTemplateKey = '',
): FxpPriceListFormValue {
  return {
    code: '',
    name: '',
    peg_source_type: 'BASE_PRICE_LIST',
    base_price_list_id: null,
    base_currency: baseCurrency,
    target_currency: targetCurrency,
    pegged_fx_rate: null,
    fx_source: 'SNB_BNS',
    markup_percentage: null,
    rounding_profile_id: null,
    min_margin_percentage: null,
    fx_clause_enabled: false,
    fx_clause_threshold_pct: null,
    fx_clause_template_key: clauseTemplateKey,
    valid_from: '',
    valid_to: '',
    is_active: true,
  };
}

export function priceListFormOf(list: FxpPriceList): FxpPriceListFormValue {
  return {
    code: list.code,
    name: list.name,
    peg_source_type: list.peg_source_type,
    base_price_list_id: list.base_price_list_id,
    base_currency: list.base_currency,
    target_currency: list.target_currency,
    pegged_fx_rate: numberOrNull(list.pegged_fx_rate),
    fx_source: list.fx_source,
    markup_percentage: numberOrNull(list.markup_percentage),
    rounding_profile_id: list.rounding_profile_id,
    min_margin_percentage: numberOrNull(list.min_margin_percentage),
    fx_clause_enabled: list.fx_clause_enabled,
    fx_clause_threshold_pct: numberOrNull(list.fx_clause_threshold_pct),
    fx_clause_template_key: list.fx_clause_template_key ?? '',
    valid_from: dateInputOf(list.valid_from),
    valid_to: dateInputOf(list.valid_to),
    is_active: list.is_active,
  };
}

/** The pair differs and, for a list pegged to a base price list, the list is chosen. */
export function priceListFormValid(value: FxpPriceListFormValue): boolean {
  const rate = value.pegged_fx_rate;
  const validity = !value.valid_from || !value.valid_to || value.valid_to >= value.valid_from;

  return (
    value.code.trim() !== '' &&
    value.name.trim() !== '' &&
    value.base_currency !== value.target_currency &&
    rate !== null &&
    rate > 0 &&
    validity &&
    (value.peg_source_type !== 'BASE_PRICE_LIST' || !!value.base_price_list_id)
  );
}

export function priceListPayloadOf(value: FxpPriceListFormValue): FxpPriceListPayload {
  const clause = value.fx_clause_enabled;

  return {
    code: value.code.trim(),
    name: value.name.trim(),
    peg_source_type: value.peg_source_type,
    base_price_list_id:
      value.peg_source_type === 'BASE_PRICE_LIST' ? value.base_price_list_id : null,
    base_currency: value.base_currency,
    target_currency: value.target_currency,
    pegged_fx_rate: value.pegged_fx_rate ?? 0,
    fx_source: value.fx_source,
    markup_percentage: value.markup_percentage,
    rounding_profile_id: value.rounding_profile_id,
    min_margin_percentage: value.min_margin_percentage,
    fx_clause_enabled: clause,
    fx_clause_threshold_pct: clause ? value.fx_clause_threshold_pct : null,
    fx_clause_template_key: clause ? blankToNull(value.fx_clause_template_key) : null,
    valid_from: value.valid_from || null,
    valid_to: value.valid_to || null,
    is_active: value.is_active,
  };
}

// --- Corridor ---

export interface FxpCorridorFormValue {
  reference_fx_rate: number | null;
  lower_tolerance_pct: number | null;
  upper_tolerance_pct: number | null;
  consecutive_breach_days_threshold: number | null;
  auto_propose_recalculation: boolean;
  is_active: boolean;
}

export function corridorFormOf(
  rule: FxpCorridorRule | null,
  fallback: { rate: string | null; tolerance: string; days: number },
): FxpCorridorFormValue {
  return {
    reference_fx_rate: numberOrNull(rule?.reference_fx_rate ?? fallback.rate),
    lower_tolerance_pct: numberOrNull(rule?.lower_tolerance_pct ?? fallback.tolerance),
    upper_tolerance_pct: numberOrNull(rule?.upper_tolerance_pct ?? fallback.tolerance),
    consecutive_breach_days_threshold: rule?.consecutive_breach_days_threshold ?? fallback.days,
    auto_propose_recalculation: rule?.auto_propose_recalculation ?? true,
    is_active: rule?.is_active ?? true,
  };
}

/** The rules of the API: a rate above zero, tolerances above zero (the lower one below 100) and a streak of 1 to 60 days. */
export function corridorFormValid(value: FxpCorridorFormValue): boolean {
  const days = value.consecutive_breach_days_threshold;

  return (
    (value.reference_fx_rate ?? 0) > 0 &&
    (value.lower_tolerance_pct ?? 0) > 0 &&
    (value.lower_tolerance_pct ?? 0) < 100 &&
    (value.upper_tolerance_pct ?? 0) > 0 &&
    days !== null &&
    Number.isInteger(days) &&
    days >= 1 &&
    days <= 60
  );
}

export function corridorPayloadOf(value: FxpCorridorFormValue): FxpCorridorPayload {
  return {
    reference_fx_rate: value.reference_fx_rate ?? 0,
    lower_tolerance_pct: value.lower_tolerance_pct ?? 0,
    upper_tolerance_pct: value.upper_tolerance_pct ?? 0,
    consecutive_breach_days_threshold: value.consecutive_breach_days_threshold ?? 1,
    auto_propose_recalculation: value.auto_propose_recalculation,
    is_active: value.is_active,
  };
}

/** Position of the spot rate against the corridor, for the visual bar: below, inside or above the bounds. */
export function corridorPosition(
  rule: Pick<FxpCorridorRule, 'last_spot_rate' | 'lower_bound' | 'upper_bound'>,
): 'below' | 'inside' | 'above' | null {
  const spot = numberOrNull(rule.last_spot_rate);
  const lower = numberOrNull(rule.lower_bound);
  const upper = numberOrNull(rule.upper_bound);

  if (spot === null || lower === null || upper === null) {
    return null;
  }

  return spot < lower ? 'below' : spot > upper ? 'above' : 'inside';
}

/** The proposal of the banner: the pending one of the list. */
export function pendingProposalOf(
  list: Pick<FxpPriceList, 'pending_proposal'>,
): FxpBreachProposal | null {
  return needsRepricing(list) ? list.pending_proposal : null;
}

// --- Rounding profiles ---

/** A row of the tier editor (the key identifies it while it is edited). */
export interface FxpTierDraft {
  key: string;
  from: number | null;
  to: number | null;
  strategy: FxpRoundingStrategy;
  step_value: number | null;
  decimal_places: number | null;
  direction: FxpRoundingDirection | null;
}

let tierCounter = 0;

export function nextTierKey(): string {
  tierCounter += 1;
  return `fxp-tier-${tierCounter}`;
}

export function blankTier(): FxpTierDraft {
  return {
    key: nextTierKey(),
    from: null,
    to: null,
    strategy: 'SWISS_5_RAPPEN',
    step_value: null,
    decimal_places: null,
    direction: null,
  };
}

export function tierDraftOf(tier: FxpPriceTier): FxpTierDraft {
  return {
    key: nextTierKey(),
    from: numberOrNull(tier.from),
    to: numberOrNull(tier.to),
    strategy: tier.strategy,
    step_value: numberOrNull(tier.step_value),
    decimal_places: tier.decimal_places ?? null,
    direction: tier.direction ?? null,
  };
}

export function tierPayloadOf(tier: FxpTierDraft): FxpPriceTierPayload {
  return {
    from: tier.from,
    to: tier.to,
    strategy: tier.strategy,
    step_value: tier.strategy === 'CUSTOM_STEP' ? tier.step_value : null,
    decimal_places: tier.decimal_places,
    direction: tier.direction,
  };
}

/** The strategy that needs a step (the custom step). */
export function needsStep(strategy: FxpRoundingStrategy | null | undefined): boolean {
  return strategy === 'CUSTOM_STEP';
}

/** The tiers must be ordered and not overlap; an open end (blank `to`) can only be the last one. The API checks the same rules. */
export function tiersValid(tiers: readonly FxpTierDraft[]): boolean {
  let previousEnd: number | null = 0;

  for (const [index, tier] of tiers.entries()) {
    if (needsStep(tier.strategy) && (tier.step_value ?? 0) <= 0) {
      return false;
    }
    const from = tier.from ?? 0;
    if (from < 0 || (tier.to !== null && tier.to <= from)) {
      return false;
    }
    if (previousEnd === null || from < previousEnd) {
      return false;
    }
    if (tier.to === null && index < tiers.length - 1) {
      return false;
    }
    previousEnd = tier.to;
  }

  return true;
}

export interface FxpProfileFormValue {
  code: string;
  name: string;
  currency_code: string;
  strategy: FxpRoundingStrategy;
  direction: FxpRoundingDirection;
  step_value: number | null;
  decimal_places: number | null;
  tiers: FxpTierDraft[];
  is_default: boolean;
  is_active: boolean;
}

export function blankProfileForm(currency = '*'): FxpProfileFormValue {
  return {
    code: '',
    name: '',
    currency_code: currency,
    strategy: 'SWISS_5_RAPPEN',
    direction: 'NEAREST',
    step_value: null,
    decimal_places: null,
    tiers: [],
    is_default: false,
    is_active: true,
  };
}

export function profileFormOf(profile: FxpRoundingProfile): FxpProfileFormValue {
  return {
    code: profile.code,
    name: profile.name,
    currency_code: profile.currency_code,
    strategy: profile.strategy,
    direction: profile.direction,
    step_value: numberOrNull(profile.step_value),
    decimal_places: profile.decimal_places,
    tiers: profile.price_tiers.map(tierDraftOf),
    is_default: profile.is_default,
    is_active: profile.is_active,
  };
}

/** The copy of a shipped profile a company can edit: same rules, a new code, never the default. */
export function duplicateProfileForm(profile: FxpRoundingProfile): FxpProfileFormValue {
  return {
    ...profileFormOf(profile),
    code: `${profile.code}_COPY`.slice(0, 40),
    is_default: false,
  };
}

export function profileFormValid(value: FxpProfileFormValue): boolean {
  return (
    /^[A-Za-z0-9_.-]{1,40}$/.test(value.code.trim()) &&
    value.name.trim() !== '' &&
    (!needsStep(value.strategy) || (value.step_value ?? 0) > 0) &&
    tiersValid(value.tiers)
  );
}

export function profilePayloadOf(value: FxpProfileFormValue): FxpRoundingProfilePayload {
  return {
    code: value.code.trim(),
    name: value.name.trim(),
    currency_code: value.currency_code,
    strategy: value.strategy,
    direction: value.direction,
    step_value: needsStep(value.strategy) ? value.step_value : null,
    decimal_places: value.decimal_places,
    price_tiers: value.tiers.map(tierPayloadOf),
    is_default: value.is_default,
    is_active: value.is_active,
  };
}

/** The rounding rules the tester can try without a stored profile. */
export type FxpRoundingRules = Omit<FxpRoundingPreviewPayload, 'amount' | 'rounding_profile_id'>;

/** The request of the live rounding tester: a stored profile wins over the typed rules. */
export function previewPayloadOf(
  amount: number,
  profileId: string | null,
  rules: FxpRoundingRules | null,
): FxpRoundingPreviewPayload | null {
  if (profileId) {
    return { amount, rounding_profile_id: profileId };
  }
  return rules ? { amount, ...rules } : null;
}

/** The rules typed in the profile form, for the live rounding tester. */
export function roundingRulesOf(
  value: Pick<
    FxpProfileFormValue,
    'strategy' | 'direction' | 'step_value' | 'decimal_places' | 'tiers'
  >,
): FxpRoundingRules {
  return {
    strategy: value.strategy,
    direction: value.direction,
    step_value: needsStep(value.strategy) ? value.step_value : null,
    decimal_places: value.decimal_places,
    price_tiers: value.tiers.map(tierPayloadOf),
  };
}

/** The tester can ask: an amount of zero or more is typed. */
export function canPreviewRounding(amount: number | null): amount is number {
  return amount !== null && Number.isFinite(amount) && amount >= 0;
}

// --- Margin guard of quotes and orders ---

/** The evaluation of a document indexed by the id of its lines. */
export function marginByLine(
  document: Pick<FxpMarginDocument, 'lines'> | null,
): Map<string, FxpMarginDocumentLine> {
  const lines = new Map<string, FxpMarginDocumentLine>();
  for (const line of document?.lines ?? []) {
    if (line.line_id) {
      lines.set(line.line_id, line);
    }
  }
  return lines;
}

/** Whether the document is blocked: at least one alert waits for a manager. */
export function isBlocked(document: Pick<FxpMarginDocument, 'blocking_alerts'> | null): boolean {
  return (document?.blocking_alerts ?? 0) > 0;
}

/** A line below its minimum margin that a manager has not unlocked yet. */
export function isLineBlocked(
  line: Pick<FxpMarginDocumentLine, 'margin_status' | 'alert_status'>,
): boolean {
  return line.margin_status === 'BREACHED' && line.alert_status !== 'APPROVED_OVERRIDE';
}

/** Whether the conversion breakdown of a line has something to show (a cost in another currency). */
export function hasConversion(
  margin: Pick<FxpMargin, 'purchase_currency' | 'currency' | 'spot_fx_rate'>,
): boolean {
  return (
    !!margin.purchase_currency &&
    margin.purchase_currency !== margin.currency &&
    !!margin.spot_fx_rate
  );
}

/**
 * Changes whenever a stored sales document was saved with other prices, quantities or discounts: the margin guard evaluates the
 * document again after each save.
 */
export function documentRefreshKey(document: {
  status?: string | null;
  total_gross?: string | null;
  items?: readonly {
    id?: string;
    quantity: string | number;
    unit_price: string | number;
    discount_percentage?: string | number | null;
  }[];
}): string {
  const lines = (document.items ?? [])
    .map(
      (line) =>
        `${line.id ?? ''}:${line.quantity}:${line.unit_price}:${line.discount_percentage ?? 0}`,
    )
    .join(',');

  return `${document.status ?? ''}|${document.total_gross ?? ''}|${lines}`;
}

/** Whether a manager reason is long enough (the API sets the minimum). */
export function reasonValid(reason: string, minLength: number): boolean {
  return reason.trim().length >= minLength;
}
