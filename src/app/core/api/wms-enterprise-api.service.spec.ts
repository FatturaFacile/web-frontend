import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { WmsEnterpriseApiService } from './wms-enterprise-api.service';

describe('WmsEnterpriseApiService', () => {
  let service: WmsEnterpriseApiService;
  let httpTesting: HttpTestingController;
  const root = environment.apiBaseUrl;
  const base = `${root}/wms`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [WmsEnterpriseApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WmsEnterpriseApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('reads the overview of a warehouse and the map under a lens', () => {
    service.getOverview({ warehouse_id: 'w-1', days: 3 }).subscribe();
    const overview = httpTesting.expectOne((req) => req.url === `${base}/enterprise/overview`);
    expect(overview.request.params.get('warehouse_id')).toBe('w-1');
    expect(overview.request.params.get('days')).toBe('3');
    overview.flush({ data: {} });

    service.getMap('w-1', 'abc').subscribe();
    const map = httpTesting.expectOne((req) => req.url === `${base}/warehouses/w-1/map`);
    expect(map.request.params.get('metric')).toBe('abc');
    map.flush({ data: {} });
  });

  it('generates bins and patches a bin through the inventory endpoints', () => {
    service
      .generateBins('w-1', { zone_code: 'Z1', aisles: 1, racks: 1, shelves: 2, bins: 2 })
      .subscribe();
    const bulk = httpTesting.expectOne(`${root}/inventory/warehouses/w-1/locations/bulk`);
    expect(bulk.request.method).toBe('POST');
    expect(bulk.request.body).toMatchObject({ zone_code: 'Z1', shelves: 2 });
    bulk.flush({});

    service.updateBin('b-1', { is_locked: true, block_reason: 'Damaged' }).subscribe();
    const patch = httpTesting.expectOne(`${root}/inventory/bins/b-1`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ is_locked: true, block_reason: 'Damaged' });
    patch.flush({});
  });

  it('lists the load units dropping the empty filters', () => {
    service.listLoadUnits({ status: 'staged', search: '', warehouse_id: 'w-1' }).subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/load-units`);
    expect(request.request.params.get('status')).toBe('staged');
    expect(request.request.params.get('warehouse_id')).toBe('w-1');
    expect(request.request.params.has('search')).toBe(false);
    request.flush({ data: [], meta: {} });
  });

  it('runs every operation of a load unit on its own endpoint', () => {
    const cases: [() => unknown, string, string, unknown?][] = [
      [
        () => service.createLoadUnit({ warehouse_id: 'w', container_type: 'carton' }),
        'POST',
        `${base}/load-units`,
      ],
      [
        () => service.packLoadUnit('u-1', { stock_item_id: 'i', quantity: 2 }),
        'POST',
        `${base}/load-units/u-1/pack`,
        { stock_item_id: 'i', quantity: 2 },
      ],
      [
        () => service.unpackLoadUnit('u-1', { stock_item_id: 'i', quantity: 1 }),
        'POST',
        `${base}/load-units/u-1/unpack`,
      ],
      [
        () => service.nestLoadUnit('u-1', 'p-1'),
        'POST',
        `${base}/load-units/u-1/nest`,
        { target_load_unit_id: 'p-1' },
      ],
      [() => service.unnestLoadUnit('u-1'), 'POST', `${base}/load-units/u-1/unnest`],
      [
        () => service.moveLoadUnit('u-1', 'b-1', 'BAR'),
        'POST',
        `${base}/load-units/u-1/move`,
        { destination_bin_id: 'b-1', scanned_source_barcode: 'BAR' },
      ],
      [
        () => service.moveLoadUnit('u-1', 'b-1'),
        'POST',
        `${base}/load-units/u-1/move`,
        { destination_bin_id: 'b-1', scanned_source_barcode: null },
      ],
      [
        () => service.splitLoadUnit('u-1', { lines: [{ stock_item_id: 'i', quantity: 1 }] }),
        'POST',
        `${base}/load-units/u-1/split`,
      ],
      [
        () => service.mergeLoadUnit('u-1', 't-1'),
        'POST',
        `${base}/load-units/u-1/merge`,
        { target_load_unit_id: 't-1' },
      ],
      [
        () => service.sealLoadUnit('u-1', 'S-1'),
        'POST',
        `${base}/load-units/u-1/seal`,
        { seal_number: 'S-1' },
      ],
      [() => service.reopenLoadUnit('u-1'), 'POST', `${base}/load-units/u-1/reopen`],
      [
        () => service.damageLoadUnit('u-1', 'Torn'),
        'POST',
        `${base}/load-units/u-1/damage`,
        { notes: 'Torn' },
      ],
      [() => service.deleteLoadUnit('u-1'), 'DELETE', `${base}/load-units/u-1`],
      [() => service.getLoadUnitTree('u-1'), 'GET', `${base}/load-units/u-1/tree`],
    ];

    for (const [call, method, url, body] of cases) {
      (call() as { subscribe: () => void }).subscribe();
      const request = httpTesting.expectOne((req) => req.method === method && req.url === url);
      if (body !== undefined) {
        expect(request.request.body).toEqual(body);
      }
      request.flush({ data: {} });
    }
  });

  it('downloads labels as blobs and reads the putaway suggestions', () => {
    service.downloadLabel('u-1', 'pdf').subscribe();
    const label = httpTesting.expectOne((req) => req.url === `${base}/load-units/u-1/label`);
    expect(label.request.params.get('format')).toBe('pdf');
    expect(label.request.responseType).toBe('blob');
    label.flush(new Blob(['x']));

    service.getLabelPreview('u-1').subscribe();
    const preview = httpTesting.expectOne((req) => req.url === `${base}/load-units/u-1/label`);
    expect(preview.request.params.get('format')).toBe('html');
    preview.flush({ data: {} });

    service.getPutawaySuggestions('u-1', 3).subscribe();
    const suggestions = httpTesting.expectOne(
      (req) => req.url === `${base}/load-units/u-1/putaway-suggestions`,
    );
    expect(suggestions.request.params.get('limit')).toBe('3');
    suggestions.flush({ data: [], meta: {} });
  });

  it('manages carrier services', () => {
    const payload = { code: 'PP', name: 'PostPac', volumetric_divisor: 5000, currency: 'CHF' };

    service.listCarrierServices().subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/carrier-services`);
    expect(list.request.params.get('per_page')).toBe('100');
    list.flush({ data: [], meta: {} });

    service.createCarrierService({ ...payload, shipping_carrier_id: 'c-1' }).subscribe();
    expect(httpTesting.expectOne(`${base}/carrier-services`).request.method).toBe('POST');

    service.updateCarrierService('s-1', payload).subscribe();
    expect(httpTesting.expectOne(`${base}/carrier-services/s-1`).request.method).toBe('PUT');

    service.deleteCarrierService('s-1').subscribe();
    expect(httpTesting.expectOne(`${base}/carrier-services/s-1`).request.method).toBe('DELETE');

    service.listCarriers().subscribe();
    httpTesting.expectOne(`${root}/inventory/carriers`).flush({ data: [] });
  });

  it('assembles, labels, dispatches and cancels shipments', () => {
    service
      .createShipment({
        warehouse_id: 'w',
        carrier_service_id: 's',
        load_unit_ids: ['u-1'],
        recipient: { name: 'A', address: 'B', postal_code: '6900', city: 'Lugano' },
        destination_country: 'CH',
      })
      .subscribe();
    expect(httpTesting.expectOne(`${base}/shipments`).request.method).toBe('POST');

    service.downloadShipmentLabel('sh-1', 'zpl').subscribe();
    const label = httpTesting.expectOne((req) => req.url === `${base}/shipments/sh-1/label`);
    expect(label.request.params.get('format')).toBe('zpl');
    expect(label.request.responseType).toBe('blob');
    label.flush(new Blob(['^XA']));

    service.dispatchShipment('sh-1').subscribe();
    expect(httpTesting.expectOne(`${base}/shipments/sh-1/dispatch`).request.method).toBe('POST');

    service.cancelShipment('sh-1').subscribe();
    expect(httpTesting.expectOne(`${base}/shipments/sh-1/cancel`).request.method).toBe('POST');

    service.getShipment('sh-1').subscribe();
    expect(httpTesting.expectOne(`${base}/shipments/sh-1`).request.method).toBe('GET');
  });

  it('closes, prints and dispatches the manifest of a carrier', () => {
    service.closeManifest({ warehouse_id: 'w', shipping_carrier_id: 'c' }).subscribe();
    const close = httpTesting.expectOne(`${base}/manifests/close`);
    expect(close.request.body).toEqual({ warehouse_id: 'w', shipping_carrier_id: 'c' });

    service.downloadManifest('m-1').subscribe();
    const document = httpTesting.expectOne(`${base}/manifests/m-1/document`);
    expect(document.request.responseType).toBe('blob');
    document.flush(new Blob(['pdf']));

    service.dispatchManifest('m-1').subscribe();
    expect(httpTesting.expectOne(`${base}/manifests/m-1/dispatch`).request.method).toBe('POST');

    service.listManifests({ warehouse_id: 'w' }).subscribe();
    httpTesting.expectOne((req) => req.url === `${base}/manifests`).flush({ data: [], meta: {} });
  });

  it('reads balances and the ledger from the inventory endpoints', () => {
    service.listQuants({ warehouse_bin_id: 'b-1', available_only: true }).subscribe();
    const quants = httpTesting.expectOne((req) => req.url === `${root}/inventory/quants`);
    expect(quants.request.params.get('warehouse_bin_id')).toBe('b-1');
    expect(quants.request.params.get('available_only')).toBe('true');
    quants.flush({ data: [], meta: {} });

    service.listMovements({ movement_type: 'shipment' }).subscribe();
    const movements = httpTesting.expectOne((req) => req.url === `${root}/inventory/movements`);
    expect(movements.request.params.get('movement_type')).toBe('shipment');
    movements.flush({ data: [], meta: {} });
  });
});
