import { FormControl, FormGroup } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { httpError, i18nStub } from '../testing/supplier-area-fixtures';
import {
  applyFieldErrors,
  fieldToControlPath,
  parseApiError,
  statusErrorKey,
  SupplierErrorFormatter,
} from './supplier-api-error';

describe('parseApiError', () => {
  it('reads the qualification shape (invalid_params)', () => {
    const parsed = parseApiError(
      httpError(422, { detail: 'x', invalid_params: [{ code: 'invalid_code', params: { max: 3 } }] }),
    );
    expect(parsed.code).toBe('invalid_code');
    expect(parsed.params).toEqual({ max: 3 });
    expect(parsed.status).toBe(422);
  });

  it('reads the order shape (code) and field errors', () => {
    const parsed = parseApiError(
      httpError(422, { code: 'ASN_SSCC_INVALID', errors: { 'lines.0.quantity': ['Too big'] } }),
    );
    expect(parsed.code).toBe('ASN_SSCC_INVALID');
    expect(parsed.fieldErrors['lines.0.quantity']).toEqual(['Too big']);
  });

  it('shows the translated detail instead of the field message of a supplier portal rule', () => {
    const parsed = parseApiError(
      httpError(422, { code: 'supplier_portal.errors.proposal_already_open', detail: 'Tradotto', errors: { status: ['English'] } }),
    );

    expect(parsed.fieldErrors).toEqual({ status: ['Tradotto'] });
  });

  it('treats anything else as a network failure', () => {
    expect(parseApiError(new Error('boom')).status).toBe(0);
  });
});

describe('statusErrorKey and fieldToControlPath', () => {
  it('maps statuses to dictionary keys', () => {
    expect(statusErrorKey(0)).toBe('SUPPLIER_AREA.ERROR.NETWORK');
    expect(statusErrorKey(403)).toBe('SUPPLIER_AREA.ERROR.FORBIDDEN');
    expect(statusErrorKey(404)).toBe('SUPPLIER_AREA.ERROR.NOT_FOUND');
    expect(statusErrorKey(429)).toBe('SUPPLIER_AREA.ERROR.RATE_LIMITED');
    expect(statusErrorKey(500)).toBe('SUPPLIER_AREA.ERROR.GENERIC');
  });

  it('turns snake case API fields into camel case control paths', () => {
    expect(fieldToControlPath('lines.0.unit_price')).toBe('lines.0.unitPrice');
  });
});

describe('applyFieldErrors', () => {
  it('sets the server message on the control and returns the fields without a control', () => {
    const form = new FormGroup({ reference: new FormControl('') });
    const unmapped = applyFieldErrors(
      form,
      httpError(422, { errors: { reference: ['Taken'], other: ['Elsewhere'] } }),
    );
    expect(form.controls.reference.errors).toEqual({ serverError: 'Taken' });
    expect(form.controls.reference.touched).toBe(true);
    expect(unmapped).toEqual(['Elsewhere']);
  });

  it('remaps the field name before looking for the control', () => {
    const form = new FormGroup({ reference: new FormControl('') });
    applyFieldErrors(form, httpError(422, { errors: { ref: ['Bad'] } }), () => 'reference');
    expect(form.controls.reference.errors).toEqual({ serverError: 'Bad' });
  });
});

describe('SupplierErrorFormatter', () => {
  let formatter: SupplierErrorFormatter;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: I18nService,
          useValue: i18nStub({
            'SUPPLIER_QUALIFICATION.ERROR.invalid_code': 'Code refused',
            'SUPPLIER_ORDERS.ERROR.ASN_SSCC_INVALID': 'SSCC {{sscc}} invalid',
            'SUPPLIER_AREA.ERROR.GENERIC': 'Generic',
            'SUPPLIER_AREA.ERROR.NETWORK': 'Offline',
          }),
        },
      ],
    });
    formatter = TestBed.inject(SupplierErrorFormatter);
  });

  it('uses the dictionary text of a qualification code', () => {
    expect(formatter.message(httpError(422, { invalid_params: [{ code: 'invalid_code' }] }))).toBe('Code refused');
  });

  it('uses the dictionary text of an order code with its parameters', () => {
    expect(formatter.message(httpError(422, { code: 'ASN_SSCC_INVALID', params: { sscc: '123' } }))).toBe(
      'SSCC 123 invalid',
    );
  });

  it('falls back to a field message, then the server detail on a client error', () => {
    expect(formatter.message(httpError(422, { errors: { a: ['Field text'] } }))).toBe('Field text');
    expect(formatter.message(httpError(409, { detail: 'Server words' }))).toBe('Server words');
  });

  it('never shows server detail of a 5xx or a 401', () => {
    expect(formatter.message(httpError(500, { detail: 'stack trace' }))).toBe('Generic');
    expect(formatter.message(httpError(401, { detail: 'Unauthenticated.' }))).not.toBe('Unauthenticated.');
  });

  it('says the network is down for status 0', () => {
    expect(formatter.message(httpError(0))).toBe('Offline');
  });
});
