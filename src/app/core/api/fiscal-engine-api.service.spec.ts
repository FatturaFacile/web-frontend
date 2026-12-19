import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FiscalEngineApiService } from './fiscal-engine-api.service';

describe('FiscalEngineApiService', () => {
  let service: FiscalEngineApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/fiscal-engine`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FiscalEngineApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FiscalEngineApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('lists supported countries and XML schemas', () => {
    service.listCountries().subscribe();
    const countries = httpTesting.expectOne(`${base}/countries`);
    expect(countries.request.method).toBe('GET');
    countries.flush({ success: true, message: 'ok', data: ['CH', 'IT'] });

    service.listXmlSchemas().subscribe();
    const schemas = httpTesting.expectOne(`${base}/xml-schemas`);
    expect(schemas.request.method).toBe('GET');
    schemas.flush({ success: true, message: 'ok', data: [] });
  });

  it('posts XML preflight validation requests', () => {
    const payload = { xml: '<FatturaElettronica/>', schema: 'fatturapa' };
    service.preflightXml(payload).subscribe();

    const req = httpTesting.expectOne(`${base}/xml-preflight`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({
      success: true,
      message: 'ok',
      data: { schema: 'fatturapa', version: '1.2', checked: true, valid: true, errors: [] },
    });
  });

  it('loads VAT rates, stamp duty, and withholding calculations with query parameters', () => {
    service.getVatRates('CH', { on: '2026-01-01' }).subscribe();
    const vat = httpTesting.expectOne((req) => req.url === `${base}/CH/vat-rates`);
    expect(vat.request.method).toBe('GET');
    expect(vat.request.params.get('on')).toBe('2026-01-01');
    vat.flush({ success: true, message: 'ok', data: { country: 'CH', on: '2026-01-01', rates: {} } });

    service.getStampDuty('IT', { on: '2026-01-01', amount: '120.00' }).subscribe();
    const duty = httpTesting.expectOne((req) => req.url === `${base}/IT/stamp-duty`);
    expect(duty.request.method).toBe('GET');
    expect(duty.request.params.get('amount')).toBe('120.00');
    duty.flush({
      success: true,
      message: 'ok',
      data: { due: true, amount: '2.00', threshold: '77.47', country: 'IT', on: '2026-01-01' },
    });

    service.getWithholding('IT', { on: '2026-01-01', amount: '1000.00', code: '1040' }).subscribe();
    const wh = httpTesting.expectOne((req) => req.url === `${base}/IT/withholding`);
    expect(wh.request.method).toBe('GET');
    expect(wh.request.params.get('code')).toBe('1040');
    wh.flush({
      success: true,
      message: 'ok',
      data: {
        code: '1040',
        rate: '20.00',
        gross: '1000.00',
        withheld: '200.00',
        net: '800.00',
        country: 'IT',
        on: '2026-01-01',
      },
    });
  });

  it('performs CRUD operations on fiscal rules', () => {
    service.listRules({ country: 'CH', rule_type: 'vat', page: 2, per_page: 25 }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/rules`);
    expect(list.request.method).toBe('GET');
    expect(list.request.params.get('country')).toBe('CH');
    expect(list.request.params.get('rule_type')).toBe('vat');
    expect(list.request.params.get('page')).toBe('2');
    expect(list.request.params.get('per_page')).toBe('25');
    list.flush({
      success: true,
      message: 'ok',
      data: [],
      meta: { current_page: 2, from: null, last_page: 2, per_page: 25, to: null, total: 0 },
    });

    service.getRule('rule-1').subscribe();
    const show = httpTesting.expectOne(`${base}/rules/rule-1`);
    expect(show.request.method).toBe('GET');
    show.flush({ success: true, message: 'ok', data: {} });

    const createPayload = {
      country: 'CH',
      rule_type: 'vat',
      code: 'STD',
      value_decimal: '8.100000',
      valid_from: '2026-01-01',
      is_active: true,
    };
    service.createRule(createPayload).subscribe();
    const create = httpTesting.expectOne(`${base}/rules`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(createPayload);
    create.flush({ success: true, message: 'ok', data: {} });

    const updatePayload = { value_decimal: '8.200000', is_active: false };
    service.updateRule('rule-1', updatePayload).subscribe();
    const update = httpTesting.expectOne(`${base}/rules/rule-1`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(updatePayload);
    update.flush({ success: true, message: 'ok', data: {} });

    service.deleteRule('rule-1').subscribe();
    const remove = httpTesting.expectOne(`${base}/rules/rule-1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ success: true, message: 'ok', data: null });
  });
});
