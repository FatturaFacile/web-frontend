import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WorkshopTireShopApiService, wtsSearchParams } from './workshop-tire-shop-api.service';

describe('WorkshopTireShopApiService', () => {
  let service: WorkshopTireShopApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/workshop-tire-shop`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [WorkshopTireShopApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WorkshopTireShopApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  /** Subscribes, answers the one request the call makes and returns it for the assertions. */
  function expectCall<T>(call: Observable<T>, method: string, url: string) {
    call.subscribe();
    const request = httpTesting.expectOne(url);
    expect(request.request.method).toBe(method);
    request.flush({});
    return request.request;
  }

  /** Same for a call with a query string: the request is matched on the path. */
  function expectQuery<T>(call: Observable<T>, method: string, path: string) {
    call.subscribe();
    const request = httpTesting.expectOne((req) => req.url === path);
    expect(request.request.method).toBe(method);
    request.flush({});
    return request.request;
  }

  it('sends the search term under both names the contract and the backend use', () => {
    expect(wtsSearchParams({ search: 'AB123', per_page: 5 })).toEqual({
      per_page: 5,
      q: 'AB123',
      search: 'AB123',
    });
    expect(wtsSearchParams({ per_page: 5 })).toEqual({ per_page: 5 });

    const request = expectQuery(
      service.listVehicles({ search: 'ZH 1', per_page: 10 }),
      'GET',
      `${base}/vehicles`,
    );
    expect(request.params.get('q')).toBe('ZH 1');
    expect(request.params.get('search')).toBe('ZH 1');
    expect(request.params.get('per_page')).toBe('10');
  });

  it('reads the dictionary, the dashboard and provisions the workshop', () => {
    expectCall(service.getDictionary(), 'GET', `${base}/dictionary`);
    expectCall(service.getDashboard(), 'GET', `${base}/dashboard`);
    expectCall(service.provision(), 'POST', `${base}/setup/provision`);

    const request = expectQuery(
      service.regulatoryPreview({
        country_code: 'CH',
        vehicle_class: 'passenger',
        first_registration_date: '2020-01-01',
      }),
      'GET',
      `${base}/regulatory/preview`,
    );
    expect(request.params.get('country_code')).toBe('CH');
  });

  it('looks a vehicle up and manages the registry and the service book', () => {
    const lookup = expectQuery(
      service.lookupVehicle({ query: 'ZH123456', type: 'plate' }),
      'GET',
      `${base}/vehicles/lookup`,
    );
    expect(lookup.params.get('query')).toBe('ZH123456');
    expect(lookup.params.get('type')).toBe('plate');

    expectCall(service.createVehicle({ license_plate: 'ZH1' }), 'POST', `${base}/vehicles`);
    expectCall(service.getVehicle('v1'), 'GET', `${base}/vehicles/v1`);
    expectCall(service.updateVehicle('v1', { make: 'VW' }), 'PUT', `${base}/vehicles/v1`);
    expectCall(service.deleteVehicle('v1'), 'DELETE', `${base}/vehicles/v1`);
    expectCall(service.getVehicleOverview('v1'), 'GET', `${base}/vehicles/v1/overview`);
    expectQuery(service.listServiceHistory('v1'), 'GET', `${base}/vehicles/v1/service-history`);
    expect(
      expectCall(
        service.addServiceEntry('v1', { entry_type: 'service' }),
        'POST',
        `${base}/vehicles/v1/service-history`,
      ).body,
    ).toEqual({
      entry_type: 'service',
    });
  });

  it('drives the tire hotel', () => {
    const list = expectQuery(
      service.listDeposits({ search: 'x', status: 'checked_in', season_type: '' }),
      'GET',
      `${base}/tire-deposits`,
    );
    expect(list.params.get('status')).toBe('checked_in');
    expect(list.params.has('season_type')).toBe(false);

    expect(
      expectCall(
        service.checkIn({ vehicle_id: 'v1', season_type: 'winter', tire_size: '205/55 R16' }),
        'POST',
        `${base}/tire-deposits`,
      ).body,
    ).toMatchObject({
      season_type: 'winter',
    });
    expectQuery(service.getPickingQueue(), 'GET', `${base}/tire-deposits/picking-queue`);
    expectQuery(
      service.getWarehouseMap({ q: 'ab', season_type: 'summer' }),
      'GET',
      `${base}/tire-deposits/warehouse-map`,
    );
    expectCall(service.getDeposit('d1'), 'GET', `${base}/tire-deposits/d1`);
    expectCall(service.getLabels('d1'), 'GET', `${base}/tire-deposits/d1/labels`);
    expectCall(service.getReceipt('d1'), 'GET', `${base}/tire-deposits/d1/receipt`);
    expectCall(
      service.requestPicking('d1', { work_order_id: 'w1' }),
      'POST',
      `${base}/tire-deposits/d1/request-picking`,
    );
    expectCall(service.prepareDeposit('d1'), 'POST', `${base}/tire-deposits/d1/prepare`);
    expect(
      expectCall(service.checkOut('d1', 'collected'), 'POST', `${base}/tire-deposits/d1/check-out`)
        .body,
    ).toEqual({ notes: 'collected' });
    expectCall(service.returnToRack('d1'), 'POST', `${base}/tire-deposits/d1/return-to-rack`);
    expectCall(service.disposeDeposit('d1'), 'POST', `${base}/tire-deposits/d1/dispose`);
  });

  it('reads and writes the tariffs', () => {
    expectCall(service.listStorageTariffs(), 'GET', `${base}/storage-tariffs`);
    expectCall(service.createStorageTariff({ code: 'T1' }), 'POST', `${base}/storage-tariffs`);
    expectCall(
      service.updateStorageTariff('t1', { fee_amount: 10 }),
      'PUT',
      `${base}/storage-tariffs/t1`,
    );
    expectCall(service.listPfuTariffs(), 'GET', `${base}/tariffs/pfu`);
    expectCall(service.listChDisposalTariffs(), 'GET', `${base}/tariffs/ch-disposal`);
  });

  it('manages the work orders and the invoice', () => {
    expectQuery(service.listWorkOrders({ status: 'booked' }), 'GET', `${base}/work-orders`);
    expectCall(service.createWorkOrder({ vehicle_id: 'v1' }), 'POST', `${base}/work-orders`);
    expectCall(service.getWorkOrder('w1'), 'GET', `${base}/work-orders/w1`);
    expectCall(service.updateWorkOrder('w1', { notes: 'n' }), 'PUT', `${base}/work-orders/w1`);
    expect(
      expectCall(
        service.transitionWorkOrder('w1', 'booked'),
        'POST',
        `${base}/work-orders/w1/transition`,
      ).body,
    ).toEqual({ status: 'booked' });
    expect(
      expectCall(service.previewInvoice('w1'), 'POST', `${base}/work-orders/w1/invoice-preview`)
        .body,
    ).toEqual({});
    expect(
      expectCall(
        service.createInvoice('w1', '2026-01-02'),
        'POST',
        `${base}/work-orders/w1/invoice`,
      ).body,
    ).toEqual({ invoice_date: '2026-01-02' });
  });

  it('plans the bays and books slots', () => {
    const planner = expectQuery(
      service.getPlanner({ from: '2026-01-01', to: '2026-01-02', bay_type: '' }),
      'GET',
      `${base}/planner`,
    );
    expect(planner.params.get('from')).toBe('2026-01-01');
    expect(planner.params.has('bay_type')).toBe(false);

    expectCall(service.listBays(), 'GET', `${base}/bays`);
    expectCall(service.createBay({ code: 'MECH', name: 'Mechanic' }), 'POST', `${base}/bays`);
    expectCall(service.updateBay('b1', { name: 'x' }), 'PUT', `${base}/bays/b1`);
    const slots = expectQuery(
      service.getSlots({ date: '2026-01-01', bay_type: 'tire_change', plate: 'ZH1' }),
      'GET',
      `${base}/booking/slots`,
    );
    expect(slots.params.get('plate')).toBe('ZH1');
    expectCall(
      service.book({ plate: 'ZH1', bay_type: 'tire_change', start: '2026-01-01T09:00:00Z' }),
      'POST',
      `${base}/booking`,
    );
  });

  it('runs and configures the campaigns', () => {
    expectCall(service.getCampaignSettings(), 'GET', `${base}/campaigns/settings`);
    expectCall(
      service.saveCampaignSettings({ enabled: true }),
      'PUT',
      `${base}/campaigns/settings`,
    );
    expectQuery(service.listCampaignRuns(), 'GET', `${base}/campaigns/runs`);
    expect(
      expectCall(service.runCampaign({ dry_run: true }), 'POST', `${base}/campaigns/run`).body,
    ).toEqual({ dry_run: true });
    expectCall(service.listCampaignDispatches('r1'), 'GET', `${base}/campaigns/runs/r1/dispatches`);
  });
});
