import { HttpErrorResponse } from '@angular/common/http';
import {
  MSP_ERROR_CODES,
  MSP_PRIORITIES,
  MSP_TIME_BANDS,
  MspBandMultipliers,
  MspContract,
  MspContractFilters,
  MspContractPayload,
  MspContractStatus,
  MspDeductionPreview,
  MspEnumName,
  MspFinding,
  MspFindingFlag,
  MspPriorityMultipliers,
  MspProblem,
  MspSeatPreview,
  MspSlaPhase,
  MspSlaTargetSnapshot,
  MspSuggestedAction,
  MspTargetOutcome,
  MspWarrantyState,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`) and of the feature flag. */
export const MSP_MODULE = 'msp';

/** Wait before a live preview (deduction, pro-rata) is requested after the last keystroke. */
export const MSP_PREVIEW_DEBOUNCE_MS = 300;

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API. */
export interface MspOutcome {
  ok: boolean;
  /** Code of the refusal (`MSP.ERR.<code>`), null on success. */
  code: string | null;
  /** Message of the refusal, localised by the API. */
  message: string | null;
  /** HTTP status of the refusal, null on success or without response. */
  status: number | null;
  /** Context of the problem (the placeholders of the `MSP.ERR.<code>` text). */
  context: Record<string, string | number | null>;
}

export const MSP_OK: MspOutcome = {
  ok: true,
  code: null,
  message: null,
  status: null,
  context: {},
};

/** What a screen shows after a write: a success message or the refusal of the API. */
export interface MspFeedback {
  type: 'success' | 'error';
  /** Translation key shown when the API sent no message. */
  key: string;
  params: Record<string, string | number>;
  text: string | null;
}

export const MSP_UNKNOWN_ERROR_KEY = 'MSP.UI.error.unknown';

export function problemOf(error: unknown): MspProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' && !(body instanceof Blob)
    ? (body as MspProblem)
    : null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): MspOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const message = problem?.message?.trim() ? problem.message : firstFieldError;
  return {
    ok: false,
    code: problem?.code ?? null,
    message: message ?? null,
    status: error instanceof HttpErrorResponse ? error.status : null,
    context: problem?.context ?? {},
  };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<MspOutcome> {
  try {
    await work();
    return MSP_OK;
  } catch (error) {
    return failureOf(error);
  }
}

/** Placeholders of a translation: a null or undefined value would reach the text as "null". */
export function cleanParams(
  params: Record<string, string | number | null | undefined>,
): Record<string, string | number> {
  const clean: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    clean[key] = value ?? '';
  }
  return clean;
}

/** Key of the text of a refusal: the known codes have their own text, the others fall back to the generic one. */
export function errorKey(code: string | null): string {
  return code !== null && (MSP_ERROR_CODES as readonly string[]).includes(code)
    ? `MSP.ERR.${code}`
    : MSP_UNKNOWN_ERROR_KEY;
}

export function feedbackOf(outcome: MspOutcome, successKey: string): MspFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, params: {}, text: null }
    : {
        type: 'error',
        key: errorKey(outcome.code),
        params: cleanParams(outcome.context),
        text: outcome.code ? null : outcome.message,
      };
}

/** True when the module is switched off or the user may not use it (the optional panels then stay hidden). */
export function isModuleUnavailable(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 403 || error.status === 404);
}

// --- Labels ---

/** Dictionary key of the label of an enumeration value. */
export function enumKey(name: MspEnumName, value: string | null | undefined): string {
  return `MSP.V.${name}.${value ?? ''}`;
}

// --- Numbers, dates and money ---

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** Local calendar date as `YYYY-MM-DD` (never the UTC date, which is the day before in the evening). */
export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The calendar day after `date` (`YYYY-MM-DD`). */
export function nextDay(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

export function todayIso(now: Date = new Date()): string {
  return isoDate(now);
}

/** Local date and time as `YYYY-MM-DDTHH:mm` (the value of a datetime-local input). */
export function localDateTime(date: Date): string {
  return `${isoDate(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Hours with at most two decimals ("12.5", "3"). */
export function formatHours(hours: number | null | undefined): string {
  const value = Math.round(toNumber(hours) * 100) / 100;
  return String(value);
}

/** "1h 30m" style text of a number of minutes (no language: the units are universal). */
export function formatMinutes(minutes: number | null | undefined): string {
  const total = Math.max(0, Math.round(toNumber(minutes)));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) {
    return `${rest}m`;
  }
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** Remaining minutes of an SLA target as a countdown ("1h 30m"), "-" prefixed once the target is overdue. */
export function formatCountdown(remainingMinutes: number | null | undefined): string {
  const remaining = Math.round(toNumber(remainingMinutes));
  return remaining < 0 ? `-${formatMinutes(-remaining)}` : formatMinutes(remaining);
}

/** Ratio as a percentage text ("66.7%"). */
export function formatRatio(ratio: number | null | undefined): string {
  return `${Math.round(toNumber(ratio) * 1000) / 10}%`;
}

export function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
}

// --- Monte Ore ---

/** Hours of a ledger row with the sign of the movement (credits positive, deductions negative). */
export function signedHours(entry: { credited_hours: number; deducted_hours: number }): string {
  const net = entry.credited_hours - entry.deducted_hours;
  const text = formatHours(Math.abs(net));
  return net > 0 ? `+${text}` : net < 0 ? `-${text}` : text;
}

export type MspProgressStatus = 'success' | 'normal' | 'exception' | 'active';

/** Colour of the consumption bar: red when the balance is exhausted, amber when it is below the threshold. */
export function consumptionStatus(
  contract: Pick<MspContract, 'consumed_percent' | 'is_low_balance' | 'balance_hours'>,
): MspProgressStatus {
  if (contract.balance_hours <= 0 || contract.consumed_percent >= 100) {
    return 'exception';
  }
  return contract.is_low_balance ? 'active' : 'normal';
}

/** CSS colour of the consumption bar (the `active` status of NG-ZORRO is blue, so the warning colour is explicit). */
export function consumptionColor(
  contract: Pick<MspContract, 'consumed_percent' | 'is_low_balance' | 'balance_hours'>,
): string {
  switch (consumptionStatus(contract)) {
    case 'exception':
      return 'var(--ff-color-danger, #ff4d4f)';
    case 'active':
      return 'var(--ff-color-warning, #faad14)';
    default:
      return 'var(--ff-color-success, #52c41a)';
  }
}

export function clampPercent(value: number | null | undefined): number {
  return Math.min(100, Math.max(0, Math.round(toNumber(value))));
}

export function contractStatusColor(status: MspContractStatus): string {
  switch (status) {
    case 'active':
      return 'green';
    case 'draft':
      return 'default';
    case 'depleted':
      return 'red';
    case 'expired':
      return 'orange';
    default:
      return 'default';
  }
}

export function contractStatusIcon(status: MspContractStatus): string {
  switch (status) {
    case 'active':
      return 'fa-solid fa-circle-check';
    case 'depleted':
      return 'fa-solid fa-battery-empty';
    case 'expired':
      return 'fa-solid fa-hourglass-end';
    case 'cancelled':
      return 'fa-solid fa-ban';
    default:
      return 'fa-solid fa-pen';
  }
}

/** The filters of the contract list as the query of the API (empty values are dropped by the service). */
export function contractFilters(
  status: MspContractStatus | null,
  customerId: string | null,
  search: string,
  page = 1,
): MspContractFilters {
  return {
    status,
    customer_id: customerId,
    search: blankToNull(search),
    page,
  };
}

/** The deduction chain of a preview: raw minutes, rounded (grace) minutes, multiplier, net hours and balance after. */
export interface MspDeductionStep {
  key: 'raw' | 'rounded' | 'multiplier' | 'deducted' | 'balance';
  value: string;
}

export function deductionChain(preview: MspDeductionPreview): MspDeductionStep[] {
  return [
    { key: 'raw', value: formatMinutes(preview.raw_minutes) },
    { key: 'rounded', value: formatMinutes(preview.rounded_minutes) },
    { key: 'multiplier', value: `×${formatHours(preview.multiplier)}` },
    { key: 'deducted', value: `${formatHours(preview.deducted_hours)}h` },
    { key: 'balance', value: `${formatHours(preview.balance_after)}h` },
  ];
}

/** "×1.5 × ×2" breakdown of a multiplier made of the band and the priority factors. */
export function multiplierBreakdown(
  preview: Pick<MspDeductionPreview, 'band_multiplier' | 'priority_multiplier'>,
): string {
  return `×${formatHours(preview.band_multiplier)} / ×${formatHours(preview.priority_multiplier)}`;
}

// --- Contract form ---

export const DEFAULT_BAND_MULTIPLIERS: MspBandMultipliers = {
  business: 1,
  after_hours: 1.5,
  weekend: 2,
  holiday: 2,
};

export const DEFAULT_PRIORITY_MULTIPLIERS: MspPriorityMultipliers = {
  P1: 1.5,
  P2: 1.25,
  P3: 1,
  P4: 1,
};

/** What the contract form holds. */
export interface MspContractDraft {
  customer_id: string | null;
  name: string;
  contract_number: string;
  starts_on: string;
  ends_on: string;
  purchased_hours: number | null;
  min_hours_threshold: number | null;
  increment_minutes: number;
  grace_minutes: number;
  multiplier_mode: MspContract['multiplier_mode'];
  band_multipliers: MspBandMultipliers;
  priority_multipliers: MspPriorityMultipliers;
  business_days: number[];
  business_start: string;
  business_end: string;
  timezone: string;
  holiday_country: string;
  holiday_region: string;
  sla_policy_matrix_id: string | null;
  rollover_policy: MspContract['rollover_policy'];
  rollover_cap_hours: number | null;
  auto_renewal_proposal: boolean;
  renewal_pack_hours: number | null;
  renewal_hourly_rate: number | null;
  renewal_tax_rate: number | null;
  monthly_fee: number | null;
  hourly_rate: number | null;
  currency: string;
  notes: string;
}

export function blankContract(now: Date = new Date()): MspContractDraft {
  return {
    customer_id: null,
    name: '',
    contract_number: '',
    starts_on: todayIso(now),
    ends_on: '',
    purchased_hours: null,
    min_hours_threshold: 5,
    increment_minutes: 15,
    grace_minutes: 5,
    multiplier_mode: 'highest',
    band_multipliers: { ...DEFAULT_BAND_MULTIPLIERS },
    priority_multipliers: { ...DEFAULT_PRIORITY_MULTIPLIERS },
    business_days: [1, 2, 3, 4, 5],
    business_start: '09:00',
    business_end: '18:00',
    timezone: 'Europe/Rome',
    holiday_country: 'IT',
    holiday_region: '',
    sla_policy_matrix_id: null,
    rollover_policy: 'none',
    rollover_cap_hours: null,
    auto_renewal_proposal: false,
    renewal_pack_hours: 50,
    renewal_hourly_rate: null,
    renewal_tax_rate: 22,
    monthly_fee: 0,
    hourly_rate: null,
    currency: 'EUR',
    notes: '',
  };
}

export function draftOfContract(contract: MspContract | null): MspContractDraft {
  if (contract === null) {
    return blankContract();
  }
  return {
    customer_id: contract.customer_id,
    name: contract.name,
    contract_number: contract.contract_number,
    starts_on: contract.starts_on,
    ends_on: contract.ends_on ?? '',
    purchased_hours: contract.purchased_hours,
    min_hours_threshold: contract.min_hours_threshold,
    increment_minutes: contract.increment_minutes,
    grace_minutes: contract.grace_minutes,
    multiplier_mode: contract.multiplier_mode,
    band_multipliers: { ...contract.band_multipliers },
    priority_multipliers: { ...contract.priority_multipliers },
    business_days: [...contract.business_hours.days],
    business_start: contract.business_hours.start,
    business_end: contract.business_hours.end,
    timezone: contract.timezone,
    holiday_country: contract.holiday_country ?? '',
    holiday_region: contract.holiday_region ?? '',
    sla_policy_matrix_id: contract.sla_policy_matrix_id,
    rollover_policy: contract.rollover_policy,
    rollover_cap_hours: contract.rollover_cap_hours,
    auto_renewal_proposal: contract.auto_renewal_proposal,
    renewal_pack_hours: contract.renewal_pack_hours,
    renewal_hourly_rate: contract.renewal_hourly_rate,
    renewal_tax_rate: contract.renewal_tax_rate,
    monthly_fee: contract.monthly_fee,
    hourly_rate: contract.hourly_rate,
    currency: contract.currency,
    notes: contract.notes ?? '',
  };
}

/** Translation keys of the required fields the draft still lacks (the form shows them next to the fields). */
export function contractErrors(draft: MspContractDraft): string[] {
  const missing: string[] = [];
  if (draft.customer_id === null) {
    missing.push('MSP.UI.contract.customer');
  }
  if (draft.name.trim() === '') {
    missing.push('MSP.UI.contract.name');
  }
  if (draft.starts_on === '') {
    missing.push('MSP.UI.contract.startsOn');
  }
  if (draft.purchased_hours === null || draft.purchased_hours < 0) {
    missing.push('MSP.UI.contract.purchasedHours');
  }
  if (draft.ends_on !== '' && draft.starts_on !== '' && draft.ends_on < draft.starts_on) {
    missing.push('MSP.UI.contract.endsOn');
  }
  if (draft.business_days.length === 0) {
    missing.push('MSP.UI.contract.businessDays');
  }
  if (draft.rollover_policy === 'capped' && draft.rollover_cap_hours === null) {
    missing.push('MSP.UI.contract.rolloverCap');
  }
  return missing;
}

export function contractPayloadOf(draft: MspContractDraft): MspContractPayload {
  return {
    customer_id: draft.customer_id ?? '',
    name: draft.name.trim(),
    contract_number: blankToNull(draft.contract_number),
    starts_on: draft.starts_on,
    ends_on: blankToNull(draft.ends_on),
    purchased_hours: toNumber(draft.purchased_hours),
    min_hours_threshold: toNumber(draft.min_hours_threshold),
    increment_minutes: draft.increment_minutes,
    grace_minutes: draft.grace_minutes,
    multiplier_mode: draft.multiplier_mode,
    band_multipliers: { ...draft.band_multipliers },
    priority_multipliers: { ...draft.priority_multipliers },
    business_hours: {
      days: [...draft.business_days].sort((a, b) => a - b),
      start: draft.business_start,
      end: draft.business_end,
    },
    timezone: draft.timezone.trim() || 'Europe/Rome',
    holiday_country: blankToNull(draft.holiday_country),
    holiday_region: blankToNull(draft.holiday_region),
    sla_policy_matrix_id: draft.sla_policy_matrix_id,
    rollover_policy: draft.rollover_policy,
    rollover_cap_hours: draft.rollover_policy === 'capped' ? draft.rollover_cap_hours : null,
    auto_renewal_proposal: draft.auto_renewal_proposal,
    renewal_pack_hours: toNumber(draft.renewal_pack_hours),
    renewal_hourly_rate: toNumber(draft.renewal_hourly_rate),
    renewal_tax_rate: toNumber(draft.renewal_tax_rate),
    monthly_fee: toNumber(draft.monthly_fee),
    hourly_rate: toNumber(draft.hourly_rate),
    currency: draft.currency,
    service_contract_id: null,
    notes: blankToNull(draft.notes),
  };
}

/** Time bands and priorities in the order the editors show them. */
export const BAND_ORDER = MSP_TIME_BANDS;
export const PRIORITY_ORDER = MSP_PRIORITIES;

// --- SLA ---

export function phaseColor(phase: MspSlaPhase): string {
  switch (phase) {
    case 'paused':
      return 'gold';
    case 'completed':
      return 'default';
    default:
      return 'blue';
  }
}

export function phaseIcon(phase: MspSlaPhase): string {
  switch (phase) {
    case 'paused':
      return 'fa-solid fa-pause';
    case 'completed':
      return 'fa-solid fa-flag-checkered';
    default:
      return 'fa-solid fa-play';
  }
}

export function outcomeColor(outcome: MspTargetOutcome): string {
  switch (outcome) {
    case 'met':
      return 'green';
    case 'breached':
      return 'red';
    default:
      return 'default';
  }
}

export function outcomeIcon(outcome: MspTargetOutcome): string {
  switch (outcome) {
    case 'met':
      return 'fa-solid fa-circle-check';
    case 'breached':
      return 'fa-solid fa-circle-xmark';
    default:
      return 'fa-solid fa-hourglass-half';
  }
}

/** Share of the target already used, capped to 0..100 for the progress bar. */
export function targetUsedPercent(target: MspSlaTargetSnapshot): number {
  if (target.target_minutes <= 0) {
    return 0;
  }
  return clampPercent((target.elapsed_minutes / target.target_minutes) * 100);
}

/** True while a pending target is inside the warning zone or already overdue. */
export function targetNeedsAttention(target: MspSlaTargetSnapshot): boolean {
  return target.outcome === 'pending' && (target.warning || target.remaining_minutes < 0);
}

// --- Cloud ---

/** The numbers of a pro-rata preview as shown to the staff and to the customer. */
export interface MspProrataSummary {
  period: string;
  activeDays: string;
  ratio: string;
  isCredit: boolean;
}

export function prorataSummary(preview: MspSeatPreview): MspProrataSummary {
  return {
    period: `${preview.period_start} → ${preview.period_end}`,
    activeDays: `${preview.active_days}/${preview.period_days}`,
    ratio: formatRatio(preview.ratio),
    isCredit: preview.amount < 0,
  };
}

/** The preview can be requested only for a changed quantity on a valid date. */
export function canPreviewSeats(
  currentQuantity: number,
  newQuantity: number | null,
  effectiveDate: string,
): boolean {
  return (
    newQuantity !== null &&
    newQuantity >= 0 &&
    newQuantity !== currentQuantity &&
    effectiveDate !== ''
  );
}

// --- Reconciliation ---

export const FINDING_LEAKS: readonly MspFindingFlag[] = [
  'unbilled_customer',
  'unbilled_seats',
  'margin_leak',
];

export function findingColor(flag: MspFindingFlag): string {
  switch (flag) {
    case 'matched':
      return 'green';
    case 'unbilled_customer':
    case 'unbilled_seats':
      return 'red';
    case 'margin_leak':
    case 'over_billed':
      return 'orange';
    default:
      return 'default';
  }
}

export function findingIcon(flag: MspFindingFlag): string {
  switch (flag) {
    case 'matched':
      return 'fa-solid fa-circle-check';
    case 'unmapped':
      return 'fa-solid fa-link-slash';
    case 'over_billed':
      return 'fa-solid fa-arrow-up-right-dots';
    default:
      return 'fa-solid fa-triangle-exclamation';
  }
}

/** A finding that loses money and has not been resolved yet: the table highlights its row. */
export function isLeakage(finding: MspFinding): boolean {
  return FINDING_LEAKS.includes(finding.flag) && finding.resolved_at === null;
}

/** The quick fix a finding offers (`suggested_action`); null when the finding needs a manual review. */
export function quickFixOf(finding: MspFinding): 'add_seats' | 'create_subscription' | null {
  if (finding.resolved_at !== null) {
    return null;
  }
  const action: MspSuggestedAction = finding.suggested_action;
  return action === 'add_seats' || action === 'create_subscription' ? action : null;
}

/** Findings sorted with the money lost first. */
export function sortFindings(findings: readonly MspFinding[]): MspFinding[] {
  return [...findings].sort(
    (a, b) => Number(isLeakage(b)) - Number(isLeakage(a)) || b.leakage_amount - a.leakage_amount,
  );
}

// --- CMDB ---

export function warrantyColor(state: MspWarrantyState): string {
  switch (state) {
    case 'valid':
      return 'green';
    case 'expiring':
      return 'orange';
    case 'expired':
      return 'red';
    default:
      return 'default';
  }
}

export function warrantyIcon(state: MspWarrantyState): string {
  switch (state) {
    case 'valid':
      return 'fa-solid fa-shield-halved';
    case 'expiring':
      return 'fa-solid fa-hourglass-half';
    case 'expired':
      return 'fa-solid fa-shield-virus';
    default:
      return 'fa-solid fa-minus';
  }
}

/** Key/value rows of the custom attributes editor. */
export interface MspAttributeRow {
  key: string;
  value: string;
}

export function attributeRowsOf(
  attributes: Record<string, string> | null | undefined,
): MspAttributeRow[] {
  return Object.entries(attributes ?? {}).map(([key, value]) => ({ key, value: String(value) }));
}

/** Rows without a key are dropped; a repeated key keeps the last value. */
export function attributesOf(rows: readonly MspAttributeRow[]): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const row of rows) {
    const key = row.key.trim();
    if (key !== '') {
      attributes[key] = row.value;
    }
  }
  return attributes;
}

/** Plain-text paragraphs of a markdown body, for a preview that needs no markdown library (no HTML is ever injected). */
export function markdownBlocks(
  body: string,
): { kind: 'heading' | 'item' | 'text'; text: string }[] {
  const blocks: { kind: 'heading' | 'item' | 'text'; text: string }[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.trim() === '') {
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const item = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({ kind: 'heading', text: heading[1] });
    } else if (item) {
      blocks.push({ kind: 'item', text: item[1] });
    } else {
      blocks.push({ kind: 'text', text: line.trim() });
    }
  }
  return blocks;
}

// --- Distributor invoice entry ---

/** One line typed or pasted into the distributor invoice form. */
export interface MspLineDraft {
  customer_id: string | null;
  customer_ref: string;
  sku: string;
  description: string;
  quantity: number | null;
  unit_cost: number | null;
}

export function blankLine(): MspLineDraft {
  return {
    customer_id: null,
    customer_ref: '',
    sku: '',
    description: '',
    quantity: 1,
    unit_cost: null,
  };
}

/**
 * Lines pasted from a spreadsheet: `sku;customer_ref;quantity;unit_cost[;description]` per row, separated by `;`, tab or `,`.
 * A header row (a quantity that is not a number) and empty rows are skipped; a decimal comma is accepted for the cost.
 */
export function parseDistributorCsv(text: string): MspLineDraft[] {
  const lines: MspLineDraft[] = [];
  for (const row of text.split(/\r?\n/)) {
    if (row.trim() === '') {
      continue;
    }
    const separator = row.includes(';') ? ';' : row.includes('\t') ? '\t' : ',';
    const cells = row.split(separator).map((cell) => cell.trim());
    const quantity = Number.parseFloat(cells[2] ?? '');
    const cost = Number.parseFloat((cells[3] ?? '').replace(',', '.'));
    if (cells[0] === '' || !Number.isFinite(quantity) || !Number.isFinite(cost)) {
      continue;
    }
    lines.push({
      customer_id: null,
      customer_ref: cells[1] ?? '',
      sku: cells[0],
      description: cells[4] ?? '',
      quantity,
      unit_cost: cost,
    });
  }
  return lines;
}

/** Total cost of the lines typed so far. */
export function linesTotal(lines: readonly MspLineDraft[]): number {
  return lines.reduce((sum, line) => sum + toNumber(line.quantity) * toNumber(line.unit_cost), 0);
}

/** A line can be sent when it names the product and has a positive quantity and a cost. */
export function validLines(lines: readonly MspLineDraft[]): MspLineDraft[] {
  return lines.filter(
    (line) =>
      line.sku.trim() !== '' &&
      toNumber(line.quantity) > 0 &&
      line.unit_cost !== null &&
      line.unit_cost >= 0,
  );
}
