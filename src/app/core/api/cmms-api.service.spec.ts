import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CmmsApiService } from './cmms-api.service';

describe('CmmsApiService', () => {
  let service: CmmsApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/cmms`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CmmsApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CmmsApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['listAssets', 'GET', 'assets', () => service.listAssets({ asset_level: 'machine' })],
    ['getAssetTree', 'GET', 'assets/tree', () => service.getAssetTree()],
    ['getAsset', 'GET', 'assets/a1', () => service.getAsset('a1')],
    ['createAsset', 'POST', 'assets', () => service.saveAsset({ code: 'PL-1' }, null)],
    ['updateAsset', 'PUT', 'assets/a1', () => service.saveAsset({ name: 'Press' }, 'a1')],
    ['deleteAsset', 'DELETE', 'assets/a1', () => service.deleteAsset('a1')],
    ['moveAsset', 'POST', 'assets/a1/move', () => service.moveAsset('a1', 'p1')],
    [
      'getAssetSummary',
      'GET',
      'assets/a1/summary',
      () => service.getAssetSummary('a1', { from: '2026-01-01' }),
    ],
    ['listMeterReadings', 'GET', 'assets/a1/meter-readings', () => service.listMeterReadings('a1')],
    [
      'addMeterReading',
      'POST',
      'assets/a1/meter-readings',
      () => service.addMeterReading('a1', { reading_value: 10 }),
    ],
    [
      'listAssetSpareParts',
      'GET',
      'assets/a1/spare-parts',
      () => service.listAssetSpareParts('a1'),
    ],
    [
      'ingestReading',
      'POST',
      'telemetry/readings',
      () => service.ingestReading({ asset_code: 'PR-1', reading_value: 5, source: 'iot' }),
    ],
    [
      'ingestReadings',
      'POST',
      'telemetry/readings/batch',
      () => service.ingestReadings([{ asset_code: 'PR-1', reading_value: 5, source: 'mes' }]),
    ],
    ['listPlans', 'GET', 'plans', () => service.listPlans({ trigger_type: 'usage' })],
    ['getPlan', 'GET', 'plans/p1', () => service.getPlan('p1')],
    ['createPlan', 'POST', 'plans', () => service.savePlan({ code: 'PM-1' }, null)],
    ['updatePlan', 'PUT', 'plans/p1', () => service.savePlan({ name: 'Lube' }, 'p1')],
    ['deletePlan', 'DELETE', 'plans/p1', () => service.deletePlan('p1')],
    ['generateFromPlan', 'POST', 'plans/p1/generate', () => service.generateFromPlan('p1')],
    ['evaluatePlans', 'POST', 'plans/evaluate', () => service.evaluatePlans()],
    [
      'getPlanCalendar',
      'GET',
      'plans/calendar',
      () => service.getPlanCalendar({ from: '2026-01-01', to: '2026-03-01' }),
    ],
    ['listWorkOrders', 'GET', 'work-orders', () => service.listWorkOrders({ status: 'open' })],
    ['getWorkOrder', 'GET', 'work-orders/w1', () => service.getWorkOrder('w1')],
    ['createWorkOrder', 'POST', 'work-orders', () => service.saveWorkOrder({ title: 'Fix' }, null)],
    [
      'updateWorkOrder',
      'PUT',
      'work-orders/w1',
      () => service.saveWorkOrder({ root_cause: 'Wear' }, 'w1'),
    ],
    ['deleteWorkOrder', 'DELETE', 'work-orders/w1', () => service.deleteWorkOrder('w1')],
    [
      'reportBreakdown',
      'POST',
      'work-orders/breakdown',
      () => service.reportBreakdown({ asset_id: 'a1', title: 'Stop' }),
    ],
    [
      'transitionWorkOrder',
      'POST',
      'work-orders/w1/transition',
      () => service.transitionWorkOrder('w1', { to: 'in_progress' }),
    ],
    [
      'assignWorkOrder',
      'POST',
      'work-orders/w1/assign',
      () => service.assignWorkOrder('w1', { assigned_to_user_id: 'u1' }),
    ],
    [
      'saveTaskResult',
      'POST',
      'work-orders/w1/tasks/t1/result',
      () => service.saveTaskResult('w1', 't1', { result_boolean: true }),
    ],
    ['startTimer', 'POST', 'work-orders/w1/timer/start', () => service.startTimer('w1')],
    ['stopTimer', 'POST', 'work-orders/w1/timer/stop', () => service.stopTimer('w1')],
    [
      'addTimeLog',
      'POST',
      'work-orders/w1/time-logs',
      () =>
        service.addTimeLog('w1', {
          started_at: '2026-01-01T08:00:00Z',
          ended_at: '2026-01-01T09:00:00Z',
        }),
    ],
    [
      'addWorkOrderPart',
      'POST',
      'work-orders/w1/parts',
      () => service.addWorkOrderPart('w1', { product_id: 'p1', warehouse_id: 'wh1', quantity: 2 }),
    ],
    [
      'consumeWorkOrderPart',
      'POST',
      'work-orders/w1/parts/x1/consume',
      () => service.consumeWorkOrderPart('w1', 'x1', 1),
    ],
    ['listSpareParts', 'GET', 'spare-parts', () => service.listSpareParts({ health: 'critical' })],
    [
      'createSparePart',
      'POST',
      'spare-parts',
      () => service.saveSparePart({ asset_id: 'a1', product_id: 'p1' }, null),
    ],
    [
      'updateSparePart',
      'PUT',
      'spare-parts/s1',
      () => service.saveSparePart({ reorder_point: 3 }, 's1'),
    ],
    ['deleteSparePart', 'DELETE', 'spare-parts/s1', () => service.deleteSparePart('s1')],
    [
      'listReorderRequests',
      'GET',
      'reorder-requests',
      () => service.listReorderRequests({ status: 'pending' }),
    ],
    [
      'createReorderRequest',
      'POST',
      'reorder-requests',
      () => service.createReorderRequest({ spare_part_id: 's1', quantity: 4 }),
    ],
    ['approveReorder', 'POST', 'reorder-requests/r1/approve', () => service.approveReorder('r1')],
    [
      'rejectReorder',
      'POST',
      'reorder-requests/r1/reject',
      () => service.rejectReorder('r1', 'duplicate'),
    ],
    ['evaluateReorders', 'POST', 'reorder-requests/evaluate', () => service.evaluateReorders()],
    [
      'getDashboard',
      'GET',
      'reports/dashboard',
      () => service.getDashboard({ from: '2026-01-01' }),
    ],
    [
      'getReliability',
      'GET',
      'reports/reliability',
      () => service.getReliability({ asset_level: 'machine' }),
    ],
    [
      'getPareto',
      'GET',
      'reports/pareto',
      () => service.getPareto({ from: '2026-01-01' }, 'cause'),
    ],
    ['getCosts', 'GET', 'reports/costs', () => service.getCosts()],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the filters as query parameters and drops the empty ones', () => {
    service.listWorkOrders({ status: 'open', search: '', priority: 'high' }).subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/work-orders`);
    expect(request.request.params.get('status')).toBe('open');
    expect(request.request.params.get('priority')).toBe('high');
    expect(request.request.params.has('search')).toBe(false);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('sends the Pareto mode and the convert flag in the body', () => {
    service.getPareto({}, 'asset').subscribe();
    const pareto = httpTesting.expectOne((candidate) => candidate.url === `${base}/reports/pareto`);
    expect(pareto.request.params.get('by')).toBe('asset');
    pareto.flush({ success: true, message: 'ok', data: [] });

    service.approveReorder('r1', false).subscribe();
    const approve = httpTesting.expectOne(`${base}/reorder-requests/r1/approve`);
    expect(approve.request.body).toEqual({ convert: false });
    approve.flush({ success: true, message: 'ok', data: null });
  });

  it('wraps the readings of a batch in a readings array', () => {
    service.ingestReadings([{ asset_code: 'PR-1', reading_value: 1, source: 'iot' }]).subscribe();

    const request = httpTesting.expectOne(`${base}/telemetry/readings/batch`);
    expect(request.request.body).toEqual({
      readings: [{ asset_code: 'PR-1', reading_value: 1, source: 'iot' }],
    });
    request.flush({ success: true, message: 'ok', data: null });
  });
});
