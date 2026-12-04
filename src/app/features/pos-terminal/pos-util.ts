import {
  PosCustomer,
  PosDocumentType,
  PosJurisdiction,
  PosShortcuts,
  PosTerminal,
  PosTerminalSettings,
  POS_INVOICE_DOCUMENT_TYPES,
} from './pos-terminal.models';

/** A RFC 4122 v4 UUID, also on insecure origins where `crypto.randomUUID` is missing. */
export function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// --- Shortcuts ---

export const DEFAULT_SHORTCUTS: PosShortcuts = {
  search: 'F2',
  customer: 'F4',
  park: 'F8',
  split_payment: 'F9',
  quick_cash: 'F12',
  cancel: 'Escape',
};

export type PosShortcutAction = keyof PosShortcuts;

/** The shortcuts of a terminal: the configured ones over the defaults (blank values fall back). */
export function resolveShortcuts(settings: PosTerminalSettings | null | undefined): PosShortcuts {
  const resolved: PosShortcuts = { ...DEFAULT_SHORTCUTS };
  for (const action of Object.keys(DEFAULT_SHORTCUTS) as PosShortcutAction[]) {
    const configured = settings?.shortcuts?.[action];
    if (typeof configured === 'string' && configured.trim() !== '') {
      resolved[action] = configured.trim();
    }
  }
  return resolved;
}

/** Finds the action bound to a pressed key (`event.key`, case-insensitive for single characters). */
export function matchShortcut(
  shortcuts: PosShortcuts,
  event: { key: string; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean },
): PosShortcutAction | null {
  for (const action of Object.keys(shortcuts) as PosShortcutAction[]) {
    const binding = shortcuts[action];
    const parts = binding.split('+').map((part) => part.trim().toLowerCase());
    const key = parts[parts.length - 1];
    const wantsCtrl = parts.includes('ctrl');
    const wantsAlt = parts.includes('alt');

    if (
      event.key.toLowerCase() === key &&
      Boolean(event.ctrlKey) === wantsCtrl &&
      Boolean(event.altKey) === wantsAlt &&
      !event.metaKey
    ) {
      return action;
    }
  }
  return null;
}

// --- Terminal helpers ---

/** Cash rounding to 0.05 applies to Swiss terminals unless the settings turn it off. */
export function usesCashRounding(
  terminal: Pick<PosTerminal, 'jurisdiction' | 'settings'> | null,
): boolean {
  return terminal?.jurisdiction === 'CH' && terminal.settings?.rounding?.mode !== 'none';
}

export function currencyOf(jurisdiction: PosJurisdiction | undefined): 'CHF' | 'EUR' {
  return jurisdiction === 'CH' ? 'CHF' : 'EUR';
}

/** Document types the cashier may choose per jurisdiction. */
export function documentTypesFor(jurisdiction: PosJurisdiction | undefined): PosDocumentType[] {
  return jurisdiction === 'CH'
    ? ['receipt', 'swiss_qr_bill']
    : ['receipt', 'fattura_pa', 'documento_commerciale'];
}

/** Default cash denominations (banknotes and coins) when the terminal settings define none. */
export function defaultDenominations(jurisdiction: PosJurisdiction | undefined): string[] {
  return jurisdiction === 'CH'
    ? [
        '200.00',
        '100.00',
        '50.00',
        '20.00',
        '10.00',
        '5.00',
        '2.00',
        '1.00',
        '0.50',
        '0.20',
        '0.10',
        '0.05',
      ]
    : [
        '200.00',
        '100.00',
        '50.00',
        '20.00',
        '10.00',
        '5.00',
        '2.00',
        '1.00',
        '0.50',
        '0.20',
        '0.10',
        '0.05',
        '0.02',
        '0.01',
      ];
}

/** Quick cash buttons (banknote denominations of the jurisdiction). */
export function quickCashAmounts(jurisdiction: PosJurisdiction | undefined): string[] {
  return jurisdiction === 'CH' ? ['10', '20', '50', '100', '200'] : ['5', '10', '20', '50', '100'];
}

// --- Customer validation ---

export type PosDocumentIssue =
  | 'customer_required'
  | 'fiscal_id_required'
  | 'sdi_or_pec_required'
  | 'address_required'
  | 'uid_required';

/**
 * What a document type still needs from the customer: invoices need a customer; `fattura_pa` needs a P.IVA or Codice
 * Fiscale and an SDI code or PEC; `swiss_qr_bill` needs the UID/MWST number and, for a customer created at the till,
 * the address. An empty list means the document can be issued.
 */
export function documentIssues(
  documentType: PosDocumentType,
  customer: PosCustomer | null,
): PosDocumentIssue[] {
  if (!POS_INVOICE_DOCUMENT_TYPES.includes(documentType)) {
    return [];
  }
  if (customer === null) {
    return ['customer_required'];
  }

  const issues: PosDocumentIssue[] = [];
  const filled = (value: string | null | undefined): boolean => (value ?? '').trim() !== '';

  if (documentType === 'fattura_pa') {
    if (!filled(customer.vat_number) && !filled(customer.fiscal_code)) {
      issues.push('fiscal_id_required');
    }
    if (!filled(customer.sdi_code) && !filled(customer.pec)) {
      issues.push('sdi_or_pec_required');
    }
  }

  if (documentType === 'swiss_qr_bill') {
    if (!filled(customer.uid_number) && !filled(customer.vat_number)) {
      issues.push('uid_required');
    }
    if (customer.pending && !filled(customer.new_customer?.address)) {
      issues.push('address_required');
    }
  }

  return issues;
}

/** Display name of a customer form (company name or first and last name). */
export function customerDisplayName(fields: {
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
}): string {
  const company = (fields.company_name ?? '').trim();
  if (company !== '') {
    return company;
  }
  return `${fields.first_name ?? ''} ${fields.last_name ?? ''}`.trim();
}

/** Conflict codes of the server that have their own label (`POSTERMINAL.V.conflict.<code>`). */
export const POS_CONFLICT_CODES = [
  'insufficient_stock',
  'serial_unavailable',
  'gift_card_balance',
] as const;

export function isKnownConflictCode(
  code: string | null,
): code is (typeof POS_CONFLICT_CODES)[number] {
  return code !== null && (POS_CONFLICT_CODES as readonly string[]).includes(code);
}

// --- Quick customer form ---

export type PosCustomerFormError =
  | 'name'
  | 'vat'
  | 'fiscal_code'
  | 'fiscal_id_required'
  | 'sdi'
  | 'pec'
  | 'uid'
  | 'address'
  | 'email';

/** Fields of the quick-create form that the validation looks at. */
export interface PosCustomerFormValues {
  isCompany: boolean;
  company_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  vat_number?: string | null;
  fiscal_code?: string | null;
  sdi_code?: string | null;
  pec?: string | null;
  uid_number?: string | null;
  email?: string | null;
  address?: string | null;
}

const present = (value: string | null | undefined): value is string => (value ?? '').trim() !== '';

/**
 * Validation of the customer created at the till. Italy needs a P.IVA or a Codice Fiscale (format checked), the SDI
 * code (7 characters) or PEC are optional but validated when given; Switzerland needs the address and validates the
 * UID/MWST number when given.
 */
export function validateCustomerForm(
  form: PosCustomerFormValues,
  jurisdiction: PosJurisdiction,
): PosCustomerFormError[] {
  const errors: PosCustomerFormError[] = [];
  const name = form.isCompany
    ? form.company_name
    : `${form.first_name ?? ''}${form.last_name ?? ''}`;
  if (!present(name)) {
    errors.push('name');
  }

  if (present(form.email) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    errors.push('email');
  }

  if (jurisdiction === 'IT') {
    if (!present(form.vat_number) && !present(form.fiscal_code)) {
      errors.push('fiscal_id_required');
    }
    if (present(form.vat_number) && !/^(IT)?\d{11}$/i.test(form.vat_number.trim())) {
      errors.push('vat');
    }
    if (present(form.fiscal_code) && !/^([A-Z0-9]{16}|\d{11})$/i.test(form.fiscal_code.trim())) {
      errors.push('fiscal_code');
    }
    if (present(form.sdi_code) && !/^[A-Z0-9]{7}$/i.test(form.sdi_code.trim())) {
      errors.push('sdi');
    }
    if (present(form.pec) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.pec.trim())) {
      errors.push('pec');
    }
  } else {
    if (!present(form.address)) {
      errors.push('address');
    }
    if (
      present(form.uid_number) &&
      !/^CHE-?\d{3}\.?\d{3}\.?\d{3}(\s?(MWST|TVA|IVA|HR))?$/i.test(form.uid_number.trim())
    ) {
      errors.push('uid');
    }
  }

  return errors;
}
