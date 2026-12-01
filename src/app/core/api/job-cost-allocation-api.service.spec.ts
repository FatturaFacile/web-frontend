import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JobCostAllocationApiService } from './job-cost-allocation-api.service';

describe('JobCostAllocationApiService', () => {
  let service: JobCostAllocationApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/job-cost-allocation`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [JobCostAllocationApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(JobCostAllocationApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getLookups', 'GET', 'lookups', () => service.getLookups()],
    ['listJobs', 'GET', 'jobs', () => service.listJobs(2026, 3)],
    ['listPools', 'GET', 'pools', () => service.listPools({ cost_tier: 'general_admin' })],
    ['getPool', 'GET', 'pools/p1', () => service.getPool('p1')],
    ['createPool', 'POST', 'pools', () => service.savePool({ code: 'X' }, null)],
    ['updatePool', 'PUT', 'pools/p1', () => service.savePool({ name: 'Y' }, 'p1')],
    ['deletePool', 'DELETE', 'pools/p1', () => service.deletePool('p1')],
    [
      'listDriverWeights',
      'GET',
      'pools/p1/driver-weights',
      () => service.listDriverWeights('p1', 2026, 3),
    ],
    [
      'saveDriverWeights',
      'PUT',
      'pools/p1/driver-weights',
      () => service.saveDriverWeights('p1', 2026, 3, [{ project_id: 'a', raw_base_value: '5' }]),
    ],
    ['listRuns', 'GET', 'runs', () => service.listRuns({ run_status: 'consolidated' })],
    ['simulate', 'POST', 'runs/simulate', () => service.simulate({ year: 2026, month: 3 })],
    ['getRun', 'GET', 'runs/r1', () => service.getRun('r1')],
    ['getRunPreview', 'GET', 'runs/r1/preview', () => service.getRunPreview('r1')],
    ['getReconciliation', 'GET', 'runs/r1/reconciliation', () => service.getReconciliation('r1')],
    ['consolidate', 'POST', 'runs/r1/consolidate', () => service.consolidate('r1')],
    ['reverse', 'POST', 'runs/r1/reverse', () => service.reverse('r1', 'Wrong payroll')],
    ['getStatement', 'GET', 'reports/three-level-margins', () => service.getStatement({})],
    ['getWipValuation', 'GET', 'reports/wip-valuation', () => service.getWipValuation(2026)],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the period of the jobs and of the weights as query parameters', () => {
    service.listJobs(2026, 3).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/jobs`);
    expect(request.request.params.get('year')).toBe('2026');
    expect(request.request.params.get('month')).toBe('3');
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('puts the period and the bases of the manual weights in the body', () => {
    service
      .saveDriverWeights('p1', 2026, 3, [{ project_id: 'a', raw_base_value: '5' }])
      .subscribe();

    const request = httpTesting.expectOne(`${base}/pools/p1/driver-weights`);
    expect(request.request.body).toEqual({
      year: 2026,
      month: 3,
      bases: [{ project_id: 'a', raw_base_value: '5' }],
    });
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the reason of a reversal and skips the empty statement filters', () => {
    service.reverse('r1', 'Wrong payroll').subscribe();
    const reverse = httpTesting.expectOne(`${base}/runs/r1/reverse`);
    expect(reverse.request.body).toEqual({ reason: 'Wrong payroll' });
    reverse.flush({ success: true, message: 'ok', data: null });

    service.getStatement({ period_from: '2026-01', status: '', project_id: 'p1' }).subscribe();
    const statement = httpTesting.expectOne(
      (req) => req.url === `${base}/reports/three-level-margins`,
    );
    expect(statement.request.params.get('period_from')).toBe('2026-01');
    expect(statement.request.params.get('project_id')).toBe('p1');
    expect(statement.request.params.has('status')).toBe(false);
    statement.flush({ success: true, message: 'ok', data: null });
  });

  it('downloads the WIP valuation as a blob in the chosen format and forces json to a file', () => {
    let received: Blob | null = null;
    service.exportWipValuation(2026, 'xlsx').subscribe((blob) => (received = blob));

    const xlsx = httpTesting.expectOne((req) => req.url === `${base}/reports/wip-valuation`);
    expect(xlsx.request.responseType).toBe('blob');
    expect(xlsx.request.params.get('format')).toBe('xlsx');
    expect(xlsx.request.params.get('year')).toBe('2026');
    expect(xlsx.request.params.has('download')).toBe(false);
    xlsx.flush(new Blob(['x']));
    expect(received).toBeInstanceOf(Blob);

    service.exportWipValuation(2026, 'json').subscribe();
    const json = httpTesting.expectOne((req) => req.url === `${base}/reports/wip-valuation`);
    expect(json.request.params.get('format')).toBe('json');
    expect(json.request.params.get('download')).toBe('1');
    json.flush(new Blob(['{}']));
  });
});
