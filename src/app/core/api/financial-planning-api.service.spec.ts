import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { FinancialPlanningApiService } from '@core';

describe('FinancialPlanningApiService', () => {
  let service: FinancialPlanningApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/financial-plans`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [FinancialPlanningApiService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(FinancialPlanningApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the meta and unwraps the envelope', () => {
    let horizon = 0;
    service.getMeta().subscribe((res) => (horizon = res.data.horizon_months.default));
    const req = http.expectOne(`${base}/meta`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, message: 'ok', data: { horizon_months: { min: 12, max: 60, default: 36 } } });
    expect(horizon).toBe(36);
  });

  it('lists the plans with the paging parameters', () => {
    service.listPlans(2, 25).subscribe();
    const req = http.expectOne((request) => request.url === base);
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('per_page')).toBe('25');
    req.flush({ success: true, message: 'ok', data: [], meta: { current_page: 2, per_page: 25, total: 0, last_page: 1 } });
  });

  it('creates, updates and deletes a plan', () => {
    service.createPlan({ name: 'P', opening_source: 'ledger', opening_as_of: '2026-12-31' }).subscribe();
    const create = http.expectOne(base);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ name: 'P', opening_source: 'ledger', opening_as_of: '2026-12-31' });
    create.flush({ success: true, message: 'ok', data: {} });

    service.updatePlan('p1', { name: 'Q' }).subscribe();
    const update = http.expectOne(`${base}/p1`);
    expect(update.request.method).toBe('PUT');
    update.flush({ success: true, message: 'ok', data: {} });

    service.deletePlan('p1').subscribe();
    const remove = http.expectOne(`${base}/p1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ success: true, message: 'ok', data: null });
  });

  it('sets the opening balances', () => {
    service.setOpening('p1', { opening_source: 'manual', opening: { cash: 10 } }).subscribe();
    const req = http.expectOne(`${base}/p1/opening`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ opening_source: 'manual', opening: { cash: 10 } });
    req.flush({ success: true, message: 'ok', data: {} });
  });

  it.each([
    ['headcount', 'lines'],
    ['capex', 'items'],
    ['debts', 'facilities'],
    ['covenants', 'thresholds'],
  ] as const)('replaces the %s rows under the %s key', (kind, key) => {
    service.replaceItems('p1', kind, [{ a: 1 }]).subscribe();
    const req = http.expectOne(`${base}/p1/${kind}`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ [key]: [{ a: 1 }] });
    req.flush({ success: true, message: 'ok', data: {} });
  });

  it('manages the scenarios', () => {
    service.createScenario('p1', { name: 'Custom', copy_from: 's1' }).subscribe();
    const create = http.expectOne(`${base}/p1/scenarios`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ name: 'Custom', copy_from: 's1' });
    create.flush({ success: true, message: 'ok', data: {} });

    service.updateScenario('p1', 's1', { drivers: { dso: 50 } }).subscribe();
    const update = http.expectOne(`${base}/p1/scenarios/s1`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ drivers: { dso: 50 } });
    update.flush({ success: true, message: 'ok', data: {} });

    service.deleteScenario('p1', 's1').subscribe();
    expect(http.expectOne(`${base}/p1/scenarios/s1`).request.method).toBe('DELETE');
  });

  it('simulates with the ad hoc drivers', () => {
    service.simulate('p1', 's1', { drivers: { dso: 50 }, persist: false, with_sensitivity: true }).subscribe();
    const req = http.expectOne(`${base}/p1/scenarios/s1/simulate`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ drivers: { dso: 50 }, persist: false, with_sensitivity: true });
    req.flush({ success: true, message: 'ok', data: {} });
  });

  it('runs the Monte Carlo and reads the saved results', () => {
    service.monteCarlo('p1', 's1', { iterations: 200, seed: 7 }).subscribe();
    const mc = http.expectOne(`${base}/p1/scenarios/s1/monte-carlo`);
    expect(mc.request.method).toBe('POST');
    expect(mc.request.body).toEqual({ iterations: 200, seed: 7 });
    mc.flush({ success: true, message: 'ok', data: {} });

    service.getResults('p1', 's1').subscribe();
    expect(http.expectOne(`${base}/p1/scenarios/s1/results`).request.method).toBe('GET');
  });

  it('compares the scenarios with the array parameter', () => {
    service.compare('p1', ['a', 'b']).subscribe();
    const req = http.expectOne((request) => request.url === `${base}/p1/compare`);
    expect(req.request.params.getAll('scenario_ids[]')).toEqual(['a', 'b']);
    req.flush({ success: true, message: 'ok', data: {} });
  });

  it('downloads the exports as blobs', () => {
    let size = 0;
    service.export('p1', 's1', 'excel').subscribe((blob) => (size = blob.size));
    const req = http.expectOne(`${base}/p1/scenarios/s1/export/excel`);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['xlsx']));
    expect(size).toBe(4);

    service.export('p1', 's1', 'pdf').subscribe();
    http.expectOne(`${base}/p1/scenarios/s1/export/pdf`).flush(new Blob(['pdf']));
  });
});
