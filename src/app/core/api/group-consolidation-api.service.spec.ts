import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { GroupConsolidationApiService } from '@core';

const ok = { success: true, message: '', data: {} };

describe('GroupConsolidationApiService', () => {
  let service: GroupConsolidationApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/group-consolidation`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [GroupConsolidationApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(GroupConsolidationApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists the perimeters with the page and reads one', () => {
    service.listPerimeters({ page: 2, per_page: 20 }).subscribe();
    const list = httpMock.expectOne((request) => request.url === `${base}/perimeters`);
    expect(list.request.params.get('page')).toBe('2');
    list.flush({
      ...ok,
      data: [],
      meta: { current_page: 2, per_page: 20, total: 0, last_page: 1 },
    });

    service.getPerimeter('p1').subscribe();
    httpMock.expectOne(`${base}/perimeters/p1`).flush(ok);
  });

  it('replaces the exchange rates and the account mappings as a whole', () => {
    service
      .saveFxRates('p1', [
        { node_id: null, currency: 'EUR', rate_type: 'closing', rate: '0.93', rate_date: null },
      ])
      .subscribe();
    const rates = httpMock.expectOne(`${base}/perimeters/p1/fx-rates`);
    expect(rates.request.method).toBe('PUT');
    expect(rates.request.body.rates[0].rate_type).toBe('closing');
    rates.flush(ok);

    service.saveMappings('p1', []).subscribe();
    const mappings = httpMock.expectOne(`${base}/perimeters/p1/account-mappings`);
    expect(mappings.request.method).toBe('PUT');
    expect(mappings.request.body).toEqual({ mappings: [] });
    mappings.flush(ok);
  });

  it('uploads a reporting package as multipart and extracts an internal one', () => {
    const file = new File(['a;b'], 'package.csv', { type: 'text/csv' });
    service.importPackage('n1', file).subscribe();
    const upload = httpMock.expectOne(`${base}/nodes/n1/package/import`);
    expect(upload.request.method).toBe('POST');
    expect((upload.request.body as FormData).get('file')).toBeInstanceOf(File);
    upload.flush(ok);

    service.extractPackage('n1').subscribe();
    expect(httpMock.expectOne(`${base}/nodes/n1/package/extract`).request.method).toBe('POST');
  });

  it('runs, finalizes and reopens a consolidation', () => {
    service.execute('p1', true).subscribe();
    const run = httpMock.expectOne(`${base}/perimeters/p1/execute`);
    expect(run.request.body).toEqual({ finalize: true });
    run.flush(ok);

    service.finalize('p1').subscribe();
    httpMock.expectOne(`${base}/perimeters/p1/finalize`).flush(ok);
    service.reopen('p1').subscribe();
    httpMock.expectOne(`${base}/perimeters/p1/reopen`).flush(ok);
  });

  it('filters the journals by phase and asks the audit trail of a matrix cell', () => {
    service.journals('p1', 'phase_3_minority_interest').subscribe();
    const journals = httpMock.expectOne(
      (request) => request.url === `${base}/perimeters/p1/journals`,
    );
    expect(journals.request.params.get('phase')).toBe('phase_3_minority_interest');
    journals.flush(ok);

    service.journals('p1').subscribe();
    const all = httpMock.expectOne((request) => request.url === `${base}/perimeters/p1/journals`);
    expect(all.request.params.has('phase')).toBe(false);
    all.flush(ok);

    service.matrixCell('p1', '1100', 'phase_1').subscribe();
    const cell = httpMock.expectOne(
      (request) => request.url === `${base}/perimeters/p1/matrix/cell`,
    );
    expect(cell.request.params.get('account_code')).toBe('1100');
    expect(cell.request.params.get('column')).toBe('phase_1');
    cell.flush(ok);
  });

  it('downloads the exports as blobs', () => {
    service.exportFile('p1', 'xbrl').subscribe();
    const request = httpMock.expectOne(`${base}/perimeters/p1/export/xbrl`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['<xbrl/>']));
  });

  it('imports the lots of the intragroup sales', () => {
    service.importLots('p1').subscribe();
    const req = httpMock.expectOne(`${base}/perimeters/p1/inventory-eliminations/import-sources`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush(ok);
  });

  it('calculates the unrealized profit and records an impairment', () => {
    service.calculateLots('p1').subscribe();
    expect(
      httpMock.expectOne(`${base}/perimeters/p1/inventory-eliminations/calculate`).request.method,
    ).toBe('POST');

    service.recordImpairment('p1', 'n1', { amount: '10.00', reason: 'test' }).subscribe();
    const impairment = httpMock.expectOne(`${base}/perimeters/p1/goodwill/n1/impairments`);
    expect(impairment.request.body).toEqual({ amount: '10.00', reason: 'test' });
    impairment.flush(ok);
  });
});
