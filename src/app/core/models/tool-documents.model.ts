/** The invoice and the quote of the tools, which share their form. */
export type BillingTool = 'qr-invoice' | 'quote';

export type ToolDocumentLanguage = 'it' | 'de' | 'fr' | 'en';

export type BillingCurrency = 'CHF' | 'EUR';

export type BillingDocumentStatus = 'draft' | 'issued' | 'paid' | 'accepted';

/** A sender, customer or recipient. */
export interface DocumentParty {
  name: string;
  street: string;
  house_number: string;
  postal_code: string;
  town: string;
  country: string;
}

export interface BillingLineInput {
  description: string;
  quantity: number | null;
  unit_price: number | null;
  vat_rate: number | null;
}

/** Body of `POST /tools/{qr-invoice|quote}/calculate` and `/pdf`. */
export interface BillingInput {
  sender: DocumentParty;
  sender_email: string;
  sender_phone: string;
  vat_number: string;
  iban: string;
  customer: DocumentParty;
  number: string;
  date: string | null;
  term_days: number;
  currency: BillingCurrency;
  language: ToolDocumentLanguage;
  vat_enabled: boolean;
  lines: BillingLineInput[];
  notes: string;
  reference: string;
  closed_on: string | null;
  logo: string;
}

export interface BillingVat {
  rate: number;
  taxable: number;
  tax: number;
}

export interface Billing {
  /** What is missing or wrong; empty when the document can be printed. */
  issues: string[];
  line_amounts: (number | null)[];
  vat_rows: BillingVat[];
  net_total: number;
  tax_total: number;
  total: number;
  due_date: string | null;
  reference_type: 'QRR' | 'SCOR' | 'NON';
  reference: string;
  payload: string | null;
  file_name: string;
}

export interface BillingOverviewRow {
  id: string;
  number: string;
  customer: string;
  date: string;
  currency: string;
  total: number;
  status: BillingDocumentStatus;
}

export interface BillingOverview {
  next_number: string;
  documents: BillingOverviewRow[];
  open_totals: { currency: string; total: number }[];
  /** The sender and settings of the newest draft, with the names used by the form. */
  defaults: Record<string, unknown> | null;
}

/** The company as the sender of a new document. */
export interface ToolSender extends DocumentParty {
  vat_number: string;
  iban: string;
}

export type LetterWindow = 'left' | 'right';

/** Body of `POST /tools/commercial-letter/calculate` and `/pdf`. */
export interface LetterInput {
  sender: DocumentParty;
  sender_email: string;
  sender_phone: string;
  logo: string;
  recipient: DocumentParty;
  window: LetterWindow;
  place: string;
  date: string | null;
  subject: string;
  salutation: string;
  body: string;
  closing: string;
  signature: string;
  language: ToolDocumentLanguage;
}

export interface LetterCheck {
  issues: string[];
  file_name: string;
}

export interface LetterTemplate {
  id: string;
  subject: string;
  body: string;
  salutation: string;
  closing: string;
}

export interface LetterCatalog {
  salutation: string;
  closing: string;
  templates: LetterTemplate[];
}
