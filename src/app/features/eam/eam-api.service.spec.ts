import { HttpHeaders } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EamApiService } from './eam-api.service';
import { EamAssetPayload, EamPlanPayload } from './eam.models';

const assetPayload = (): EamAssetPayload => ({
  parent_asset_id: null,
  hierarchy_level: 'plant',
  work_center_id: null,
  fixed_asset_id: null,
  asset_code: 'PL-1',
  asset_tag_qr: null,
  name: 'Plant',
  manufacturer: null,
  model: null,
  serial_number: null,
  commissioning_date: null,
  status: 'operational',
  criticality_class: 'C_Standard',
  jurisdiction: null,
  equipment_class: null,
  replacement_value: null,
  tax_credit_program: 'none',
  sworn_appraisal_reference: null,
  sworn_appraisal_date: null,
  responsible_user_id: null,
});

const planPayload = (): EamPlanPayload => ({
  asset_id: 'a1',
  plan_code: 'PM-1',
  title: 'Lube',
  description: null,
  trigger_type: 'CalendarDays',
  calendar_interval_days: 30,
  hours_interval: null,
  strokes_interval: null,
  iot_metric_key: null,
  iot_threshold_value: null,
  checklist_tasks: [],
  required_spare_parts_kit: [],
  estimated_downtime_minutes: null,
  requires_loto: false,
  safety_lockout_procedure_loto: null,
  is_active: true,
});

describe('EamApiService', () => {
  let service: EamApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/eam`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [EamApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EamApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDictionary', 'GET', 'dictionary', () => service.getDictionary()],
    ['getCatalogs', 'GET', 'catalogs', () => service.getCatalogs()],
    ['lookupWorkCenters', 'GET', 'lookups/work-centers', () => service.lookupWorkCenters()],
    ['lookupWarehouses', 'GET', 'lookups/warehouses', () => service.lookupWarehouses()],
    ['lookupSuppliers', 'GET', 'lookups/suppliers', () => service.lookupSuppliers('acme')],
    ['lookupItems', 'GET', 'lookups/items', () => service.lookupItems('bearing')],
    ['lookupUsers', 'GET', 'lookups/users', () => service.lookupUsers()],
    ['getDashboard', 'GET', 'dashboard', () => service.getDashboard()],
    [
      'listAssets',
      'GET',
      'assets',
      () => service.listAssets({ status: 'operational', q: 'press' }),
    ],
    ['getAssetTree', 'GET', 'assets/tree', () => service.getAssetTree()],
    ['getAsset', 'GET', 'assets/a1', () => service.getAsset('a1')],
    ['getAssetByQr', 'GET', 'assets/by-qr/EAM%3AM-1', () => service.getAssetByQr('EAM:M-1')],
    ['createAsset', 'POST', 'assets', () => service.saveAsset(assetPayload(), null)],
    ['updateAsset', 'PUT', 'assets/a1', () => service.saveAsset(assetPayload(), 'a1')],
    ['deleteAsset', 'DELETE', 'assets/a1', () => service.deleteAsset('a1')],
    [
      'recordCounters',
      'POST',
      'assets/a1/counters',
      () => service.recordCounters('a1', { running_hours_delta: 8, source: 'manual' }),
    ],
    ['getAssetKpis', 'GET', 'assets/a1/kpis', () => service.getAssetKpis('a1')],
    ['listPlans', 'GET', 'preventive-plans', () => service.listPlans({ overdue: 1 })],
    ['getPlan', 'GET', 'preventive-plans/p1', () => service.getPlan('p1')],
    ['createPlan', 'POST', 'preventive-plans', () => service.savePlan(planPayload(), null)],
    ['updatePlan', 'PUT', 'preventive-plans/p1', () => service.savePlan(planPayload(), 'p1')],
    ['deletePlan', 'DELETE', 'preventive-plans/p1', () => service.deletePlan('p1')],
    ['evaluatePlans', 'POST', 'preventive-plans/evaluate', () => service.evaluatePlans()],
    ['listWorkOrders', 'GET', 'work-orders', () => service.listWorkOrders({ status: 'Open' })],
    ['getWorkOrder', 'GET', 'work-orders/w1', () => service.getWorkOrder('w1')],
    [
      'createWorkOrder',
      'POST',
      'work-orders',
      () => service.saveWorkOrder({ asset_id: 'a1' }, null),
    ],
    [
      'updateWorkOrder',
      'PUT',
      'work-orders/w1',
      () => service.saveWorkOrder({ priority: 'High' }, 'w1'),
    ],
    [
      'reportBreakdown',
      'POST',
      'work-orders/breakdown',
      () => service.reportBreakdown({ asset_tag_qr: 'EAM:M-1', failure_description: 'Stopped' }),
    ],
    [
      'assign',
      'POST',
      'work-orders/w1/assign',
      () => service.assignWorkOrder('w1', { assigned_technician_id: 'u1' }),
    ],
    [
      'signLoto',
      'POST',
      'work-orders/w1/sign-loto',
      () => service.signLoto('w1', { completed_steps: [1, 2], signature: 'J. Doe' }),
    ],
    ['start', 'POST', 'work-orders/w1/start', () => service.startWorkOrder('w1')],
    ['pendingParts', 'POST', 'work-orders/w1/pending-parts', () => service.markPendingParts('w1')],
    [
      'consumeParts',
      'POST',
      'work-orders/w1/consume-parts',
      () => service.consumeParts('w1', { parts: [{ warehouse_item_id: 'i1', consumed_qty: 1 }] }),
    ],
    [
      'complete',
      'POST',
      'work-orders/w1/complete',
      () =>
        service.completeWorkOrder('w1', {
          internal_labor_hours: 2,
          operator_signature: 'Op',
          technician_signature: 'Tech',
        }),
    ],
    ['verifyClose', 'POST', 'work-orders/w1/verify-close', () => service.verifyClose('w1')],
    ['cancel', 'POST', 'work-orders/w1/cancel', () => service.cancelWorkOrder('w1', 'Duplicate')],
    ['listSpares', 'GET', 'mro-spares', () => service.listSpares({ only_low: 1 })],
    ['listSpareAlerts', 'GET', 'mro-spares/alerts', () => service.listSpareAlerts()],
    [
      'createSpare',
      'POST',
      'mro-spares',
      () =>
        service.saveSpare(
          {
            asset_id: 'a1',
            warehouse_item_id: 'i1',
            min_stock_threshold: 4,
            reorder_qty: 10,
            lead_time_days: 7,
            is_critical_spare: true,
          },
          null,
        ),
    ],
    [
      'updateSpare',
      'PUT',
      'mro-spares/s1',
      () =>
        service.saveSpare(
          {
            asset_id: 'a1',
            warehouse_item_id: 'i1',
            min_stock_threshold: 4,
            reorder_qty: 10,
            lead_time_days: 7,
            is_critical_spare: false,
          },
          's1',
        ),
    ],
    ['deleteSpare', 'DELETE', 'mro-spares/s1', () => service.deleteSpare('s1')],
    [
      'getCalendar',
      'GET',
      'schedule-calendar',
      () => service.getCalendar('2026-03-02', '2026-03-15', 'wc1'),
    ],
    [
      'listRegister',
      'GET',
      'safety-register',
      () => service.listRegister({ jurisdiction: 'CH_SUVA' }),
    ],
    ['listDue', 'GET', 'safety-register/due', () => service.listDueInspections('IT_DLGS81', 60)],
    [
      'recordInspection',
      'POST',
      'safety-register/inspections',
      () =>
        service.recordInspection({
          asset_id: 'a1',
          inspection_type: 'Periodic',
          outcome: 'Compliant',
          inspector_name: 'A. Rossi',
          inspector_license_or_body: 'SUVA',
        }),
    ],
    [
      'listSchedules',
      'GET',
      'safety-register/schedules',
      () => service.listSchedules({ jurisdiction: 'CH_SUVA' }),
    ],
    [
      'createSchedule',
      'POST',
      'safety-register/schedules',
      () =>
        service.saveSchedule(
          {
            asset_id: 'a1',
            jurisdiction: 'CH_SUVA',
            inspection_type: 'Periodic',
            regulation_reference: null,
            inspecting_body: null,
            interval_months: 12,
            last_inspected_on: null,
            is_active: true,
          },
          null,
        ),
    ],
    [
      'updateSchedule',
      'PUT',
      'safety-register/schedules/sc1',
      () =>
        service.saveSchedule(
          {
            asset_id: 'a1',
            jurisdiction: 'CH_SUVA',
            inspection_type: 'Periodic',
            regulation_reference: null,
            inspecting_body: null,
            interval_months: 6,
            last_inspected_on: null,
            is_active: true,
          },
          'sc1',
        ),
    ],
    [
      'deleteSchedule',
      'DELETE',
      'safety-register/schedules/sc1',
      () => service.deleteSchedule('sc1'),
    ],
    ['exportJson', 'GET', 'safety-register/export', () => service.exportRegisterJson('CH_SUVA')],
  ];

  for (const [name, method, path, call] of cases) {
    it(`${name} -> ${method} /eam/${path}`, () => {
      call().subscribe();

      const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/${path}`);

      expect(request.request.method).toBe(method);
      request.flush({ success: true, message: '', data: [] });
    });
  }

  it('sends the filters as query parameters and drops the empty ones', () => {
    service
      .listWorkOrders({ status: 'Open', q: '', priority: 'High', page: 2, per_page: 25 })
      .subscribe();

    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/work-orders`);

    expect(request.request.params.get('status')).toBe('Open');
    expect(request.request.params.get('priority')).toBe('High');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('q')).toBe(false);
    request.flush({ success: true, message: '', data: [] });
  });

  it('posts the signature and the steps of the LOTO sign-off', () => {
    service
      .signLoto('w1', { completed_steps: [1, 2], padlock_reference: 'PAD-1', signature: 'J. Doe' })
      .subscribe();

    const request = httpTesting.expectOne(`${base}/work-orders/w1/sign-loto`);

    expect(request.request.body).toEqual({
      completed_steps: [1, 2],
      padlock_reference: 'PAD-1',
      signature: 'J. Doe',
    });
    request.flush({ success: true, message: '', data: {} });
  });

  it('sends the reason of a cancellation only when there is one', () => {
    service.cancelWorkOrder('w1').subscribe();
    httpTesting
      .expectOne(`${base}/work-orders/w1/cancel`)
      .flush({ success: true, message: '', data: {} });

    service.cancelWorkOrder('w1', 'Duplicate').subscribe();
    const request = httpTesting.expectOne(`${base}/work-orders/w1/cancel`);

    expect(request.request.body).toEqual({ reason: 'Duplicate' });
    request.flush({ success: true, message: '', data: {} });
  });

  it('asks the calendar for the window and the work centre', () => {
    service.getCalendar('2026-03-02', '2026-03-15', 'wc1').subscribe();

    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/schedule-calendar`,
    );

    expect(request.request.params.get('from')).toBe('2026-03-02');
    expect(request.request.params.get('to')).toBe('2026-03-15');
    expect(request.request.params.get('work_center_id')).toBe('wc1');
    request.flush({ success: true, message: '', data: { from: '', to: '', items: [] } });
  });

  it('downloads the register as a PDF blob keeping the response headers', () => {
    let filename: string | null = null;
    service.exportRegisterPdf('CH_SUVA').subscribe((response) => {
      filename = response.headers.get('Content-Disposition');
    });

    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/safety-register/export`,
    );

    expect(request.request.responseType).toBe('blob');
    expect(request.request.params.get('format')).toBe('pdf');
    expect(request.request.params.get('jurisdiction')).toBe('CH_SUVA');
    request.flush(new Blob(['%PDF'], { type: 'application/pdf' }), {
      headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="register.pdf"' }),
    });

    expect(filename).toBe('attachment; filename="register.pdf"');
  });
});
