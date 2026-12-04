import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  addressLine,
  canSearchRegistry,
  candidateIdsOf,
  conflictRows,
  countryOf,
  defaultChoices,
  detectPayloadOf,
  DuplicateKeys,
  failureOf,
  fieldResolutions,
  isProbableDuplicate,
  referenceRows,
  registryAutofill,
  registryIdentifier,
  sameDetection,
  scorePercent,
  takeAllFrom,
  vatNumberOf,
  warningKey,
} from './master-data.util';
import { match, previewPartner, registryResult, swissResult } from './master-data.testing';

const keys = (overrides: Partial<DuplicateKeys> = {}): DuplicateKeys => ({
  company_name: '',
  first_name: '',
  last_name: '',
  vat_number: '',
  uid_number: '',
  fiscal_code: '',
  iban: '',
  email: '',
  phone: '',
  type: 'client',
  country: 'IT',
  ...overrides,
});

describe('master data util', () => {
  it('searches the registries from three characters', () => {
    expect(canSearchRegistry('ab')).toBe(false);
    expect(canSearchRegistry('  ab ')).toBe(false);
    expect(canSearchRegistry('CHE')).toBe(true);
  });

  it('autofills the form from an Italian registry result without blanking anything', () => {
    const fill = registryAutofill(registryResult({ pec_address: null }), new Date('2026-12-04T10:00:00Z'));

    expect(fill.controls).toMatchObject({
      company_name: 'ROSSI COSTRUZIONI S.R.L.',
      legal_type: 'company',
      country: 'IT',
      vat_number: '00743110157',
      fiscal_code: '00743110157',
      sdi_code: 'ABC1234',
    });
    expect(fill.controls.pec).toBeUndefined();
    expect(fill.controls.uid_number).toBeUndefined();
    expect(fill.address).toEqual({ street: 'VIA ROMA', house_number: '1', postal_code: '20100', city: 'MILANO', state_canton: 'MI' });
    expect(fill.registry).toEqual({
      registry_source: 'ItalianBusinessRegisterCciaa',
      rea_number_province: 'MI-1234567',
      share_capital: 10000,
      legal_form: 'SRL',
      vat_active_status: 'Active',
      registry_last_verified_at: '2026-12-04T10:00:00.000Z',
    });
    expect(fill.filled).toContain('company_name');
    expect(fill.filled).toContain('address.street');
    expect(fill.filled).not.toContain('pec');
  });

  it('writes the UID and, for a VAT-liable Swiss company, the VAT number with MWST', () => {
    expect(registryAutofill(swissResult()).controls).toMatchObject({
      country: 'CH',
      uid_number: 'CHE-116.281.710',
      vat_number: 'CHE-116.281.710 MWST',
    });
    expect(vatNumberOf(swissResult({ vat_active_status: 'Inactive' }))).toBeNull();
    expect(countryOf(swissResult({ registered_address: { ...swissResult().registered_address, country_iso: null } }))).toBe('CH');
  });

  it('keeps the legal name empty when VIES gives none', () => {
    const fill = registryAutofill(registryResult({ legal_name: '' }));

    expect(fill.controls.company_name).toBeUndefined();
    expect(fill.controls.legal_type).toBeUndefined();
  });

  it('describes a result: identifier and address line', () => {
    expect(registryIdentifier(swissResult())).toBe('CHE-116.281.710');
    expect(registryIdentifier(registryResult())).toBe('IT00743110157');
    expect(addressLine(registryResult())).toBe('VIA ROMA 1, 20100 MILANO (MI)');
  });

  it('maps the registry warnings to their message keys', () => {
    expect(warningKey({ registry: 'ch', reason: 'circuit_open' })).toBe('MDM.UI.registry.warning.circuitOpen');
    expect(warningKey({ registry: 'it', reason: 'unavailable' })).toBe('MDM.UI.registry.warning.unavailable');
  });

  it('builds the detection payload from the filled key fields only', () => {
    expect(detectPayloadOf(keys(), null)).toBeNull();
    expect(detectPayloadOf(keys({ type: 'supplier' }), null)).toBeNull();

    const payload = detectPayloadOf(keys({ company_name: ' Rossi ', vat_number: 'IT0074311015' }), 'p-9', true);

    expect(payload).toEqual({
      company_name: 'Rossi',
      vat_number: 'IT0074311015',
      type: 'client',
      country: 'IT',
      exclude_partner_id: 'p-9',
      persist: true,
    });
    expect(sameDetection(payload, { ...payload })).toBe(true);
    expect(sameDetection(payload, null)).toBe(false);
  });

  it('scores: probable from 90, clamps the progress, lists the recorded candidates', () => {
    expect(isProbableDuplicate(match('a', 90))).toBe(true);
    expect(isProbableDuplicate(match('a', 89.9))).toBe(false);
    expect(scorePercent(140)).toBe(100);
    expect(scorePercent(-3)).toBe(0);
    expect(candidateIdsOf([match('a', 90, { candidate_id: 'c-1' }), match('b')])).toEqual(['c-1']);
  });

  it('reads the refusal of the API: the problem detail first', () => {
    const problem = new HttpErrorResponse({ status: 422, error: { detail: 'Merge refused', message: 'x' } });

    expect(failureOf(problem)).toEqual({ ok: false, message: 'Merge refused', status: 422 });
    expect(failureOf(new Error('x'))).toEqual({ ok: false, message: null, status: null });
  });

  describe('merge matrix', () => {
    const left = previewPartner('p-1', { email: null, vat_number: '1', phone: '021234567' });
    const right = previewPartner('p-2', { email: 'a@rossi.it', vat_number: '1', phone: '029999999' });

    it('keeps the fields that carry a value and flags the conflicts', () => {
      const rows = conflictRows([left, right]);
      const byField = Object.fromEntries(rows.map((row) => [row.field, row]));

      expect(byField['company_name'].conflict).toBe(true);
      expect(byField['vat_number'].conflict).toBe(false);
      expect(byField['email'].conflict).toBe(false);
      expect(byField['email'].hasValue).toBe(true);
      expect(byField['phone'].conflict).toBe(true);
      expect(byField['iban']).toBeUndefined();
    });

    it('defaults to the survivor value, or the first partner that has one', () => {
      const rows = conflictRows([left, right]);

      expect(defaultChoices(rows, 'p-1')).toEqual({ company_name: 'p-1', phone: 'p-1' });
      expect(defaultChoices(rows, 'p-2')).toEqual({ company_name: 'p-2', phone: 'p-2' });
    });

    it('sends only the fields taken from another partner, never an empty value', () => {
      const rows = conflictRows([left, right]);

      expect(fieldResolutions(rows, { company_name: 'p-2', phone: 'p-1' }, 'p-1')).toEqual({ company_name: 'p-2' });
      expect(fieldResolutions(rows, { email: 'p-1' }, 'p-2')).toEqual({});
    });

    it('takes all conflicting fields from one partner', () => {
      const rows = conflictRows([left, right]);

      expect(takeAllFrom(rows, 'p-2', { company_name: 'p-1', phone: 'p-1' })).toEqual({ company_name: 'p-2', phone: 'p-2' });
    });
  });

  it('lists the audit references, the largest first', () => {
    expect(referenceRows({ 'b.x': 1, 'a.x': 1, 'c.x': 9 }).map((row) => row.reference)).toEqual(['c.x', 'a.x', 'b.x']);
  });
});
