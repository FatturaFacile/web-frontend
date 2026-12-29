import type {
  BillingCurrency,
  BillingInput,
  BillingLineInput,
  BillingDocumentStatus,
  DocumentParty,
  ToolDocumentLanguage,
} from '@core/models/tool-documents.model';
import { parseDecimal } from '@shared';
import { emptyDocumentParty } from '../documents/document-fields';
import { restoreState } from '../drafts/restore-state';

export interface BillingLine {
  description: string;
  quantity: string;
  unitPrice: string;
  /** Null until the VAT rates are known. */
  vatRate: number | null;
}

/**
 * The form of an invoice or quote, stored as it is in a draft. The API reads some of these names from a draft to
 * list the saved documents and to make an invoice of a quote.
 */
export interface BillingState {
  sender: DocumentParty;
  senderEmail: string;
  senderPhone: string;
  vatNumber: string;
  iban: string;
  logo: string;
  customer: DocumentParty;
  number: string;
  date: string;
  termDays: number;
  currency: BillingCurrency;
  /** Empty follows the language of the interface. */
  language: ToolDocumentLanguage | '';
  vatEnabled: boolean;
  lines: BillingLine[];
  notes: string;
  reference: string;
  closedOn: string;
  status: BillingDocumentStatus;
  /** The total of the latest calculation, for the list of saved documents. */
  total: number;
  sourceQuoteId: string;
}

const STATUSES: readonly BillingDocumentStatus[] = ['draft', 'issued', 'paid', 'accepted'];
const DEFAULT_TERM_DAYS = 30;

export function emptyLine(vatRate: number | null): BillingLine {
  return { description: '', quantity: '1', unitPrice: '', vatRate };
}

export function initialBillingState(date: string): BillingState {
  return {
    sender: emptyDocumentParty(),
    senderEmail: '',
    senderPhone: '',
    vatNumber: '',
    iban: '',
    logo: '',
    customer: emptyDocumentParty(),
    number: '',
    date,
    termDays: DEFAULT_TERM_DAYS,
    currency: 'CHF',
    language: '',
    vatEnabled: false,
    lines: [emptyLine(null)],
    notes: '',
    reference: '',
    closedOn: '',
    status: 'draft',
    total: 0,
    sourceQuoteId: '',
  };
}

function restoreParty(party: unknown): DocumentParty {
  return restoreState(emptyDocumentParty(), { ...(party as object) });
}

/** Rebuilds the form from a draft, or from the settings remembered of an earlier one. */
export function restoreBillingState(
  defaults: BillingState,
  payload: Record<string, unknown>,
): BillingState {
  const state = restoreState(defaults, payload);
  return {
    ...state,
    sender: restoreParty(state.sender),
    customer: restoreParty(state.customer),
    lines: state.lines.map((line) => restoreState(emptyLine(null), { ...line })),
    currency: state.currency === 'EUR' ? 'EUR' : 'CHF',
    status: STATUSES.includes(state.status) ? state.status : 'draft',
    logo: state.logo.startsWith('data:image/jpeg;base64,') ? state.logo : '',
  };
}

/** True when a quantity or price is typed that is not a number. */
export function isUnreadable(value: string, locale: string): boolean {
  return value.trim() !== '' && parseDecimal(value, locale) === null;
}

function lineInput(line: BillingLine, locale: string, standardRate: number): BillingLineInput {
  return {
    description: line.description,
    quantity: parseDecimal(line.quantity, locale),
    unit_price: parseDecimal(line.unitPrice, locale),
    vat_rate: line.vatRate ?? standardRate,
  };
}

/**
 * What is sent to the API, or null while there is neither a customer nor a line, or while a number cannot be read:
 * a total computed without it would be wrong.
 */
export function billingInput(
  state: BillingState,
  locale: string,
  language: ToolDocumentLanguage,
  standardRate: number,
): BillingInput | null {
  const started =
    state.customer.name.trim() !== '' ||
    state.lines.some((line) => `${line.description}${line.unitPrice}`.trim() !== '');
  const unreadable = state.lines.some(
    (line) => isUnreadable(line.quantity, locale) || isUnreadable(line.unitPrice, locale),
  );
  if (!started || unreadable) {
    return null;
  }
  return {
    sender: state.sender,
    sender_email: state.senderEmail,
    sender_phone: state.senderPhone,
    vat_number: state.vatNumber,
    iban: state.iban,
    customer: state.customer,
    number: state.number,
    date: state.date || null,
    term_days: state.termDays,
    currency: state.currency,
    language,
    vat_enabled: state.vatEnabled,
    lines: state.lines.map((line) => lineInput(line, locale, standardRate)),
    notes: state.notes,
    reference: state.reference,
    closed_on: state.closedOn || null,
    logo: state.logo,
  };
}
