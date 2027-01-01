import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RtiApiService } from './rti-api.service';

describe('RtiApiService', () => {
  let service: RtiApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/rti`;
  const portal = `${environment.apiBaseUrl}/public/rti-portal`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [RtiApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RtiApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const items = [{ unit: 'IBC-000001' }];

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDashboard', 'GET', `${base}/dashboard`, () => service.getDashboard()],
    [
      'listTypes',
      'GET',
      `${base}/container-types`,
      () => service.listTypes({ category: 'ibc_tank' }),
    ],
    [
      'createType',
      'POST',
      `${base}/container-types`,
      () => service.saveType({ code: 'IBC' }, null),
    ],
    [
      'updateType',
      'PUT',
      `${base}/container-types/t1`,
      () => service.saveType({ name: 'x' }, 't1'),
    ],
    ['deleteType', 'DELETE', `${base}/container-types/t1`, () => service.deleteType('t1')],
    [
      'listRules',
      'GET',
      `${base}/rules`,
      () => service.listRules({ counterparty_type: 'customer' }),
    ],
    ['createRule', 'POST', `${base}/rules`, () => service.saveRule({ free_days: 30 }, null)],
    ['updateRule', 'PUT', `${base}/rules/r1`, () => service.saveRule({ free_days: 10 }, 'r1')],
    ['deleteRule', 'DELETE', `${base}/rules/r1`, () => service.deleteRule('r1')],
    [
      'resolveTerms',
      'GET',
      `${base}/rules/resolve`,
      () => service.resolveTerms({ rti_container_type_id: 't1', counterparty_type: 'customer' }),
    ],
    ['listUnits', 'GET', `${base}/units`, () => service.listUnits({ search: 'IBC' })],
    ['createUnit', 'POST', `${base}/units`, () => service.saveUnit({ serial_number: 'S1' }, null)],
    ['updateUnit', 'PUT', `${base}/units/u1`, () => service.saveUnit({ notes: 'x' }, 'u1')],
    ['deleteUnit', 'DELETE', `${base}/units/u1`, () => service.deleteUnit('u1')],
    [
      'generateUnits',
      'POST',
      `${base}/units/generate`,
      () => service.generateUnits({ rti_container_type_id: 't1', count: 5 }),
    ],
    ['scanUnit', 'GET', `${base}/units/scan/IBC%2F1`, () => service.scanUnit('IBC/1')],
    ['getTimeline', 'GET', `${base}/units/u1/timeline`, () => service.getTimeline('u1')],
    ['listMovements', 'GET', `${base}/movements`, () => service.listMovements({ open_only: true })],
    [
      'dispatch',
      'POST',
      `${base}/movements/dispatch`,
      () => service.dispatch({ counterparty_type: 'customer', counterparty_id: 'c1', items }),
    ],
    ['registerReturn', 'POST', `${base}/movements/return`, () => service.registerReturn({ items })],
    [
      'transfer',
      'POST',
      `${base}/movements/transfer`,
      () => service.transfer({ warehouse_id: 'w1', items }),
    ],
    [
      'adjust',
      'POST',
      `${base}/movements/adjust`,
      () =>
        service.adjust({
          counterparty_type: 'customer',
          counterparty_id: 'c1',
          container_type_id: 't1',
          delta: -2,
          notes: 'count',
        }),
    ],
    ['declareLost', 'POST', `${base}/movements/lost`, () => service.declareLost({ items })],
    [
      'listDeposits',
      'GET',
      `${base}/deposits`,
      () => service.listDeposits({ entry_type: 'charge' }),
    ],
    [
      'listDepositBalances',
      'GET',
      `${base}/deposits/balances`,
      () => service.listDepositBalances({ counterparty_id: 'c1' }),
    ],
    [
      'listBalances',
      'GET',
      `${base}/balances`,
      () => service.listBalances({ counterparty_id: 'c1' }),
    ],
    ['getUnit', 'GET', `${base}/units/u1`, () => service.getUnit('u1')],
    [
      'getStatement',
      'GET',
      `${base}/statements/customer/c1`,
      () => service.getStatement('customer', 'c1'),
    ],
    [
      'sendStatement',
      'POST',
      `${base}/statements/customer/c1/send`,
      () => service.sendStatement('customer', 'c1'),
    ],
    [
      'listQueue',
      'GET',
      `${base}/sanitation/queue`,
      () => service.listQueue({ status: 'in_sanitation' }),
    ],
    [
      'listCycles',
      'GET',
      `${base}/sanitation/cycles`,
      () => service.listCycles({ rti_serialized_unit_id: 'u1' }),
    ],
    [
      'openCycle',
      'POST',
      `${base}/sanitation/cycles`,
      () => service.openCycle({ rti_serialized_unit_id: 'u1', cycle_type: 'standard_wash' }),
    ],
    ['startCycle', 'POST', `${base}/sanitation/cycles/y1/start`, () => service.startCycle('y1')],
    [
      'completeCycle',
      'POST',
      `${base}/sanitation/cycles/y1/complete`,
      () => service.completeCycle('y1', { outcome: 'passed' }),
    ],
    ['listBillings', 'GET', `${base}/billings`, () => service.listBillings({ status: 'draft' })],
    ['getBilling', 'GET', `${base}/billings/b1`, () => service.getBilling('b1')],
    [
      'previewBilling',
      'POST',
      `${base}/billings/preview`,
      () => service.previewBilling({ period_start: '2026-01-01', period_end: '2026-01-31' }),
    ],
    [
      'generateBillings',
      'POST',
      `${base}/billings/generate`,
      () => service.generateBillings({ period_start: '2026-01-01', period_end: '2026-01-31' }),
    ],
    ['approveBilling', 'POST', `${base}/billings/b1/approve`, () => service.approveBilling('b1')],
    ['cancelBilling', 'POST', `${base}/billings/b1/cancel`, () => service.cancelBilling('b1')],
    ['invoiceBilling', 'POST', `${base}/billings/b1/invoice`, () => service.invoiceBilling('b1')],
    [
      'listPickups',
      'GET',
      `${base}/pickup-requests`,
      () => service.listPickups({ open_only: true }),
    ],
    [
      'createPickup',
      'POST',
      `${base}/pickup-requests`,
      () => service.createPickup({ requested_pickup_date: '2026-02-01', items: [] }),
    ],
    [
      'schedulePickup',
      'POST',
      `${base}/pickup-requests/p1/schedule`,
      () => service.schedulePickup('p1', { scheduled_for: '2026-02-02' }),
    ],
    [
      'completePickup',
      'POST',
      `${base}/pickup-requests/p1/complete`,
      () => service.completePickup('p1'),
    ],
    ['cancelPickup', 'POST', `${base}/pickup-requests/p1/cancel`, () => service.cancelPickup('p1')],
    ['portalDictionary', 'GET', `${portal}/dictionary`, () => service.portalDictionary()],
    ['portalStatement', 'GET', `${portal}/tok`, () => service.portalStatement('tok')],
    ['portalPickups', 'GET', `${portal}/tok/pickup-requests`, () => service.portalPickups('tok')],
    [
      'portalRequestPickup',
      'POST',
      `${portal}/tok/pickup-requests`,
      () => service.portalRequestPickup('tok', { requested_pickup_date: '2026-02-01', items: [] }),
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, url, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === url);
    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the active filters as query parameters and skips the empty ones', () => {
    service
      .listUnits({ search: 'IBC', status: '', rti_container_type_id: 't1', per_page: 25 })
      .subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/units`);
    expect(request.request.params.get('search')).toBe('IBC');
    expect(request.request.params.get('rti_container_type_id')).toBe('t1');
    expect(request.request.params.get('per_page')).toBe('25');
    expect(request.request.params.has('status')).toBe(false);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('posts the dispatch body untouched, hazard and allergens included', () => {
    const payload = {
      counterparty_type: 'customer' as const,
      counterparty_id: 'c1',
      hazard_class: 'ADR 8',
      allergen_flags: ['MILK'],
      items,
    };
    service.dispatch(payload).subscribe();

    const request = httpTesting.expectOne(`${base}/movements/dispatch`);
    expect(request.request.body).toEqual(payload);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('downloads the statement as a PDF blob', () => {
    let received: Blob | null = null;
    service.downloadStatement('customer', 'c1').subscribe((blob) => (received = blob));

    const request = httpTesting.expectOne((req) => req.url === `${base}/statements/customer/c1`);
    expect(request.request.params.get('format')).toBe('pdf');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['%PDF']));
    expect(received).toBeInstanceOf(Blob);
  });
});
