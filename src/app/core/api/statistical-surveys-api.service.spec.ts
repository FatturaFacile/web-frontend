import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { firstValueFrom, Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StatisticalSurveysApiService } from './statistical-surveys-api.service';

describe('StatisticalSurveysApiService', () => {
  let service: StatisticalSurveysApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/statistical-surveys`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [StatisticalSurveysApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(StatisticalSurveysApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const envelope = <T>(data: T, meta?: object) => ({ success: true, message: 'ok', data, meta });

  it('unwraps the envelope of a single resource', async () => {
    const result = firstValueFrom(service.getDashboard(2026));
    const request = httpTesting.expectOne((req) => req.url === `${base}/dashboard`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('year')).toBe('2026');
    request.flush(
      envelope({
        active: 4,
        upcoming_30_days: 1,
        sanctionable_alerts: 2,
        submitted: 3,
        overdue: 0,
      }),
    );

    expect(await result).toEqual({
      active: 4,
      upcoming_30_days: 1,
      sanctionable_alerts: 2,
      submitted: 3,
      overdue: 0,
    });
  });

  it('keeps the pagination meta of a list and sends only the filters that are set', async () => {
    const result = firstValueFrom(
      service.listObligations({
        authority: 'ISTAT_IT',
        survey_code: '',
        status: 'PENDING',
        page: 2,
      }),
    );
    const request = httpTesting.expectOne((req) => req.url === `${base}/obligations`);
    expect(request.request.params.get('authority')).toBe('ISTAT_IT');
    expect(request.request.params.get('status')).toBe('PENDING');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('survey_code')).toBe(false);
    request.flush(
      envelope([{ id: 'o-1' }], { current_page: 2, per_page: 25, total: 30, last_page: 2 }),
    );

    const page = await result;
    expect(page.items).toHaveLength(1);
    expect(page.meta?.total).toBe(30);
  });

  it('calls the obligation, run and mapping endpoints', () => {
    const checks: { method: string; path: string; send: () => Observable<unknown> }[] = [
      { method: 'GET', path: 'catalog', send: () => service.getCatalog() },
      {
        method: 'POST',
        path: 'obligations',
        send: () =>
          service.createObligation({
            authority: 'UST_BFS_CH',
            survey_code: 'BESTA',
            periodicity: 'ANNUAL',
            reference_year: 2026,
            reference_period: '2026',
            mandatory_deadline: '2027-03-31',
          }),
      },
      {
        method: 'PUT',
        path: 'obligations/o1',
        send: () => service.updateObligation('o1', { notes: 'x' }),
      },
      { method: 'DELETE', path: 'obligations/o1', send: () => service.deleteObligation('o1') },
      {
        method: 'POST',
        path: 'obligations/seed-calendar',
        send: () => service.seedCalendar({ year: 2026, authorities: ['UST_BFS_CH'] }),
      },
      {
        method: 'POST',
        path: 'obligations/o1/compile',
        send: () => service.compile('o1', { export_format: 'UST_CSV' }),
      },
      { method: 'GET', path: 'obligations/o1/runs', send: () => service.listRuns('o1') },
      { method: 'GET', path: 'runs/r1', send: () => service.getRun('r1') },
      { method: 'POST', path: 'mapping-rules', send: () => service.createMapping({} as never) },
      { method: 'PUT', path: 'mapping-rules/m1', send: () => service.updateMapping('m1', {}) },
      { method: 'DELETE', path: 'mapping-rules/m1', send: () => service.deleteMapping('m1') },
    ];

    for (const { method, path, send } of checks) {
      void firstValueFrom(send());
      const request = httpTesting.expectOne(`${base}/${path}`);
      expect(request.request.method, path).toBe(method);
      request.flush(envelope(null));
    }
  });

  it('loads a drill-down page with its meta', async () => {
    const result = firstValueFrom(service.getDrilldown('r1', 'f1', 3, 10));
    const request = httpTesting.expectOne(
      (req) => req.url === `${base}/runs/r1/fields/f1/drilldown`,
    );
    expect(request.request.params.get('page')).toBe('3');
    expect(request.request.params.get('per_page')).toBe('10');
    request.flush(
      envelope(
        { rows: [], columns: [] },
        { current_page: 3, per_page: 10, total: 41, last_page: 5 },
      ),
    );

    const answer = await result;
    expect(answer.meta?.last_page).toBe(5);
    expect(answer.drilldown.rows).toEqual([]);
  });

  it('patches an override and a cleared override', async () => {
    void firstValueFrom(
      service.overrideField('r1', 'f1', {
        manual_override_value: 12.5,
        override_reason: 'audited',
      }),
    );
    const set = httpTesting.expectOne(`${base}/runs/r1/fields/f1`);
    expect(set.request.method).toBe('PATCH');
    expect(set.request.body).toEqual({ manual_override_value: 12.5, override_reason: 'audited' });
    set.flush(envelope({ id: 'r1' }));

    void firstValueFrom(
      service.overrideField('r1', 'f1', { manual_override_value: null, override_reason: null }),
    );
    const clear = httpTesting.expectOne(`${base}/runs/r1/fields/f1`);
    expect(clear.request.body.manual_override_value).toBeNull();
    clear.flush(envelope({ id: 'r1' }));
  });

  it('downloads the export with the name of Content-Disposition', async () => {
    const result = firstValueFrom(service.exportRun('r1'));
    const request = httpTesting.expectOne(`${base}/runs/r1/export`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['<xml/>']), {
      headers: { 'Content-Disposition': 'attachment; filename="besta.xml"' },
    });

    const file = await result;
    expect(file.filename).toBe('besta.xml');
    expect(file.blob.size).toBeGreaterThan(0);
  });

  it('turns the blob body of a refused export back into problem details', async () => {
    const result = firstValueFrom(service.exportRun('r1'));
    const request = httpTesting.expectOne(`${base}/runs/r1/export`);
    request.flush(
      new Blob([JSON.stringify({ title: 'Blocked', status: 422, detail: 'Plausibility failed' })]),
      {
        status: 422,
        statusText: 'Unprocessable Entity',
      },
    );

    const error: unknown = await result.catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect((error as HttpErrorResponse).status).toBe(422);
    expect((error as HttpErrorResponse).error).toMatchObject({ detail: 'Plausibility failed' });
  });

  it('posts the receipt as multipart form data', async () => {
    const file = new File(['pdf'], 'receipt.pdf', { type: 'application/pdf' });
    void firstValueFrom(
      service.submitReceipt('r1', {
        protocol_receipt_number: 'P-123',
        submitted_at: '2027-03-01T10:00:00.000Z',
        acknowledged: false,
        receipt_file: file,
      }),
    );
    const request = httpTesting.expectOne(`${base}/runs/r1/submit-receipt`);
    expect(request.request.method).toBe('POST');
    const body = request.request.body as FormData;
    expect(body.get('protocol_receipt_number')).toBe('P-123');
    expect(body.get('submitted_at')).toBe('2027-03-01T10:00:00.000Z');
    expect(body.get('acknowledged')).toBe('0');
    expect((body.get('receipt_file') as File).name).toBe('receipt.pdf');
    request.flush(envelope({ id: 'r1' }));
  });

  it('acknowledges by default and omits an empty file and date', async () => {
    void firstValueFrom(service.submitReceipt('r1', { protocol_receipt_number: 'P-1' }));
    const request = httpTesting.expectOne(`${base}/runs/r1/submit-receipt`);
    const body = request.request.body as FormData;
    expect(body.get('acknowledged')).toBe('1');
    expect(body.has('receipt_file')).toBe(false);
    expect(body.has('submitted_at')).toBe(false);
    request.flush(envelope({ id: 'r1' }));
  });

  it('lists the mapping rules with their filters', async () => {
    const result = firstValueFrom(
      service.listMappings({ authority: 'UST_BFS_CH', survey_code: 'WS' }),
    );
    const request = httpTesting.expectOne((req) => req.url === `${base}/mapping-rules`);
    expect(request.request.params.get('survey_code')).toBe('WS');
    request.flush(envelope([], { current_page: 1, per_page: 25, total: 0, last_page: 1 }));

    expect((await result).items).toEqual([]);
  });
});
