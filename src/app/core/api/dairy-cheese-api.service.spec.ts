import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { DairyCheeseApiService } from './dairy-cheese-api.service';

describe('DairyCheeseApiService', () => {
  let service: DairyCheeseApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/dairy-cheese`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DairyCheeseApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DairyCheeseApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('reads the lookups and the dashboard of a day', () => {
    service.getLookups().subscribe();
    httpTesting.expectOne(`${base}/lookups`).flush({ data: {} });

    service.getDashboard('2026-11-28').subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/dashboard`);
    expect(request.request.params.get('date')).toBe('2026-11-28');
    request.flush({ data: {} });
  });

  it('manages breeders and tanks', () => {
    service.listBreeders().subscribe();
    httpTesting.expectOne(`${base}/breeders`).flush({ data: [] });

    service.createBreeder({ code: 'B1', name: 'Farm' } as never).subscribe();
    const create = httpTesting.expectOne(`${base}/breeders`);
    expect(create.request.method).toBe('POST');
    create.flush({ data: {} });

    service.updateBreeder('b-1', { name: 'Farm 2' } as never).subscribe();
    expect(httpTesting.expectOne(`${base}/breeders/b-1`).request.method).toBe('PUT');

    service.deleteBreeder('b-1').subscribe();
    expect(httpTesting.expectOne(`${base}/breeders/b-1`).request.method).toBe('DELETE');

    service.cleanTank('t-1').subscribe();
    const clean = httpTesting.expectOne(`${base}/tanks/t-1/clean`);
    expect(clean.request.method).toBe('POST');
    clean.flush({ data: {} });
  });

  it('filters the deliveries, dropping the empty filters, and registers them in bulk', () => {
    service
      .listDeliveries({ date_from: '2026-11-01', breeder_id: 'b-1', tank_id: null, page: 2 })
      .subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/deliveries`);
    expect(list.request.params.get('date_from')).toBe('2026-11-01');
    expect(list.request.params.get('page')).toBe('2');
    expect(list.request.params.has('tank_id')).toBe(false);
    list.flush({ data: [], meta: {} });

    service
      .createDeliveriesBulk([
        {
          breeder_id: 'b-1',
          tank_id: 't-1',
          collection_date: '2026-11-20',
          session: 'morning',
          liters: 100,
        },
      ])
      .subscribe();
    const bulk = httpTesting.expectOne(`${base}/deliveries/bulk`);
    expect(bulk.request.body.rows).toHaveLength(1);
    bulk.flush({ data: {} });
  });

  it('uploads a laboratory file as a form with its format and the commit flag', () => {
    const file = new File(['a;b'], 'lab.csv');

    service.importQualityTests(file, 'tsm', false).subscribe();
    const request = httpTesting.expectOne(`${base}/quality-tests/import`);
    const form = request.request.body as FormData;
    expect(form.get('format')).toBe('tsm');
    expect(form.get('commit')).toBe('0');
    expect((form.get('file') as File).name).toBe('lab.csv');
    request.flush({ data: {} });

    service.importQualityTests(file, 'tsm', true).subscribe();
    const commit = httpTesting.expectOne(`${base}/quality-tests/import`);
    expect((commit.request.body as FormData).get('commit')).toBe('1');
    commit.flush({ data: {} });
  });

  it('generates, approves and bills a settlement', () => {
    service.generateSettlements({ period: '2026-10', grid_id: 'g-1' }).subscribe();
    const generate = httpTesting.expectOne(`${base}/settlements/generate`);
    expect(generate.request.body).toEqual({ period: '2026-10', grid_id: 'g-1' });
    generate.flush({ data: { settlements: [] } });

    service.approveSettlement('s-1').subscribe();
    httpTesting.expectOne(`${base}/settlements/s-1/approve`).flush({ data: {} });

    service.createSettlementDocument('s-1', 'self_billing').subscribe();
    const document = httpTesting.expectOne(`${base}/settlements/s-1/document`);
    expect(document.request.body).toEqual({ document_type: 'self_billing' });
    document.flush({ data: {} });
  });

  it('creates, processes and completes a vat batch', () => {
    service
      .createVatBatch({
        cheese_type: 'gruyere_aop',
        production_date: '2026-11-20',
        vat_number: 'V1',
        tank_usages: [{ tank_id: 't-1', liters: 500 }],
      })
      .subscribe();
    httpTesting.expectOne(`${base}/vat-batches`).flush({ data: {} });

    service
      .processVatBatch('vb-1', {
        starter_culture: 'x',
        starter_amount: 1,
        rennet_type: 'y',
        rennet_ml: 2,
        ph_log: [],
        curd_yield_kg: 3,
      })
      .subscribe();
    expect(httpTesting.expectOne(`${base}/vat-batches/vb-1/process`).request.method).toBe('PUT');

    service
      .completeVatBatch('vb-1', {
        fresh_yield_24h_kg: 100,
        plaque_prefix: 'GR',
        plaque_from: 1,
        plaque_to: 10,
        wheels_count: 10,
        initial_weight_kg: 35,
      })
      .subscribe();
    const complete = httpTesting.expectOne(`${base}/vat-batches/vb-1/complete`);
    expect(complete.request.method).toBe('POST');
    expect(complete.request.body.wheels_count).toBe(10);
  });

  it('filters the wheels and acts on them', () => {
    service.listWheels({ status: 'aging', age_min: 12, search: '' }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/wheels`);
    expect(list.request.params.get('status')).toBe('aging');
    expect(list.request.params.get('age_min')).toBe('12');
    expect(list.request.params.has('search')).toBe(false);
    list.flush({ data: [], meta: {} });

    service.moveWheel('w-1', 'r-2', '4').subscribe();
    expect(httpTesting.expectOne(`${base}/wheels/w-1/move`).request.body).toEqual({
      rack_id: 'r-2',
      position: '4',
    });

    service.weighWheel('w-1', 33.4).subscribe();
    expect(httpTesting.expectOne(`${base}/wheels/w-1/weigh`).request.body).toEqual({
      weight_kg: 33.4,
    });

    service.gradeWheel('w-1', { grade: 'first_category', branded: true }).subscribe();
    expect(httpTesting.expectOne(`${base}/wheels/w-1/grade`).request.body.branded).toBe(true);

    service
      .sellWheels({ wheel_ids: ['w-1'], customer_name: 'Rossi', weights: { 'w-1': 33.4 } })
      .subscribe();
    expect(httpTesting.expectOne(`${base}/wheels/sell`).request.method).toBe('POST');
  });

  it('schedules and executes care, alone or for a whole shelf, rack or batch', () => {
    service.listCareLogs({ overdue: true, status: null }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/care-logs`);
    expect(list.request.params.get('overdue')).toBe('1');
    expect(list.request.params.has('status')).toBe(false);
    list.flush({ data: [] });

    service
      .scheduleCare({
        care_type: 'turning',
        scope: 'rack',
        target_id: 'r-1',
        scheduled_for: '2026-11-30',
      })
      .subscribe();
    httpTesting.expectOne(`${base}/care-logs`);

    service.executeCare('c-1').subscribe();
    expect(httpTesting.expectOne(`${base}/care-logs/c-1/execute`).request.body).toEqual({
      notes: null,
    });

    service
      .executeCareBatch({ care_type: 'brushing', scope: 'batch', target_id: 'vb-1' })
      .subscribe();
    expect(httpTesting.expectOne(`${base}/care-logs/execute-batch`).request.body.scope).toBe(
      'batch',
    );
  });

  it('previews and generates a filing and downloads its file as a blob', () => {
    service.previewFiling({ authority: 'sian', period: '2026-10' }).subscribe();
    expect(httpTesting.expectOne(`${base}/regulatory/preview`).request.body.authority).toBe('sian');

    service.generateFiling({ authority: 'dbmilch', period: '2026-10', format: 'csv' }).subscribe();
    expect(httpTesting.expectOne(`${base}/regulatory/generate`).request.body.format).toBe('csv');

    service.downloadSubmission('sub-1').subscribe();
    const download = httpTesting.expectOne(`${base}/regulatory/submissions/sub-1/download`);
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['x']));

    service.markSubmitted('sub-1').subscribe();
    httpTesting.expectOne(`${base}/regulatory/submissions/sub-1/mark-submitted`);
  });

  it('traces forward and backward and builds the recall report', () => {
    service.trace({ direction: 'backward', type: 'wheel', serial: 'GR000042' }).subscribe();
    const trace = httpTesting.expectOne((req) => req.url === `${base}/traceability`);
    expect(trace.request.params.get('direction')).toBe('backward');
    expect(trace.request.params.get('serial')).toBe('GR000042');
    expect(trace.request.params.has('id')).toBe(false);
    trace.flush({ data: {} });

    service
      .recallReport({ type: 'delivery', id: 'd-1', reason: 'antibiotics', apply: true })
      .subscribe();
    const report = httpTesting.expectOne(`${base}/traceability/recall-report`);
    expect(report.request.body).toEqual({
      type: 'delivery',
      id: 'd-1',
      reason: 'antibiotics',
      apply: true,
    });
  });
});
