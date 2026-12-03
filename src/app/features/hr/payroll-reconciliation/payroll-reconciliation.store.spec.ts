import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PayrollReconciliationApiService } from './payroll-reconciliation-api.service';
import {
  cleanReconciliation,
  envelopeFixture,
  lockResultFixture,
  reconciliationFixture,
} from './payroll-reconciliation.fixtures';
import { PayrollReconciliationStore } from './payroll-reconciliation.store';

const BASE = `${environment.apiBaseUrl}/hr/payroll-reconciliation`;
const defaultFilters = { severity: null, code: null, employeeId: null, page: 1, perPage: 25 };

describe('PayrollReconciliationApiService', () => {
  let http: HttpTestingController;
  let api: PayrollReconciliationApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(PayrollReconciliationApiService);
  });

  afterEach(() => http.verify());

  it('reads a month with the anomaly filters and pagination, leaving out the empty ones', () => {
    api
      .reconciliation(2026, 10, { severity: 'blocking', code: null, employeeId: 'e1', page: 2, perPage: 50 })
      .subscribe();

    const req = http.expectOne((r) => r.url === `${BASE}/2026/10`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('severity')).toBe('blocking');
    expect(req.request.params.get('employee_id')).toBe('e1');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('per_page')).toBe('50');
    expect(req.request.params.has('code')).toBe(false);
    req.flush(envelopeFixture());
  });

  it('posts the lock payload to the month', () => {
    api
      .lock(2026, 10, { acknowledge_blocking_anomalies: true, override_reason: 'Approved by HR', transfer_to_payroll: false })
      .subscribe();

    const req = http.expectOne(`${BASE}/2026/10/lock`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      acknowledge_blocking_anomalies: true,
      override_reason: 'Approved by HR',
      transfer_to_payroll: false,
    });
    req.flush({ success: true, message: '', data: lockResultFixture() });
  });

  it('downloads the export as a blob with the format and jurisdiction, taking name and certification from the headers', () => {
    let file: { filename: string; certified: boolean; size: number } | null = null;
    api.export(2026, 10, { format: 'swissdec_elm', jurisdiction: 'CH' }).subscribe((f) => {
      file = { filename: f.filename, certified: f.certified, size: f.blob.size };
    });

    const req = http.expectOne((r) => r.url === `${BASE}/2026/10/export`);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.get('format')).toBe('swissdec_elm');
    expect(req.request.params.get('jurisdiction')).toBe('CH');
    req.flush(new Blob(['<xml/>']), {
      headers: {
        'Content-Disposition': 'attachment; filename="swissdec_elm_attendance_2026-10.xml"',
        'X-Swissdec-Certified': 'false',
      },
    });

    expect(file).toEqual({ filename: 'swissdec_elm_attendance_2026-10.xml', certified: false, size: 6 });
  });

  it('falls back to the default file name without Content-Disposition', () => {
    let name = '';
    api.export(2026, 3, { format: 'lul_csv', jurisdiction: null }).subscribe((f) => (name = f.filename));

    const req = http.expectOne((r) => r.url === `${BASE}/2026/3/export`);
    expect(req.request.params.has('jurisdiction')).toBe(false);
    req.flush(new Blob(['a;b']));

    expect(name).toBe('lul_attendance_2026-03.csv');
  });
});

describe('PayrollReconciliationStore', () => {
  let http: HttpTestingController;
  let store: PayrollReconciliationStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(PayrollReconciliationStore);
    store.setPeriod(2026, 10);
  });

  afterEach(() => http.verify());

  function load(body = envelopeFixture()): void {
    store.load().subscribe();
    http.expectOne((r) => r.url === `${BASE}/2026/10`).flush(body);
  }

  it('starts on the period step with the previous month and nothing loaded', () => {
    expect(store.step()).toBe('period');
    expect(store.stepIndex()).toBe(0);
    expect(store.data()).toBeNull();
    expect(store.locked()).toBe(false);
    expect(store.lockable()).toBe(false);
    expect(store.exportable()).toBe(false);
  });

  it('loads the reconciliation and the anomaly page into the signals', () => {
    store.load().subscribe();
    expect(store.loading()).toBe(true);
    http
      .expectOne((r) => r.url === `${BASE}/2026/10`)
      .flush({ ...envelopeFixture(reconciliationFixture(), 60), meta: { anomalies: { current_page: 1, per_page: 25, total: 60, last_page: 3 } } });

    expect(store.loading()).toBe(false);
    expect(store.summary()?.blocking_anomalies).toBe(1);
    expect(store.hasBlocking()).toBe(true);
    expect(store.employees()).toHaveLength(1);
    expect(store.anomalies()).toHaveLength(1);
    expect(store.totals()?.worked_hours).toBe('10.00');
    expect(store.anomalyMeta().total).toBe(60);
    expect(store.lockable()).toBe(true);
  });

  it('flags a failed load', () => {
    store.load().subscribe({ error: () => undefined });
    http.expectOne((r) => r.url === `${BASE}/2026/10`).flush({}, { status: 500, statusText: 'Server Error' });

    expect(store.failed()).toBe(true);
    expect(store.loading()).toBe(false);
  });

  it('goes back to the first page when a filter changes and keeps the page size', () => {
    store.setPerPage(50);
    store.setPage(3);
    store.setFilters({ severity: 'blocking', employeeId: 'e1' });

    expect(store.filters()).toEqual({ severity: 'blocking', code: null, employeeId: 'e1', page: 1, perPage: 50 });

    store.setPage(2);
    expect(store.filters().page).toBe(2);
    store.setPerPage(10);
    expect(store.filters()).toMatchObject({ page: 1, perPage: 10 });
  });

  it('resets the data, the filters and the lock when the month changes, but not when it stays', () => {
    load();
    store.setFilters({ code: 'break_missing' });

    store.setPeriod(2026, 10);
    expect(store.data()).not.toBeNull();

    store.setPeriod(2026, 9);
    expect(store.data()).toBeNull();
    expect(store.filters()).toEqual(defaultFilters);
    expect(store.lockResult()).toBeNull();
  });

  it('moves between the steps without leaving the first and the last', () => {
    store.back();
    expect(store.step()).toBe('period');
    store.next();
    store.next();
    store.next();
    expect(store.step()).toBe('export');
    store.next();
    expect(store.step()).toBe('export');
    store.goTo('lock');
    expect(store.stepIndex()).toBe(2);
    store.back();
    expect(store.step()).toBe('anomalies');
  });

  it('locks the month, stores the result and reads the month as locked', () => {
    load();
    store.lock({ acknowledge_blocking_anomalies: true, override_reason: 'Approved by HR' }).subscribe();
    expect(store.locking()).toBe(true);
    http.expectOne(`${BASE}/2026/10/lock`).flush({ success: true, message: '', data: lockResultFixture() });

    expect(store.locking()).toBe(false);
    expect(store.lockResult()?.overridden).toBe(true);
    expect(store.locked()).toBe(true);
    expect(store.exportable()).toBe(true);
    expect(store.lockable()).toBe(false);
    expect(store.data()?.closing_status).toBe('closed');
    expect(store.summary()).toMatchObject({ locked: true, can_lock: false });
  });

  it('keeps the month open when the lock is refused', () => {
    load();
    store.lock({}).subscribe({ error: () => undefined });
    http.expectOne(`${BASE}/2026/10/lock`).flush({ detail: 'Needs a reason' }, { status: 422, statusText: 'Unprocessable' });

    expect(store.locking()).toBe(false);
    expect(store.locked()).toBe(false);
    expect(store.lockResult()).toBeNull();
  });

  it('reads an already locked month as locked and exportable', () => {
    const locked = cleanReconciliation();
    locked.closing_status = 'closed';
    locked.summary = { ...locked.summary, locked: true, can_lock: false };
    load(envelopeFixture(locked));

    expect(store.locked()).toBe(true);
    expect(store.exportable()).toBe(true);
  });

  it('resets the jurisdiction to the default of the format', () => {
    expect(store.format()).toBe('lul_csv');
    expect(store.jurisdiction()).toBe('IT');

    store.setFormat('swissdec_elm');
    expect(store.jurisdiction()).toBe('CH');

    store.setJurisdiction('all');
    expect(store.jurisdiction()).toBe('all');
    store.setFormat('lul_xml');
    expect(store.jurisdiction()).toBe('IT');
  });

  it('exports with the chosen format and jurisdiction and keeps the file', () => {
    store.setFormat('lul_json');
    store.setJurisdiction('all');
    store.export().subscribe();
    expect(store.exporting()).toBe(true);

    const req = http.expectOne((r) => r.url === `${BASE}/2026/10/export`);
    expect(req.request.params.get('format')).toBe('lul_json');
    expect(req.request.params.get('jurisdiction')).toBe('all');
    req.flush(new Blob(['{}']), { headers: { 'Content-Disposition': 'attachment; filename="lul_attendance_2026-10.json"' } });

    expect(store.exporting()).toBe(false);
    expect(store.lastExport()?.filename).toBe('lul_attendance_2026-10.json');
  });

  it('stops exporting when the export fails', () => {
    store.export().subscribe({ error: () => undefined });
    http
      .expectOne((r) => r.url === `${BASE}/2026/10/export`)
      .flush(new Blob(['{}']), { status: 409, statusText: 'Conflict' });

    expect(store.exporting()).toBe(false);
    expect(store.lastExport()).toBeNull();
  });
});
