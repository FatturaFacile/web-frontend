import { describe, expect, it } from 'vitest';
import { CUSTOMS_ROUTES } from '../customs.routes';
import {
  CUSTOMS_CERTIFICATE_STATUSES,
  CUSTOMS_CERTIFICATE_TYPES,
  CUSTOMS_ORIGIN_CERTIFICATES_PAGE,
  CUSTOMS_ORIGIN_CRITERIA,
} from './origin-certificates.page';

const tab = CUSTOMS_ORIGIN_CERTIFICATES_PAGE.tabs[0];

describe('Customs origin certificates page', () => {
  it('reads and writes inside the customs API under the customs module', () => {
    expect(tab.module).toBe('customs');
    expect(tab.list.path).toBe('/customs/origin-certificates');
    for (const action of [tab.create, ...(tab.rowActions ?? []), ...(tab.toolbar ?? [])]) {
      expect(action?.path.startsWith('/customs/origin-certificates')).toBe(true);
    }
  });

  it('is mounted as a lazy route of the customs area', () => {
    const route = CUSTOMS_ROUTES.find((candidate) => candidate.path === 'origin-certificates');
    expect(route?.data?.['page']).toBe(CUSTOMS_ORIGIN_CERTIFICATES_PAGE);
    expect(route?.data?.['breadcrumb']).toBe('NAV.CUSTOMS_ORIGIN_CERTIFICATES');
  });

  it('offers the types, statuses and criteria of the API', () => {
    expect([...CUSTOMS_CERTIFICATE_TYPES]).toEqual(['eur1', 'eur_med', 'atr']);
    expect([...CUSTOMS_CERTIFICATE_STATUSES]).toEqual(['issued', 'cancelled', 'replaced']);
    expect([...CUSTOMS_ORIGIN_CRITERIA]).toEqual(['P', 'W', 'Q', 'Y', 'X']);
  });

  it('sends the payload fields the issue FormRequest validates', () => {
    expect(tab.create?.fields?.map((field) => field.key)).toEqual([
      'invoice_id', 'certificate_type', 'issuing_authority', 'issuing_place', 'issued_on', 'certificate_number', 'declaration_id', 'transport_details', 'remarks', 'lines',
    ]);
    const required = tab.create?.fields?.filter((field) => field.required).map((field) => field.key);
    expect(required).toEqual(['invoice_id', 'certificate_type', 'issuing_authority']);
    const lines = tab.create?.fields?.find((field) => field.key === 'lines');
    expect(lines?.fields?.map((field) => field.key)).toEqual(['invoice_item_id', 'hs_code', 'origin_criterion', 'origin_criterion_detail', 'gross_weight_kg']);
  });

  it('offers replace and cancel only while the certificate is valid, and the print always', () => {
    const actions = tab.rowActions ?? [];
    const visibleFor = (status: string) => actions.filter((action) => action.visible?.({ status }) ?? true).map((action) => action.path.split('/').pop());

    expect(visibleFor('issued')).toEqual(['pdf', 'replace', 'cancel']);
    expect(visibleFor('cancelled')).toEqual(['pdf']);
    expect(visibleFor('replaced')).toEqual(['pdf']);
  });

  it('downloads the print in a language pair and requires a reason to cancel or replace', () => {
    const pdf = tab.rowActions?.find((action) => action.path.endsWith('/pdf'));
    expect(pdf?.download).toBe(true);
    expect(pdf?.method).toBe('GET');
    expect(pdf?.fields?.[0].options).toEqual(['it_en', 'it_de', 'it_fr']);

    for (const suffix of ['/cancel', '/replace']) {
      const action = tab.rowActions?.find((candidate) => candidate.path.endsWith(suffix));
      expect(action?.fields?.find((field) => field.key === 'reason')?.required).toBe(true);
    }
  });

  it('checks the eligibility of an invoice from the toolbar', () => {
    const check = tab.toolbar?.[0];
    expect(check?.method).toBe('GET');
    expect(check?.path).toBe('/customs/origin-certificates/eligibility');
    expect(check?.showResult).toBe(true);
    expect(check?.fields?.[0].required).toBe(true);
  });

  it('labels every column and field from the certificate dictionary', () => {
    for (const column of tab.list.columns) {
      expect(column.labelKey?.startsWith('CUSTOMS_CERT.F.')).toBe(true);
    }
    for (const field of [...(tab.list.filters ?? []), ...(tab.create?.fields ?? [])]) {
      expect(field.labelKey?.startsWith('CUSTOMS_CERT.F.')).toBe(true);
    }
  });
});
