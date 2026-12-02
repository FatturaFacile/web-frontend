import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { firstValueFrom, Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { QmcPage } from '../models';
import { QmcApiService, qmcParams } from './qmc-api.service';

describe('QmcApiService', () => {
  let service: QmcApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/qmc`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [QmcApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(QmcApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const envelope = <T>(data: T, meta?: object) => ({ success: true, message: 'done', data, meta });

  /** Calls the endpoint, checks the verb, the URL and the body, answers and returns the unwrapped value. */
  async function expectCall<T>(
    call: Observable<T>,
    method: string,
    path: string,
    body?: unknown,
    answer: unknown = {},
  ): Promise<T> {
    const result = firstValueFrom(call);
    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    if (body !== undefined) {
      expect(request.request.body).toEqual(body);
    }
    request.flush(envelope(answer));
    return result;
  }

  it('sends the booleans of a filter as 1 and 0 and drops the empty values', () => {
    const params = qmcParams({ overdue: true, due: false, q: '', status: null, page: 2 });

    expect(params.get('overdue')).toBe('1');
    expect(params.get('due')).toBe('0');
    expect(params.has('q')).toBe(false);
    expect(params.has('status')).toBe(false);
    expect(params.get('page')).toBe('2');
  });

  it('unwraps a page with its meta', async () => {
    const result = firstValueFrom(service.listNcrs({ severity: 'major', per_page: 10 }));
    const request = httpTesting.expectOne((req) => req.url === `${base}/ncrs`);
    expect(request.request.params.get('severity')).toBe('major');
    expect(request.request.params.get('per_page')).toBe('10');
    request.flush(
      envelope([{ id: 'n1' }], { current_page: 1, per_page: 10, total: 1, last_page: 1 }),
    );

    const page = await result;
    expect(page.items).toEqual([{ id: 'n1' }]);
    expect(page.meta?.total).toBe(1);
  });

  it('keeps the message of the API on a write', async () => {
    const result = await expectCall(
      service.activateInspectionPlan('p1'),
      'POST',
      'inspection-plans/p1/activate',
      {},
      { id: 'p1' },
    );

    expect(result).toEqual({ data: { id: 'p1' }, message: 'done' });
  });

  it('asks for the asset tree and the work order board with the right query', async () => {
    const tree = firstValueFrom(service.getAssetTree());
    const treeRequest = httpTesting.expectOne((req) => req.url === `${base}/assets`);
    expect(treeRequest.request.params.get('tree')).toBe('1');
    treeRequest.flush(envelope([]));
    expect(await tree).toEqual([]);

    const board = firstValueFrom(service.getWorkOrderBoard({ priority: 'high' }));
    const boardRequest = httpTesting.expectOne((req) => req.url === `${base}/work-orders`);
    expect(boardRequest.request.params.get('group_by')).toBe('status');
    expect(boardRequest.request.params.get('priority')).toBe('high');
    boardRequest.flush(envelope({ scheduled: [] }));
    expect(await board).toEqual({ scheduled: [] });
  });

  it('covers every quality endpoint', async () => {
    await expectCall(service.getInspectionPlan('1'), 'GET', 'inspection-plans/1');
    await expectCall(service.createInspectionPlan({ code: 'P' }), 'POST', 'inspection-plans', {
      code: 'P',
    });
    await expectCall(
      service.updateInspectionPlan('1', { name: 'N' }),
      'PUT',
      'inspection-plans/1',
      { name: 'N' },
    );
    await expectCall(service.deleteInspectionPlan('1'), 'DELETE', 'inspection-plans/1');
    await expectCall(service.reviseInspectionPlan('1'), 'POST', 'inspection-plans/1/revisions', {});
    await expectCall(service.getInspection('1'), 'GET', 'inspections/1');
    await expectCall(service.startInspection({ plan_id: 'p' }), 'POST', 'inspections', {
      plan_id: 'p',
    });
    await expectCall(
      service.recordInspectionResults('1', {
        results: [{ characteristic_code: 'A', measured_value: 1 }],
      }),
      'PUT',
      'inspections/1/results',
      { results: [{ characteristic_code: 'A', measured_value: 1 }] },
    );
    await expectCall(
      service.completeInspection('1', { auto_ncr: true }),
      'POST',
      'inspections/1/complete',
      { auto_ncr: true },
    );
    await expectCall(service.raiseNcrFromInspection('1'), 'POST', 'inspections/1/ncr', {});
    await expectCall(service.getNcr('1'), 'GET', 'ncrs/1');
    await expectCall(service.createNcr({ title: 'T' }), 'POST', 'ncrs', { title: 'T' });
    await expectCall(service.updateNcrDetails('1', { actual_cost: 5 }), 'PUT', 'ncrs/1/details', {
      actual_cost: 5,
    });
    await expectCall(
      service.applyContainment('1', { disposition: 'scrap', action: 'Sort' }),
      'POST',
      'ncrs/1/containment',
      { disposition: 'scrap', action: 'Sort' },
    );
    await expectCall(
      service.escalateNcrToEightD('1', { title: 'T' }),
      'POST',
      'ncrs/1/escalate-to-8d',
      { title: 'T' },
    );
  });

  it('covers every 8D endpoint', async () => {
    await expectCall(service.getEightD('1'), 'GET', 'eight-d/1');
    await expectCall(service.createEightD({ title: 'T', origin: 'audit' }), 'POST', 'eight-d', {
      title: 'T',
      origin: 'audit',
    });
    await expectCall(service.updateEightD('1', { target_date: '2027-01-01' }), 'PUT', 'eight-d/1', {
      target_date: '2027-01-01',
    });
    await expectCall(
      service.saveEightDDiscipline('1', 5, { notes: 'x' }),
      'PUT',
      'eight-d/1/disciplines/5',
      { notes: 'x' },
    );
    await expectCall(service.advanceEightD('1'), 'POST', 'eight-d/1/advance', {});
    await expectCall(
      service.addEightDAction('1', { discipline: 5, type: 'corrective', title: 'Fix' }),
      'POST',
      'eight-d/1/actions',
      { discipline: 5, type: 'corrective', title: 'Fix' },
    );
    await expectCall(
      service.updateEightDAction('1', 'a', { title: 'Fix 2' }),
      'PUT',
      'eight-d/1/actions/a',
      { title: 'Fix 2' },
    );
    await expectCall(
      service.completeEightDAction('1', 'a', { evidence_notes: 'ok' }),
      'POST',
      'eight-d/1/actions/a/complete',
      { evidence_notes: 'ok' },
    );
    await expectCall(
      service.verifyEightDEffectiveness('1', { result: 'effective' }),
      'POST',
      'eight-d/1/verify-effectiveness',
      { result: 'effective' },
    );
    await expectCall(
      service.closeEightD('1', { recognition_notes: 'Thanks' }),
      'POST',
      'eight-d/1/close',
      { recognition_notes: 'Thanks' },
    );
    await expectCall(service.cancelEightD('1', 'Duplicate'), 'POST', 'eight-d/1/cancel', {
      reason: 'Duplicate',
    });
  });

  it('covers every CMMS endpoint', async () => {
    await expectCall(service.getAssetProfile('a'), 'GET', 'assets/a/profile');
    await expectCall(
      service.saveAssetProfile('a', { criticality: 'high' }),
      'PUT',
      'assets/a/profile',
      { criticality: 'high' },
    );
    await expectCall(service.recordMeter('a', { operating_hours: 12 }), 'POST', 'assets/a/meter', {
      operating_hours: 12,
    });
    await expectCall(service.getAssetHistory('a'), 'GET', 'assets/a/history');
    await expectCall(service.getPlan('1'), 'GET', 'plans/1');
    await expectCall(service.createPlan({ name: 'P', asset_id: 'a' }), 'POST', 'plans', {
      name: 'P',
      asset_id: 'a',
    });
    await expectCall(service.updatePlan('1', { is_active: false }), 'PUT', 'plans/1', {
      is_active: false,
    });
    await expectCall(
      service.generateWorkOrder('1', '2027-02-01'),
      'POST',
      'plans/1/generate-work-order',
      { scheduled_date: '2027-02-01' },
    );
    await expectCall(service.getConditionRule('1'), 'GET', 'condition-rules/1');
    await expectCall(service.createConditionRule({ name: 'Vib' }), 'POST', 'condition-rules', {
      name: 'Vib',
    });
    await expectCall(
      service.updateConditionRule('1', { cooldown_hours: 4 }),
      'PUT',
      'condition-rules/1',
      { cooldown_hours: 4 },
    );
    await expectCall(service.deleteConditionRule('1'), 'DELETE', 'condition-rules/1');
    await expectCall(
      service.recordConditionReadings([{ rule_id: 'r', value: 3 }]),
      'POST',
      'readings',
      { readings: [{ rule_id: 'r', value: 3 }] },
      [],
    );
    await expectCall(service.getWorkOrder('1'), 'GET', 'work-orders/1');
    await expectCall(
      service.createWorkOrder({ asset_id: 'a', kind: 'breakdown' }),
      'POST',
      'work-orders',
      { asset_id: 'a', kind: 'breakdown' },
    );
    await expectCall(
      service.updateWorkOrderDetails('1', { cause: 'Wear' }),
      'PUT',
      'work-orders/1/details',
      { cause: 'Wear' },
    );
    await expectCall(service.startWorkOrder('1', true), 'POST', 'work-orders/1/start', {
      stops_asset: true,
    });
    await expectCall(
      service.toggleWorkOrderTask('1', 't'),
      'POST',
      'work-orders/1/tasks/t/toggle',
      {},
    );
    await expectCall(
      service.consumeWorkOrderPart('1', { product_id: 'p', quantity: 2 }),
      'POST',
      'work-orders/1/parts',
      { product_id: 'p', quantity: 2 },
    );
    await expectCall(service.logWorkOrderDowntime('1', 30), 'POST', 'work-orders/1/downtime', {
      minutes: 30,
    });
    await expectCall(service.waitForParts('1'), 'POST', 'work-orders/1/wait-parts', {});
    await expectCall(
      service.completeWorkOrder('1', { labor_cost: 10 }),
      'POST',
      'work-orders/1/complete',
      { labor_cost: 10 },
    );
    await expectCall(service.verifyWorkOrder('1'), 'POST', 'work-orders/1/verify', {});
    await expectCall(service.cancelWorkOrder('1', 'Not needed'), 'POST', 'work-orders/1/cancel', {
      reason: 'Not needed',
    });
  });

  it('reads the lists and the KPIs', async () => {
    const reads: [Observable<QmcPage<unknown>>, string][] = [
      [service.listInspectionPlans(), 'inspection-plans'],
      [service.listInspections(), 'inspections'],
      [service.listEightD(), 'eight-d'],
      [service.listInstrumentStatus(), 'instruments/calibration-status'],
      [service.listAssets(), 'assets'],
      [service.listAssetReadings('a'), 'assets/a/readings'],
      [service.listPlans(), 'plans'],
      [service.listConditionRules(), 'condition-rules'],
      [service.listConditionReadings({ rule_id: 'r' }), 'readings'],
      [service.listWorkOrders({ overdue: true }), 'work-orders'],
    ];
    for (const [call, path] of reads) {
      const result = firstValueFrom(call);
      httpTesting.expectOne((req) => req.url === `${base}/${path}`).flush(envelope([]));
      expect((await result).items).toEqual([]);
    }

    await expectCall(service.getQmsKpis('2027-01-01', '2027-01-31'), 'GET', 'kpis/qms');
    await expectCall(service.getCmmsKpis(), 'GET', 'kpis/cmms');
    await expectCall(service.getOverview(), 'GET', 'kpis/overview');
  });
});
