import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { TpRunPayload, TransferPricingApiService } from '@core';

const ok = { success: true, message: '', data: {} };
const page = { ...ok, data: [], meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 } };

describe('TransferPricingApiService', () => {
  let service: TransferPricingApiService;
  let httpMock: HttpTestingController;
  const base = `${environment.apiBaseUrl}/transfer-pricing`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TransferPricingApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TransferPricingApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists agreements with the filters', () => {
    service
      .listAgreements({ status: 'ACTIVE', service_category: 'IT', q: '', page: 3 })
      .subscribe();
    const request = httpMock.expectOne((candidate) => candidate.url === `${base}/agreements`);
    expect(request.request.params.get('status')).toBe('ACTIVE');
    expect(request.request.params.get('service_category')).toBe('IT');
    expect(request.request.params.has('q')).toBe(false);
    request.flush(page);
  });

  it('runs the agreement life cycle', () => {
    service.activateAgreement('a1').subscribe();
    const activate = httpMock.expectOne(`${base}/agreements/a1/activate`);
    expect(activate.request.method).toBe('POST');
    activate.flush(ok);

    service.suspendAgreement('a1').subscribe();
    httpMock.expectOne(`${base}/agreements/a1/suspend`).flush(ok);

    service
      .saveBenefitTest('a1', {
        verified: true,
        checklist: [{ key: 'driver_certified', checked: true }],
      })
      .subscribe();
    const benefit = httpMock.expectOne(`${base}/agreements/a1/benefit-test`);
    expect(benefit.request.body.verified).toBe(true);
    benefit.flush(ok);
  });

  it('uploads and downloads the contract attachment', () => {
    const file = new File(['pdf'], 'contract.pdf', { type: 'application/pdf' });
    service.uploadAttachment('a1', file).subscribe();
    const upload = httpMock.expectOne(`${base}/agreements/a1/attachment`);
    expect(upload.request.method).toBe('POST');
    expect(upload.request.body instanceof FormData).toBe(true);
    expect((upload.request.body as FormData).get('file')).toBeInstanceOf(File);
    upload.flush(ok);

    service.downloadAttachment('a1').subscribe();
    const download = httpMock.expectOne(`${base}/agreements/a1/attachment`);
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['pdf']));
  });

  it('previews and creates a run with the overrides', () => {
    const payload: TpRunPayload = {
      period_start: '2028-01-01',
      period_end: '2028-01-31',
      period_kind: 'MONTHLY',
      agreement_ids: ['a1', 'a2'],
      exchange_rate: 1.05,
      overrides: [
        {
          source_reference_id: 's1',
          classification: 'PASS_THROUGH_NO_MARKUP',
          note: 'Third party licence',
        },
      ],
    };

    service.previewRun(payload).subscribe();
    const preview = httpMock.expectOne(`${base}/runs/preview`);
    expect(preview.request.method).toBe('POST');
    expect(preview.request.body).toEqual(payload);
    preview.flush(ok);

    service.createRun(payload).subscribe();
    httpMock.expectOne(`${base}/runs`).flush(ok);
  });

  it('drives a run: reclassify, recalculate, approve, reverse', () => {
    service
      .reclassifyLine('r1', {
        source_reference_id: 's1',
        classification: 'SHAREHOLDER_COST_EXCLUDED',
        note: 'Board meeting',
      })
      .subscribe();
    const reclassify = httpMock.expectOne(`${base}/runs/r1/lines/reclassify`);
    expect(reclassify.request.method).toBe('PUT');
    reclassify.flush(ok);

    service.recalculateRun('r1').subscribe();
    httpMock.expectOne(`${base}/runs/r1/recalculate`).flush(ok);

    service.approveRun('r1').subscribe();
    httpMock.expectOne(`${base}/runs/r1/approve`).flush(ok);

    service.reverseRun('r1', 'Wrong period').subscribe();
    const reverse = httpMock.expectOne(`${base}/runs/r1/reverse`);
    expect(reverse.request.body).toEqual({ reason: 'Wrong period' });
    reverse.flush(ok);
  });

  it('reads the corridor monitor and the year-end adjustment', () => {
    service.getMonitor({ fiscal_year: 2028, as_of: '2028-06-30', buffer_pct: null }).subscribe();
    const monitor = httpMock.expectOne((candidate) => candidate.url === `${base}/corridor-monitor`);
    expect(monitor.request.params.get('fiscal_year')).toBe('2028');
    expect(monitor.request.params.has('buffer_pct')).toBe(false);
    monitor.flush(ok);

    service.previewYearEnd('a1', { fiscal_year: 2028, indicator: 'NET_COST_PLUS' }).subscribe();
    httpMock.expectOne(`${base}/agreements/a1/year-end-adjustment/preview`).flush(ok);

    service
      .createYearEnd('a1', { fiscal_year: 2028, indicator: 'ROS', notes: 'True-up' })
      .subscribe();
    const create = httpMock.expectOne(`${base}/agreements/a1/year-end-adjustment`);
    expect(create.request.body.indicator).toBe('ROS');
    create.flush(ok);
  });

  it('works the dossiers and exports them', () => {
    service.generateFiscalYearDossier(2028).subscribe();
    httpMock.expectOne(`${base}/dossiers/fiscal-year/2028/generate`).flush(ok);

    service.verifyDossier('d1', 'Checked').subscribe();
    const verify = httpMock.expectOne(`${base}/dossiers/d1/verify`);
    expect(verify.request.body).toEqual({ note: 'Checked' });
    verify.flush(ok);

    service.exportDossier('d1', 'xlsx', 'it').subscribe();
    const download = httpMock.expectOne(
      (candidate) => candidate.url === `${base}/dossiers/d1/export`,
    );
    expect(download.request.params.get('format')).toBe('xlsx');
    expect(download.request.params.get('section')).toBe('it');
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['x']));
  });

  it('manages the benchmarks', () => {
    service
      .listBenchmarks({ fiscal_year: 2028, profit_level_indicator: 'BERRY_RATIO' })
      .subscribe();
    const list = httpMock.expectOne((candidate) => candidate.url === `${base}/benchmarks`);
    expect(list.request.params.get('profit_level_indicator')).toBe('BERRY_RATIO');
    list.flush(page);

    service.deleteBenchmark('b1').subscribe();
    const remove = httpMock.expectOne(`${base}/benchmarks/b1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(ok);
  });
});
