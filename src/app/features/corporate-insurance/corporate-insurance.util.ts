import { HttpErrorResponse } from '@angular/common/http';
import {
  CI_GEOGRAPHIC_ZONES,
  CI_RISK_CLASSES,
  CiAdjustmentBasis,
  CiAdjustmentStatus,
  CiAttachAssetsPayload,
  CiClaim,
  CiClaimStatus,
  CiDeferralStatus,
  CiExtraction,
  CiGapRow,
  CiJurisdiction,
  CiMoney,
  CiPolicyStatus,
  CiProblem,
  CiTaxPresets,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`). */
export const CORPORATE_INSURANCE_MODULE = 'corporate_insurance';

// --- Translation keys ---

/** `corporate_insurance.error.<code>`; an unknown or missing code answers the generic text. */
export function errorKey(code: string | null | undefined): string {
  return `corporate_insurance.error.${code ? code : 'generic'}`;
}

/** `corporate_insurance.enum.<group>.<value>`: the label of an enumeration value. */
export function enumKey(group: string, value: string | null | undefined): string {
  return `corporate_insurance.enum.${group}.${value ?? ''}`;
}

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error and bind the field errors of a 422. */
export interface CiOutcome {
  ok: boolean;
  /** Translation key of the refusal (`corporate_insurance.error.<code>`), null on success. */
  errorKey: string | null;
  /** The text the API sent (validation message or problem detail), for the cases the key does not cover. */
  detail: string | null;
  errors: Record<string, string[]>;
  context: Record<string, unknown>;
}

export const CI_OK: CiOutcome = { ok: true, errorKey: null, detail: null, errors: {}, context: {} };

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** The problem details of a failed call; a failed download answers a Blob that holds the JSON. */
export async function problemOf(error: unknown): Promise<CiProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return JSON.parse(await readBlobText(body)) as CiProblem;
    } catch {
      return null;
    }
  }
  return body !== null && typeof body === 'object' ? (body as CiProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export async function failureOf(error: unknown): Promise<CiOutcome> {
  const problem = await problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    detail: first ?? problem?.detail ?? null,
    errors,
    context: problem?.context ?? {},
  };
}

/** Context values of a problem as translation parameters (`{year}`, `{outstanding}`, ...). */
export function messageParams(context: Record<string, unknown>): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(context)) {
    if (typeof value === 'string' || typeof value === 'number') {
      params[key] = value;
    }
  }
  return params;
}

// --- Numbers and dates ---

export function toNumber(value: CiMoney | null | undefined): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function amountOf(value: CiMoney | null | undefined): number {
  return toNumber(value) ?? 0;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether the text is a UUID (the ids of assets, vehicles and sites the API links). */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** Rounds to cents (half away from zero), so that amounts never show float noise. */
export function roundMoney(value: number): number {
  return (Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100) * (value < 0 ? -1 : 1);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** `YYYY-MM-DD` of a local date. */
export function todayParam(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Date input value (`YYYY-MM-DD`) of a date or an ISO timestamp. */
export function dateOnly(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : '';
}

/** Last day of the month of a `YYYY-MM-DD` date. */
export function endOfMonth(date: string): string {
  const [year, month] = date.split('-').map(Number);
  return todayParam(new Date(year, month, 0));
}

// --- Colours ---

export function policyStatusColor(status: CiPolicyStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'green';
    case 'EXPIRED':
      return 'default';
    case 'CANCELLED':
      return 'red';
    default:
      return 'blue';
  }
}

/** Colour of the renewal alert: red when the notice deadline passed or from 30 days, orange from 60, gold from 90. */
export function alertColor(level: number | null | undefined, lapsed: boolean): string {
  if (lapsed) {
    return 'red';
  }
  if (level === null || level === undefined) {
    return 'default';
  }
  if (level <= 30) {
    return 'red';
  }
  return level <= 60 ? 'orange' : 'gold';
}

export function adjustmentStatusColor(status: CiAdjustmentStatus): string {
  switch (status) {
    case 'INVOICED_SETTLED':
      return 'green';
    case 'SUBMITTED':
      return 'blue';
    case 'CERTIFIED':
      return 'cyan';
    default:
      return 'default';
  }
}

export function deferralStatusColor(status: CiDeferralStatus): string {
  return status === 'posted' ? 'green' : 'gold';
}

export function claimStatusColor(status: CiClaimStatus): string {
  switch (status) {
    case 'CLOSED':
      return 'green';
    case 'REJECTED':
      return 'red';
    case 'APPROVED':
      return 'blue';
    case 'PARTIALLY_SETTLED':
      return 'cyan';
    case 'UNDER_APPRAISAL':
      return 'gold';
    default:
      return 'default';
  }
}

// --- Policy tax ---

export interface CiTaxBreakdown {
  net: number;
  rate: number;
  tax: number;
  gross: number;
}

/** The tax / stamp duty rate: the typed one, else the preset of the jurisdiction and category (null when there is none). */
export function policyTaxRate(
  presets: CiTaxPresets | null,
  jurisdiction: CiJurisdiction,
  category: string,
  typed: number | null | undefined,
): number | null {
  if (typed !== null && typed !== undefined) {
    return typed;
  }
  return presets?.rates[jurisdiction]?.[category] ?? null;
}

/** Live preview of the tax / stamp duty on a net premium (the API stores the authoritative figures). */
export function taxBreakdown(net: number, rate: number): CiTaxBreakdown {
  const tax = roundMoney((net * rate) / 100);
  return { net: roundMoney(net), rate, tax, gross: roundMoney(net + tax) };
}

// --- Premium adjustment calculation ---

export interface CiComponentInput {
  key: string;
  base: number;
}

export interface CiComponentResult {
  key: string;
  base: number;
  rate: number;
  premium: number;
}

export interface CiAdjustmentResult {
  components: CiComponentResult[];
  declaredBase: number;
  computedPremium: number;
  minimumApplied: boolean;
  finalPremium: number;
  delta: number;
  taxAmount: number;
  grossDelta: number;
  direction: 'payable' | 'credit';
}

/** Component premium: base multiplied by the rate per mille. */
export function componentPremium(base: number, ratePerMille: number): number {
  return roundMoney((roundMoney(base) * ratePerMille) / 1000);
}

/**
 * Preview of the year-end adjustment, the same arithmetic the API applies: premium of every component (base x rate / 1000, with the rate of the
 * component when the policy sets one), the minimum guaranteed premium as a floor, the difference from the provisional premium paid, and the tax on it.
 */
export function computeAdjustment(input: {
  components: readonly CiComponentInput[];
  defaultRate: number;
  rateOverrides: Readonly<Record<string, number>>;
  minimumPremium: number;
  provisionalPaid: number;
  taxRate: number;
}): CiAdjustmentResult {
  const components = input.components.map((component): CiComponentResult => {
    const rate = input.rateOverrides[component.key] ?? input.defaultRate;
    return {
      key: component.key,
      base: roundMoney(component.base),
      rate,
      premium: componentPremium(component.base, rate),
    };
  });
  const declaredBase = roundMoney(components.reduce((sum, component) => sum + component.base, 0));
  const computedPremium = roundMoney(
    components.reduce((sum, component) => sum + component.premium, 0),
  );
  const minimum = roundMoney(input.minimumPremium);
  const minimumApplied = computedPremium < minimum;
  const finalPremium = minimumApplied ? minimum : computedPremium;
  const delta = roundMoney(finalPremium - roundMoney(input.provisionalPaid));
  const taxAmount = roundMoney((delta * input.taxRate) / 100);

  return {
    components,
    declaredBase,
    computedPremium,
    minimumApplied,
    finalPremium,
    delta,
    taxAmount,
    grossDelta: roundMoney(delta + taxAmount),
    direction: delta < 0 ? 'credit' : 'payable',
  };
}

/** The overrides the user typed: blank and negative entries are dropped, the values rounded to cents. */
export function cleanOverrides(
  raw: Readonly<Record<string, number | null | undefined>>,
): Record<string, number> {
  const clean: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value !== null && value !== undefined && Number.isFinite(value) && value >= 0) {
      clean[key] = roundMoney(value);
    }
  }
  return clean;
}

export function hasOverrides(raw: Readonly<Record<string, number | null | undefined>>): boolean {
  return Object.keys(cleanOverrides(raw)).length > 0;
}

/** The components of the adjustment basis of a policy, taken from the certified extraction (zone, risk class or one total). */
export function adjustmentBases(
  basis: CiAdjustmentBasis | null,
  extraction: CiExtraction | null,
): CiComponentInput[] {
  if (basis === null || extraction === null) {
    return [];
  }
  switch (basis) {
    case 'REVENUE_BY_GEO':
      return Object.entries(extraction.revenue_by_zone).map(([key, value]) => ({
        key,
        base: amountOf(value),
      }));
    case 'PAYROLL_BY_RISK_CLASS':
      return Object.entries(extraction.payroll.by_risk_class).map(([key, value]) => ({
        key,
        base: amountOf(value),
      }));
    case 'AVERAGE_INVENTORY_VALUE':
      return [{ key: 'TOTAL', base: amountOf(extraction.inventory.average_value) }];
    default:
      return [{ key: 'TOTAL', base: amountOf(extraction.assets.total_declared_value) }];
  }
}

/** Translation key of an adjustment component: a geographic zone or a risk class; the single total takes the label of the basis. */
export function componentLabelKey(key: string, basis: CiAdjustmentBasis | null): string {
  if ((CI_GEOGRAPHIC_ZONES as readonly string[]).includes(key) && basis === 'REVENUE_BY_GEO') {
    return enumKey('geographic_zone', key);
  }
  if ((CI_RISK_CLASSES as readonly string[]).includes(key)) {
    return enumKey('risk_class', key);
  }
  return enumKey('adjustment_basis', basis);
}

/** The bases with the manual overrides applied (an override replaces the extracted base of its component). */
export function applyOverrides(
  bases: readonly CiComponentInput[],
  overrides: Readonly<Record<string, number | null | undefined>>,
): CiComponentInput[] {
  const clean = cleanOverrides(overrides);
  return bases.map((component) => ({
    key: component.key,
    base: clean[component.key] ?? component.base,
  }));
}

export interface CiWizardGate {
  policyId: string | null;
  fiscalYear: number | null;
  extracted: boolean;
  overrides: Readonly<Record<string, number | null | undefined>>;
  notes: string;
}

/** Whether the wizard may leave the step: 0 needs a policy and a year, 1 an extraction and the notes when anything is overridden. */
export function canLeaveStep(step: number, gate: CiWizardGate): boolean {
  switch (step) {
    case 0:
      return (
        gate.policyId !== null &&
        gate.fiscalYear !== null &&
        gate.fiscalYear >= 2000 &&
        gate.fiscalYear <= 2100
      );
    case 1:
      return gate.extracted && (!hasOverrides(gate.overrides) || gate.notes.trim() !== '');
    default:
      return false;
  }
}

export interface CiAdjustmentActions {
  saveDraft: boolean;
  certify: boolean;
  submit: boolean;
  settle: boolean;
  postAccrual: boolean;
  remove: boolean;
}

/** The actions open on an adjustment: a draft is edited, certified and deleted, then it is submitted, settled and its accrual posted. */
export function adjustmentActions(
  status: CiAdjustmentStatus | null,
  accrualPosted: boolean,
  delta: number,
): CiAdjustmentActions {
  return {
    saveDraft: status === null || status === 'DRAFT',
    certify: status === 'DRAFT',
    submit: status === 'CERTIFIED',
    settle: status === 'SUBMITTED',
    postAccrual: status !== null && status !== 'DRAFT' && !accrualPosted && delta !== 0,
    remove: status === 'DRAFT',
  };
}

/** Index of the status in the lifecycle timeline of an adjustment. */
export function adjustmentStep(status: CiAdjustmentStatus | null): number {
  switch (status) {
    case 'DRAFT':
      return 0;
    case 'CERTIFIED':
      return 1;
    case 'SUBMITTED':
      return 2;
    case 'INVOICED_SETTLED':
      return 3;
    default:
      return -1;
  }
}

// --- Uncovered assets ---

export function gapKey(row: Pick<CiGapRow, 'asset_type' | 'asset_id'>): string {
  return `${row.asset_type}:${row.asset_id}`;
}

/** The payload that assigns the selected gap rows to a policy: the suggested value is the declared value. */
export function gapAssignmentPayload(
  rows: readonly CiGapRow[],
  selected: ReadonlySet<string>,
  coverageStart: string | null = null,
): CiAttachAssetsPayload {
  return {
    assets: rows
      .filter((row) => selected.has(gapKey(row)))
      .map((row) => ({
        asset_type: row.asset_type,
        asset_id: row.asset_id,
        declared_value: toNumber(row.suggested_value) ?? 0,
        ...(coverageStart ? { coverage_start: coverageStart } : {}),
      })),
  };
}

/** The policies suggested for every selected row, those that fit all of them first (an empty list when nothing is selected). */
export function commonSuggestedPolicyIds(
  rows: readonly CiGapRow[],
  selected: ReadonlySet<string>,
): string[] {
  const chosen = rows.filter((row) => selected.has(gapKey(row)));
  if (chosen.length === 0) {
    return [];
  }
  const [first, ...rest] = chosen;
  return first.suggested_policies
    .map((policy) => policy.id)
    .filter((id) => rest.every((row) => row.suggested_policies.some((policy) => policy.id === id)));
}

// --- Claims ---

export const CI_SETTLEMENT_ERRORS = ['amount_required', 'amount_exceeds', 'date_future'] as const;
export type CiSettlementError = (typeof CI_SETTLEMENT_ERRORS)[number];

export interface CiSettlementCheck {
  valid: boolean;
  errors: { amount?: CiSettlementError; received_date?: CiSettlementError };
}

/** Client side check of the indemnity receipt: a positive amount up to the outstanding indemnity, and a receipt date that is not in the future. */
export function checkSettlement(
  input: { amount: number | null; receivedDate: string | null; outstanding: number },
  today: string = todayParam(),
): CiSettlementCheck {
  const errors: CiSettlementCheck['errors'] = {};
  if (input.amount === null || !Number.isFinite(input.amount) || input.amount <= 0) {
    errors.amount = 'amount_required';
  } else if (roundMoney(input.amount) > roundMoney(input.outstanding)) {
    errors.amount = 'amount_exceeds';
  }
  if (input.receivedDate && input.receivedDate > today) {
    errors.received_date = 'date_future';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/** Position in the dossier timeline: Opened, Appraisal, Approved, Settled (a rejected dossier stops at the appraisal). */
export function claimTimelineIndex(status: CiClaimStatus): number {
  switch (status) {
    case 'OPEN':
      return 0;
    case 'UNDER_APPRAISAL':
      return 1;
    case 'APPROVED':
    case 'PARTIALLY_SETTLED':
      return 2;
    case 'CLOSED':
      return 3;
    default:
      return 1;
  }
}

export interface CiClaimActions {
  edit: boolean;
  appraise: boolean;
  approve: boolean;
  reject: boolean;
  settle: boolean;
  addCost: boolean;
  remove: boolean;
}

/** The actions open on a dossier by status (the API enforces the same rules). */
export function claimActions(
  claim: Pick<CiClaim, 'status' | 'indemnity_outstanding'>,
): CiClaimActions {
  const status = claim.status;
  const early = status === 'OPEN' || status === 'UNDER_APPRAISAL';
  return {
    edit: early,
    appraise: early,
    approve: status === 'UNDER_APPRAISAL',
    reject: early,
    settle:
      (status === 'APPROVED' || status === 'PARTIALLY_SETTLED') && claim.indemnity_outstanding > 0,
    addCost: status !== 'CLOSED' && status !== 'REJECTED',
    remove: status === 'OPEN',
  };
}

/** The dossiers grouped by status, in the order of the board columns. */
export function groupClaimsByStatus(
  claims: readonly CiClaim[],
  statuses: readonly CiClaimStatus[],
): Record<CiClaimStatus, CiClaim[]> {
  const groups = Object.fromEntries(statuses.map((status) => [status, [] as CiClaim[]])) as Record<
    CiClaimStatus,
    CiClaim[]
  >;
  for (const claim of claims) {
    groups[claim.status]?.push(claim);
  }
  return groups;
}

// --- Calls ---

/** Runs a call and answers the outcome (translated error, field errors) with the value on success. */
export async function attempt<T>(
  call: () => Promise<T>,
): Promise<{ outcome: CiOutcome; value: T | null }> {
  try {
    return { outcome: CI_OK, value: await call() };
  } catch (error) {
    return { outcome: await failureOf(error), value: null };
  }
}

// --- Files ---

/** Saves a downloaded file through a temporary link (the answer of a blob request). */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
