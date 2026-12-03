import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { TaxEngineApiService } from '@core';

const ok = { success: true, message: '', data: {} };

describe('TaxEngineApiService', () => {
  let service: TaxEngineApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/tax-engine`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TaxEngineApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TaxEngineApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('loads the dictionary', () => {
    service.getDictionary().subscribe();
    const request = httpMock.expectOne(`${base}/dictionary`);
    expect(request.request.method).toBe('GET');
    request.flush(ok);
  });

  it('filters the rates by country, category and date', () => {
    service.listVatRates({ country: 'CH', on_date: '2024-01-01' }).subscribe();
    const request = httpMock.expectOne((candidate) => candidate.url === `${base}/vat-rates`);
    expect(request.request.params.get('country')).toBe('CH');
    expect(request.request.params.get('on_date')).toBe('2024-01-01');
    request.flush(ok);
  });

  it('creates an interval with POST and changes it with PUT', () => {
    const payload = { valid_from_date: '2028-01-01', percentage_rate: '8.500', close_previous: true };

    service.saveInterval('c1', payload as never).subscribe();
    const create = httpMock.expectOne(`${base}/vat-rates/c1/intervals`);
    expect(create.request.method).toBe('POST');
    create.flush(ok);

    service.saveInterval('c1', payload as never, 'i1').subscribe();
    const update = httpMock.expectOne(`${base}/vat-rates/c1/intervals/i1`);
    expect(update.request.method).toBe('PUT');
    update.flush(ok);

    service.deleteInterval('i1').subscribe();
    const remove = httpMock.expectOne(`${base}/vat-rates/intervals/i1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(ok);
  });

  it('simulates a determination and a pro rata split', () => {
    service.determine({ ship_to_country: 'DE' } as never).subscribe();
    const determine = httpMock.expectOne(`${base}/determine`);
    expect(determine.request.method).toBe('POST');
    expect(determine.request.body).toEqual({ ship_to_country: 'DE' });
    determine.flush(ok);

    service.previewProRata({ vat_code: 'CH-STD' } as never).subscribe();
    const split = httpMock.expectOne(`${base}/pro-rata`);
    expect(split.request.method).toBe('POST');
    split.flush(ok);
  });

  it('reads the summary of a year and quarter, and saves the settings', () => {
    service.getSummary(2026, 1).subscribe();
    const summary = httpMock.expectOne((candidate) => candidate.url === `${base}/cross-border/summary`);
    expect(summary.request.params.get('year')).toBe('2026');
    expect(summary.request.params.get('quarter')).toBe('1');
    summary.flush(ok);

    service.saveSettings({ oss_voluntary_opt_in: true } as never).subscribe();
    const settings = httpMock.expectOne(`${base}/settings`);
    expect(settings.request.method).toBe('PUT');
    expect(settings.request.body).toEqual({ oss_voluntary_opt_in: true });
    settings.flush(ok);
  });

  it('compiles, exports, downloads and files a return', () => {
    service.compileReturn('OSS_UNION', '2026-Q1').subscribe();
    const compile = httpMock.expectOne(`${base}/oss-returns/compile`);
    expect(compile.request.body).toEqual({ regime_type: 'OSS_UNION', quarter_period: '2026-Q1' });
    compile.flush(ok);

    service.exportReturnXml('r1').subscribe();
    httpMock.expectOne(`${base}/oss-returns/r1/export-xml`).flush(ok);

    service.downloadReturnXml('r1').subscribe((blob) => expect(blob.size).toBeGreaterThan(0));
    const download = httpMock.expectOne(`${base}/oss-returns/r1/xml`);
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['<xml/>']));

    service.submitReturn('r1').subscribe();
    const submit = httpMock.expectOne(`${base}/oss-returns/r1/submit`);
    expect(submit.request.method).toBe('POST');
    submit.flush(ok);
  });
});
