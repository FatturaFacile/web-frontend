import { HttpErrorResponse } from '@angular/common/http';
import { InvoiceDetailResource } from '@core';
import { describe, expect, it } from 'vitest';
import { buildContactPaPayload } from './pa-contact.form';
import {
  buildPaInvoicePayload,
  buildPaLinePayload,
  paFieldElementId,
  paFieldTarget,
  paInvoiceDefaults,
  paSectionVisible,
} from './pa-invoice.form';
import { isPaSendError, issueView, sortedIssueViews } from './pa-validation.util';

describe('customer PA payload', () => {
  it('keeps the healthcare data of a public administration only', () => {
    expect(
      buildContactPaPayload({
        is_public_administration: true,
        is_healthcare_entity: true,
        nso_endpoint_id: ' 0201:ABC ',
      }),
    ).toEqual({
      is_public_administration: true,
      is_healthcare_entity: true,
      nso_endpoint_id: '0201:ABC',
    });
    expect(
      buildContactPaPayload({
        is_public_administration: false,
        is_healthcare_entity: true,
        nso_endpoint_id: '0201:ABC',
      }),
    ).toEqual({
      is_public_administration: false,
      is_healthcare_entity: false,
      nso_endpoint_id: null,
    });
    expect(
      buildContactPaPayload({
        is_public_administration: true,
        is_healthcare_entity: false,
        nso_endpoint_id: '0201:ABC',
      }),
    ).toMatchObject({ nso_endpoint_id: null });
  });
});

describe('invoice PA payload', () => {
  const value = {
    pa_cig: ' z1a2b3c4d5 ',
    pa_cup: '',
    pa_cig_exemption_reason: '',
    pa_split_payment_exemption: null,
    pa_reference_block: 'order' as const,
    pa_reference_id: ' PO-7 ',
    pa_reference_date: new Date(2026, 10, 5),
  };

  it('upper-cases the codes, trims the reference and writes the date as a local day', () => {
    expect(buildPaInvoicePayload(value)).toEqual({
      pa_cig: 'Z1A2B3C4D5',
      pa_cup: null,
      pa_cig_exemption_reason: null,
      pa_split_payment_exemption: null,
      pa_reference_block: 'order',
      pa_reference_id: 'PO-7',
      pa_reference_date: '2026-11-05',
    });
  });

  it('leaves an empty line CIG / CUP out, so the header value applies', () => {
    expect(buildPaLinePayload({ pa_cig: '', pa_cup: '' })).toEqual({});
    expect(buildPaLinePayload({ pa_cig: 'z1a2b3c4d5', pa_cup: '' })).toEqual({
      pa_cig: 'Z1A2B3C4D5',
    });
  });

  it('copies the PA data of a template but never the link to an NSO order', () => {
    const template = {
      pa_cig: 'Z1A2B3C4D5',
      pa_reference_date: '2026-11-05',
      nso_order_id: 'o-1',
    } as InvoiceDetailResource;

    const defaults = paInvoiceDefaults(template);

    expect(defaults.pa_cig).toBe('Z1A2B3C4D5');
    expect(defaults.pa_reference_date?.getDate()).toBe(5);
    expect(defaults).not.toHaveProperty('nso_order_id');
    expect(paInvoiceDefaults(null).pa_cig).toBe('');
  });

  it('opens the section for a public administration, or when a CIG / CUP is already set', () => {
    const closed = {
      publicAdministration: false,
      opened: false,
      value: { pa_cig: '', pa_cup: '' },
      lines: [],
    };

    expect(paSectionVisible(closed)).toBe(false);
    expect(paSectionVisible({ ...closed, publicAdministration: true })).toBe(true);
    expect(paSectionVisible({ ...closed, opened: true })).toBe(true);
    expect(paSectionVisible({ ...closed, value: { pa_cig: 'X', pa_cup: '' } })).toBe(true);
    expect(paSectionVisible({ ...closed, lines: [{ pa_cig: '', pa_cup: 'Y' }] })).toBe(true);
  });
});

describe('PA issue fields', () => {
  it('reads where the field of an issue lives', () => {
    expect(paFieldTarget('contact.sdi_code')).toEqual({ kind: 'contact', field: 'sdi_code' });
    expect(paFieldTarget('pa_cig')).toEqual({ kind: 'invoice', field: 'pa_cig' });
    expect(paFieldTarget('items.2.pa_cup')).toEqual({ kind: 'line', index: 2, field: 'pa_cup' });
    expect(paFieldTarget('split_payment')).toEqual({ kind: 'invoice', field: 'split_payment' });
    expect(paFieldTarget('nso_order_id')).toEqual({ kind: 'none' });
    expect(paFieldTarget('invoice')).toEqual({ kind: 'none' });
    expect(paFieldTarget(null)).toEqual({ kind: 'none' });
  });

  it('names the element of the invoice form a target points to', () => {
    expect(paFieldElementId(paFieldTarget('pa_cig'))).toBe('pa-field-pa_cig');
    expect(paFieldElementId(paFieldTarget('items.0.pa_cig'))).toBe('pa-line-pa_cig-0');
    expect(paFieldElementId(paFieldTarget('split_payment'))).toBe('split_payment');
    expect(paFieldElementId(paFieldTarget('contact.sdi_code'))).toBeNull();
  });

  it('shows the line of an issue 1-based and sorts general issues last', () => {
    const issues = [
      { code: 'a', field: 'invoice', line: null, message: 'general' },
      { code: 'b', field: 'items.0.pa_cig', line: null, message: 'line' },
      { code: 'c', field: 'pa_cup', line: 4, message: 'header' },
    ];

    expect(issueView(issues[1]).line).toBe(1);
    expect(issueView(issues[2]).line).toBe(4);
    expect(sortedIssueViews(issues).map((view) => view.message)).toEqual([
      'line',
      'header',
      'general',
    ]);
  });
});

describe('PA send refusals', () => {
  const refused = (errors: Record<string, string[]>, status = 422) =>
    new HttpErrorResponse({ status, error: { message: 'x', errors } });

  it('recognises a 422 of the PA rules', () => {
    for (const field of [
      'contact.sdi_code',
      'pa_cig',
      'pa_cup',
      'items.3.pa_cig',
      'split_payment',
      'nso_order_id',
      'invoice',
    ]) {
      expect(isPaSendError(refused({ [field]: ['x'] }))).toBe(true);
    }
  });

  it('ignores other refusals', () => {
    expect(isPaSendError(refused({ date: ['x'] }))).toBe(false);
    expect(isPaSendError(refused({ pa_cig: ['x'] }, 500))).toBe(false);
    expect(isPaSendError(new Error('boom'))).toBe(false);
  });
});
