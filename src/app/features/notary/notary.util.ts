import { HttpErrorResponse } from '@angular/common/http';
import {
  NtCatalogs,
  NtDeedCategory,
  NtDossierStatus,
  NtEscrow,
  NtEscrowStatus,
  NtJurisdiction,
  NtMuiStatus,
  NtProblem,
  NtQuotePayload,
  NtRepertoryEntry,
  NtRiskLevel,
} from '@core';

/** Module key of the access map (`MODULE_ACCESS`): finance and operations managers write. */
export const NOTARY_MODULE = 'notary';

export const NT_UNKNOWN_ERROR_KEY = 'NOTARY.UI.error.unknown';

// --- Outcomes of the writes ---

/** What a store write answers: the screens show the refusal of the API. */
export interface NtOutcome {
  ok: boolean;
  /** Code of the refusal (`escrow_release_blocked`, `payment_split_mismatch`, ...), null on success. */
  code: string | null;
  /** Message of the refusal, localised by the API. */
  message: string | null;
}

export const NT_OK: NtOutcome = { ok: true, code: null, message: null };

/** What a screen shows after a write: a success message or the refusal of the API. */
export interface NtFeedback {
  type: 'success' | 'error';
  /** Translation key shown when the API sent no message. */
  key: string;
  /** Message of the API, preferred to the key when present. */
  text: string | null;
}

export function problemOf(error: unknown): NtProblem | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as NtProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem and the message the API localised. */
export function failureOf(error: unknown): NtOutcome {
  const problem = problemOf(error);
  const firstFieldError = Object.values(problem?.errors ?? {})[0]?.[0] ?? null;
  const text = [problem?.detail, problem?.message].find((value) => !!value?.trim()) ?? null;
  return { ok: false, code: problem?.code ?? null, message: text ?? firstFieldError };
}

/** Runs a write: the outcome carries the refusal instead of throwing into the template. */
export async function attempt(work: () => Promise<unknown>): Promise<NtOutcome> {
  try {
    await work();
    return NT_OK;
  } catch (error) {
    return failureOf(error);
  }
}

export function feedbackOf(outcome: NtOutcome, successKey: string): NtFeedback {
  return outcome.ok
    ? { type: 'success', key: successKey, text: null }
    : { type: 'error', key: NT_UNKNOWN_ERROR_KEY, text: outcome.message };
}

// --- Values and dates ---

export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

export function toIsoDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now);
}

/** Amount in cents (rounded): the ledger compares the split of a payment cent for cent. */
export function toCents(value: string | number | null | undefined): number {
  return Math.round(toNumber(value) * 100);
}

/** Whether tax advances, price escrow and fees add up to the amount received, cent for cent. */
export function splitMatches(
  amount: number | null,
  taxAdvance: number | null,
  priceEscrow: number | null,
  fees: number | null,
): boolean {
  const total = toCents(amount);
  return total > 0 && toCents(taxAdvance) + toCents(priceEscrow) + toCents(fees) === total;
}

/** What is left of a payment after the parts already assigned (never negative). */
export function splitRemainder(
  amount: number | null,
  taxAdvance: number | null,
  priceEscrow: number | null,
): number {
  return Math.max(0, toCents(amount) - toCents(taxAdvance) - toCents(priceEscrow)) / 100;
}

export function isPositiveAmount(value: number | null | undefined): boolean {
  return toCents(value) > 0;
}

// --- Deed rules mirrored from the API (the API decides) ---

export const REAL_ESTATE_CATEGORIES: readonly NtDeedCategory[] = [
  'real_estate_conveyance',
  'donation',
  'division',
];

export const VALUELESS_CATEGORIES: readonly NtDeedCategory[] = [
  'succession_will',
  'protest',
  'corporate_minutes',
];

export function isRealEstate(category: NtDeedCategory): boolean {
  return REAL_ESTATE_CATEGORIES.includes(category);
}

export function isValueless(category: NtDeedCategory): boolean {
  return VALUELESS_CATEGORIES.includes(category);
}

/** An Italian real estate deed needs the tax scenario; a Swiss deed needs the canton. */
export function needsScenario(jurisdiction: NtJurisdiction, category: NtDeedCategory): boolean {
  return jurisdiction === 'IT' && isRealEstate(category);
}

export function needsCanton(jurisdiction: NtJurisdiction): boolean {
  return jurisdiction === 'CH';
}

/** Editable copy of the simulator inputs. */
export interface QuoteDraft {
  jurisdiction: NtJurisdiction;
  category: NtDeedCategory;
  scenario: NtQuotePayload['scenario'];
  canton: NtQuotePayload['canton'];
  price: number | null;
  prezzo_valore: boolean;
  cadastral_income: number | null;
  cadastral_category: string;
  appurtenance_income: number | null;
  appurtenance_category: string;
  mortgage_amount: number | null;
  previous_home_tax_paid: number | null;
  acquisition_price: number | null;
  investments: number | null;
  holding_years: number | null;
  client_is_withholding_agent: boolean;
}

export function blankQuoteDraft(): QuoteDraft {
  return {
    jurisdiction: 'IT',
    category: 'real_estate_conveyance',
    scenario: 'prima_casa',
    canton: null,
    price: null,
    prezzo_valore: false,
    cadastral_income: null,
    cadastral_category: 'A/2',
    appurtenance_income: null,
    appurtenance_category: 'C/6',
    mortgage_amount: null,
    previous_home_tax_paid: null,
    acquisition_price: null,
    investments: null,
    holding_years: null,
    client_is_withholding_agent: false,
  };
}

/** Payload of the simulator: only the fields that belong to the jurisdiction and the kind of deed are sent. */
export function quotePayloadOf(draft: QuoteDraft): NtQuotePayload {
  const payload: NtQuotePayload = {
    jurisdiction: draft.jurisdiction,
    category: draft.category,
    price: toNumber(draft.price),
    client_is_withholding_agent: draft.client_is_withholding_agent,
  };

  if (draft.jurisdiction === 'IT') {
    payload.mortgage_amount = toNumber(draft.mortgage_amount);
    payload.client_is_withholding_agent = draft.client_is_withholding_agent;

    if (needsScenario('IT', draft.category)) {
      payload.scenario = draft.scenario;
      payload.prezzo_valore = draft.prezzo_valore;
      payload.cadastral_income = toNumber(draft.cadastral_income);
      payload.cadastral_category = draft.cadastral_category;
      payload.previous_home_tax_paid =
        draft.scenario === 'prima_casa' ? toNumber(draft.previous_home_tax_paid) : 0;
      payload.appurtenances =
        toNumber(draft.appurtenance_income) > 0
          ? [
              {
                category: draft.appurtenance_category,
                income: toNumber(draft.appurtenance_income),
              },
            ]
          : [];
    } else if (draft.category === 'mortgage_deed') {
      payload.scenario = draft.scenario === 'prima_casa' ? 'prima_casa' : null;
    }
  } else {
    payload.canton = draft.canton;
    payload.client_is_withholding_agent = false;

    if (isRealEstate(draft.category)) {
      payload.acquisition_price = toNumber(draft.acquisition_price);
      payload.investments = toNumber(draft.investments);
      payload.holding_years = Math.max(0, Math.trunc(toNumber(draft.holding_years)));
    }
  }

  return payload;
}

/** Whether the simulator can ask the API: a value (unless the deed has none) and the data its jurisdiction needs. */
export function canQuote(draft: QuoteDraft): boolean {
  if (draft.jurisdiction === 'CH' && !draft.canton) {
    return false;
  }
  if (needsScenario(draft.jurisdiction, draft.category) && !draft.scenario) {
    return false;
  }
  return isValueless(draft.category) || toNumber(draft.price) > 0;
}

// --- Workflow and colours ---

/** States a dossier may move to by hand (the stipulation and the MUI move it by their own actions). */
export const MANUAL_TARGETS: readonly NtDossierStatus[] = [
  'draft',
  'due_diligence',
  'ready_for_deed',
  'archived',
];

export function nextStatuses(
  catalogs: NtCatalogs | null,
  status: NtDossierStatus,
): NtDossierStatus[] {
  return (catalogs?.dossier_transitions[status] ?? []).filter((target) =>
    MANUAL_TARGETS.includes(target),
  );
}

export function isStipulated(status: NtDossierStatus): boolean {
  return ['stipulated', 'registered_mui', 'transcribed', 'archived'].includes(status);
}

export function dossierColor(status: NtDossierStatus): string {
  switch (status) {
    case 'draft':
      return 'default';
    case 'due_diligence':
      return 'gold';
    case 'ready_for_deed':
      return 'blue';
    case 'stipulated':
    case 'registered_mui':
      return 'geekblue';
    case 'transcribed':
      return 'green';
    default:
      return 'default';
  }
}

export function muiColor(status: NtMuiStatus): string {
  switch (status) {
    case 'pending_generation':
      return 'default';
    case 'generated':
      return 'blue';
    case 'transmitted':
      return 'geekblue';
    case 'registered':
      return 'cyan';
    case 'transcribed_clean':
      return 'green';
    default:
      return 'red';
  }
}

export function riskColor(level: NtRiskLevel): string {
  return level === 'high' ? 'red' : level === 'medium' ? 'gold' : 'green';
}

export function escrowColor(status: NtEscrowStatus): string {
  return status === 'released' ? 'green' : status === 'release_authorized' ? 'blue' : 'gold';
}

/** Colour of the days left to the MUI deadline: red when overdue, gold within a week. */
export function deadlineColor(daysLeft: number): string {
  return daysLeft < 0 ? 'red' : daysLeft <= 7 ? 'gold' : 'default';
}

/** The price deposit can be released only after the transcription was verified clean. */
export function isReleasable(escrow: NtEscrow): boolean {
  return escrow.status === 'release_authorized' && escrow.clean_transcription_verified_at !== null;
}

export function repertoryLabel(entry: Pick<NtRepertoryEntry, 'repertory_number' | 'year'>): string {
  return `${entry.repertory_number}/${entry.year}`;
}

/** The first and the last day of a month as ISO dates. */
export function monthBounds(year: number, month: number): { from: string; to: string } {
  const last = new Date(year, month, 0).getDate();
  const label = `${month}`.padStart(2, '0');
  return { from: `${year}-${label}-01`, to: `${year}-${label}-${`${last}`.padStart(2, '0')}` };
}

/** Saves a text or blob as a file download (browser only). */
export function downloadAs(content: Blob | string, filename: string, type = 'text/plain'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
