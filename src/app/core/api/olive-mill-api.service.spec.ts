import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OliveMillApiService } from './olive-mill-api.service';

describe('OliveMillApiService', () => {
  let service: OliveMillApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/olive-mill`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [OliveMillApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(OliveMillApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const weighing = { gross_weight_kg: 1200, tare_kg: 400, crate_count: 10, crate_unit_tare_kg: 2 };
  const delivery = {
    delivered_at: '2027-11-02T09:00',
    processing_mode: 'CONTO_TERZI' as const,
    commodity: 'OLIVE' as const,
    certification: 'EVO' as const,
    farmer_contact_id: 'f-1',
  };
  const settlement = {
    tariff_mode: 'PER_QUINTAL_OLIVES' as const,
    tariff_value: 10,
    settlement_mode: 'CASH_OR_BANK' as const,
  };

  const cases: [string, string, string, () => Observable<unknown>, boolean][] = [
    ['getStats', 'GET', 'mill-dashboard/stats', () => service.getStats(2027), false],
    ['getReference', 'GET', 'reference', () => service.getReference(), false],
    [
      'listDeliveries',
      'GET',
      'olive-deliveries',
      () => service.listDeliveries({ status: 'BOOKED' }),
      false,
    ],
    ['getDelivery', 'GET', 'olive-deliveries/d1', () => service.getDelivery('d1'), false],
    ['createDelivery', 'POST', 'olive-deliveries', () => service.saveDelivery(delivery), false],
    [
      'updateDelivery',
      'PUT',
      'olive-deliveries/d1',
      () => service.saveDelivery(delivery, 'd1'),
      false,
    ],
    ['cancelDelivery', 'DELETE', 'olive-deliveries/d1', () => service.cancelDelivery('d1'), false],
    [
      'weighDelivery',
      'POST',
      'olive-deliveries/d1/weigh',
      () => service.weighDelivery('d1', weighing),
      false,
    ],
    [
      'sendSmsReminder',
      'POST',
      'olive-deliveries/d1/send-sms-reminder',
      () => service.sendSmsReminder('d1'),
      false,
    ],
    [
      'getSchedule',
      'GET',
      'milling-schedule',
      () => service.getSchedule('2027-11-02', '2027-11-08', 'L1'),
      false,
    ],
    [
      'listCycles',
      'GET',
      'milling-cycles',
      () => service.listCycles({ status: 'IN_PROGRESS' }),
      false,
    ],
    [
      'startCycle',
      'POST',
      'milling-cycles',
      () => service.startCycle({ delivery_id: 'd1' }),
      false,
    ],
    [
      'completeCycle',
      'POST',
      'milling-cycles/c1/complete',
      () => service.completeCycle('c1', { output_kg: 180 }),
      false,
    ],
    [
      'previewSettlement',
      'POST',
      'milling-cycles/c1/preview-settlement',
      () => service.previewSettlement('c1', settlement),
      false,
    ],
    ['settle', 'POST', 'milling-cycles/c1/settle', () => service.settle('c1', settlement), false],
    ['listSettlements', 'GET', 'settlements', () => service.listSettlements(), false],
    ['listTanks', 'GET', 'sian-tanks', () => service.listTanks(), false],
    [
      'createTank',
      'POST',
      'sian-tanks',
      () => service.saveTank({ code: 'T1', capacity_kg: 1000 }),
      false,
    ],
    [
      'updateTank',
      'PUT',
      'sian-tanks/t1',
      () => service.saveTank({ code: 'T1', capacity_kg: 1000 }, 't1'),
      false,
    ],
    ['deleteTank', 'DELETE', 'sian-tanks/t1', () => service.deleteTank('t1'), false],
    [
      'transfer',
      'POST',
      'sian-tanks/transfer',
      () => service.transfer({ from_tank_id: 'a', to_tank_id: 'b', quantity_kg: 10 }),
      false,
    ],
    [
      'packageOil',
      'POST',
      'sian-tanks/package',
      () => service.packageOil({ tank_id: 'a', bottle_format: '0.75L', bottle_count: 10 }),
      false,
    ],
    [
      'adjustTank',
      'POST',
      'sian-tanks/adjust',
      () => service.adjustTank({ tank_id: 'a', quantity_kg: 1, reason: 'loss' }),
      false,
    ],
    [
      'listMovements',
      'GET',
      'sian-movements',
      () => service.listMovements({ pending: true }),
      false,
    ],
    ['getAlerts', 'GET', 'sian-movements/compliance-alerts', () => service.getAlerts(), false],
    [
      'transmit',
      'POST',
      'sian-movements/transmit',
      () => service.transmit({ movement_ids: ['m1'] }),
      false,
    ],
    [
      'exportMovements',
      'POST',
      'sian-movements/export/xml',
      () => service.exportMovements('xml'),
      true,
    ],
    ['listByproducts', 'GET', 'mill-byproducts', () => service.listByproducts(), false],
    [
      'recordByproduct',
      'POST',
      'mill-byproducts',
      () =>
        service.recordByproduct({
          byproduct_type: 'CRUSCA',
          movement_date: '2027-11-03',
          quantity: 10,
        }),
      false,
    ],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call, blob) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    expect(request.request.responseType).toBe(blob ? 'blob' : 'json');
    request.flush(blob ? new Blob(['x']) : {});
  });

  it('sends the filters as query parameters and drops the empty ones', () => {
    service.listDeliveries({ status: 'BOOKED', search: '', campaign_year: 2027 }).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/olive-deliveries`);
    expect(request.request.params.get('status')).toBe('BOOKED');
    expect(request.request.params.get('campaign_year')).toBe('2027');
    expect(request.request.params.has('search')).toBe(false);
    request.flush({});
  });
});
