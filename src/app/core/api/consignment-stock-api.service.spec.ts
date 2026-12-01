import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ConsignmentStockApiService } from './consignment-stock-api.service';

describe('ConsignmentStockApiService', () => {
  let service: ConsignmentStockApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/consignment-stock`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ConsignmentStockApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ConsignmentStockApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const consumption = {
    mode: 'shelf_difference' as const,
    lines: [{ product_id: 'p1', counted_remaining_qty: 4 }],
  };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDashboard', 'GET', 'dashboard', () => service.getDashboard()],
    [
      'listAgreements',
      'GET',
      'agreements',
      () => service.listAgreements({ direction: 'outbound_at_customer' }),
    ],
    ['getAgreement', 'GET', 'agreements/a1', () => service.getAgreement('a1')],
    [
      'createAgreement',
      'POST',
      'agreements',
      () => service.saveAgreement({ partner_id: 'c1' }, null),
    ],
    [
      'updateAgreement',
      'PUT',
      'agreements/a1',
      () => service.saveAgreement({ status: 'suspended' }, 'a1'),
    ],
    ['deleteAgreement', 'DELETE', 'agreements/a1', () => service.deleteAgreement('a1')],
    [
      'dispatch',
      'POST',
      'agreements/a1/dispatch',
      () =>
        service.dispatch('a1', {
          origin_warehouse_id: 'w1',
          lines: [{ product_id: 'p1', quantity: 3 }],
        }),
    ],
    [
      'registerReturn',
      'POST',
      'agreements/a1/returns',
      () =>
        service.registerReturn('a1', {
          destination_warehouse_id: 'w1',
          lines: [{ product_id: 'p1', quantity: 1 }],
        }),
    ],
    [
      'replenish',
      'POST',
      'agreements/a1/replenish',
      () => service.replenish('a1', { lines: [{ product_id: 'p1', quantity: 5 }] }),
    ],
    [
      'listReplenishmentSuggestions',
      'GET',
      'replenishment-suggestions',
      () => service.listReplenishmentSuggestions(),
    ],
    ['listLots', 'GET', 'lots', () => service.listLots({ traffic_light: 'red', status: 'open' })],
    ['forceInvoice', 'POST', 'lots/l1/force-invoice', () => service.forceInvoice('l1')],
    [
      'previewConsumption',
      'POST',
      'agreements/a1/consumption/preview',
      () => service.previewConsumption('a1', consumption),
    ],
    [
      'declareConsumption',
      'POST',
      'agreements/a1/consumption',
      () => service.declareConsumption('a1', consumption),
    ],
    [
      'listDeclarations',
      'GET',
      'declarations',
      () => service.listDeclarations({ agreement_id: 'a1' }),
    ],
    ['listRegister', 'GET', 'register', () => service.listRegister({ from: '2026-01-01' })],
    ['getValuation', 'GET', 'valuation', () => service.getValuation()],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the active filters as query parameters and skips the empty ones', () => {
    service
      .listLots({ traffic_light: 'red', status: '', agreement_id: 'a1', per_page: 25 })
      .subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/lots`);
    expect(request.request.params.get('traffic_light')).toBe('red');
    expect(request.request.params.get('agreement_id')).toBe('a1');
    expect(request.request.params.get('per_page')).toBe('25');
    expect(request.request.params.has('status')).toBe(false);
    request.flush({ success: true, message: 'ok', data: [] });
  });

  it('posts the shelf difference body of a consumption preview untouched', () => {
    service.previewConsumption('a1', consumption).subscribe();

    const request = httpTesting.expectOne(`${base}/agreements/a1/consumption/preview`);
    expect(request.request.body).toEqual(consumption);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('exports the register as a blob with the filters and the format', () => {
    let received: Blob | null = null;
    service
      .exportRegister({ intrastat_section: 'intra_1_sexies', from: '2026-01-01' }, 'pdf')
      .subscribe((blob) => {
        received = blob;
      });

    const request = httpTesting.expectOne((req) => req.url === `${base}/register/export`);
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.params.get('format')).toBe('pdf');
    expect(request.request.params.get('intrastat_section')).toBe('intra_1_sexies');
    request.flush(new Blob(['x']));
    expect(received).toBeInstanceOf(Blob);
  });
});
