import { FormControl, NonNullableFormBuilder, Validators } from '@angular/forms';
import { InvoiceDetailResource, InvoiceItemResource, PaReferenceBlock } from '@core';
import { cigValidator, cupValidator, normalizeCode } from './pa-codes';

/** Controls of the public administration section of the invoice form; the names are the keys of the payload, so API errors bind to them. */
export function createPaInvoiceControls(fb: NonNullableFormBuilder) {
  return {
    pa_cig: fb.control('', [cigValidator]),
    pa_cup: fb.control('', [cupValidator]),
    pa_cig_exemption_reason: new FormControl<string | null>(null),
    pa_split_payment_exemption: new FormControl<string | null>(null),
    pa_reference_block: new FormControl<PaReferenceBlock | null>(null),
    pa_reference_id: fb.control('', [Validators.maxLength(20)]),
    pa_reference_date: new FormControl<Date | null>(null),
  };
}

/** CIG and CUP of a line (an empty one takes the value of the header). */
export function createPaLineControls(fb: NonNullableFormBuilder, item?: InvoiceItemResource) {
  return {
    pa_cig: fb.control(item?.pa_cig ?? '', [cigValidator]),
    pa_cup: fb.control(item?.pa_cup ?? '', [cupValidator]),
  };
}

export interface PaInvoiceValue {
  pa_cig: string;
  pa_cup: string;
  pa_cig_exemption_reason: string | null;
  pa_split_payment_exemption: string | null;
  pa_reference_block: PaReferenceBlock | null;
  pa_reference_id: string;
  pa_reference_date: Date | null;
}

/** Local `yyyy-MM-dd` (a date picker value must not shift through UTC). */
function isoDate(date: Date): string {
  const part = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}`;
}

/** Values of the PA controls for an invoice used as a template (a duplicate). The link to an NSO order is not copied. */
export function paInvoiceDefaults(template: InvoiceDetailResource | null): PaInvoiceValue {
  return {
    pa_cig: template?.pa_cig ?? '',
    pa_cup: template?.pa_cup ?? '',
    pa_cig_exemption_reason: template?.pa_cig_exemption_reason ?? null,
    pa_split_payment_exemption: template?.pa_split_payment_exemption ?? null,
    pa_reference_block: template?.pa_reference_block ?? null,
    pa_reference_id: template?.pa_reference_id ?? '',
    pa_reference_date: template?.pa_reference_date
      ? new Date(`${template.pa_reference_date}T00:00:00`)
      : null,
  };
}

export interface PaInvoicePayload {
  pa_cig: string | null;
  pa_cup: string | null;
  pa_cig_exemption_reason: string | null;
  pa_split_payment_exemption: string | null;
  pa_reference_block: PaReferenceBlock | null;
  pa_reference_id: string | null;
  pa_reference_date: string | null;
}

/** PA part of the create payload: codes upper-cased, an empty field is null. */
export function buildPaInvoicePayload(value: PaInvoiceValue): PaInvoicePayload {
  return {
    pa_cig: normalizeCode(value.pa_cig),
    pa_cup: normalizeCode(value.pa_cup),
    pa_cig_exemption_reason: value.pa_cig_exemption_reason || null,
    pa_split_payment_exemption: value.pa_split_payment_exemption || null,
    pa_reference_block: value.pa_reference_block,
    pa_reference_id: value.pa_reference_id.trim() || null,
    pa_reference_date: value.pa_reference_date ? isoDate(value.pa_reference_date) : null,
  };
}

/** CIG / CUP of a line, left out when empty so the header value applies. */
export function buildPaLinePayload(line: { pa_cig: string; pa_cup: string }): {
  pa_cig?: string;
  pa_cup?: string;
} {
  const cig = normalizeCode(line.pa_cig);
  const cup = normalizeCode(line.pa_cup);
  return { ...(cig ? { pa_cig: cig } : {}), ...(cup ? { pa_cup: cup } : {}) };
}

/** The section opens by itself when the customer is a public administration or a CIG / CUP is already set. */
export function paSectionVisible(input: {
  publicAdministration: boolean;
  opened: boolean;
  value: Pick<PaInvoiceValue, 'pa_cig' | 'pa_cup'>;
  lines: { pa_cig: string; pa_cup: string }[];
}): boolean {
  return (
    input.publicAdministration ||
    input.opened ||
    input.value.pa_cig.trim() !== '' ||
    input.value.pa_cup.trim() !== '' ||
    input.lines.some((line) => line.pa_cig.trim() !== '' || line.pa_cup.trim() !== '')
  );
}

/** Where the "go to field" of a blocking issue leads. */
export type PaFieldTarget =
  | { kind: 'contact'; field: string }
  | { kind: 'invoice'; field: string }
  | { kind: 'line'; field: string; index: number }
  | { kind: 'none' };

/**
 * Reads the `field` of an issue of the validation (`contact.sdi_code`, `pa_cig`, `items.2.pa_cig`, `split_payment`,
 * `nso_order_id`, `invoice`): the customer form, a field of the invoice, a field of a line, or nothing to go to.
 */
export function paFieldTarget(field: string | null | undefined): PaFieldTarget {
  if (!field || field === 'invoice') {
    return { kind: 'none' };
  }
  if (field.startsWith('contact.')) {
    return { kind: 'contact', field: field.slice('contact.'.length) };
  }
  const line = /^items\.(\d+)\.(.+)$/.exec(field);
  if (line) {
    return { kind: 'line', index: Number(line[1]), field: line[2] };
  }
  return field === 'nso_order_id' ? { kind: 'none' } : { kind: 'invoice', field };
}

/** Id of the element of the invoice form a target points to (null when there is none). */
export function paFieldElementId(target: PaFieldTarget): string | null {
  switch (target.kind) {
    case 'invoice':
      return target.field === 'split_payment' ? 'split_payment' : `pa-field-${target.field}`;
    case 'line':
      return `pa-line-${target.field}-${target.index}`;
    default:
      return null;
  }
}
