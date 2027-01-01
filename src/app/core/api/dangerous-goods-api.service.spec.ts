import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DangerousGoodsApiService } from './dangerous-goods-api.service';

describe('DangerousGoodsApiService', () => {
  let service: DangerousGoodsApiService;
  let httpTesting: HttpTestingController;
  const base = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [DangerousGoodsApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(DangerousGoodsApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const cases: [string, string, string, () => Observable<unknown>][] = [
    [
      'listCatalog',
      'GET',
      'adr/un-catalog',
      () => service.listCatalog({ q: '1263', hazard_class: '3' }),
    ],
    [
      'createCatalogEntry',
      'POST',
      'adr/un-catalog',
      () => service.saveCatalogEntry({ un_number: '3077' }, null),
    ],
    [
      'updateCatalogEntry',
      'PUT',
      'adr/un-catalog/e1',
      () => service.saveCatalogEntry({ transport_category: 2 }, 'e1'),
    ],
    ['deleteCatalogEntry', 'DELETE', 'adr/un-catalog/e1', () => service.deleteCatalogEntry('e1')],
    [
      'listMixedLoadingRules',
      'GET',
      'adr/mixed-loading-rules',
      () => service.listMixedLoadingRules(),
    ],
    ['getProfile', 'GET', 'products/p1/dangerous-profile', () => service.getProfile('p1')],
    [
      'saveProfile',
      'PUT',
      'products/p1/dangerous-profile',
      () => service.saveProfile('p1', { is_dangerous_good: true }),
    ],
    ['listRevisions', 'GET', 'products/p1/sds-revisions', () => service.listRevisions('p1')],
    ['getAudience', 'GET', 'sds-revisions/r1/audience', () => service.getAudience('r1')],
    ['publishRevision', 'POST', 'sds-revisions/r1/publish', () => service.publishRevision('r1')],
    [
      'listDeliveries',
      'GET',
      'sds-deliveries',
      () => service.listDeliveries({ status: 'sent', trigger: 'manual_resend' }),
    ],
    [
      'manualSend',
      'POST',
      'sds-deliveries/manual-send',
      () => service.manualSend({ customer_id: 'c1', product_id: 'p1' }),
    ],
    [
      'exportDeliveries',
      'GET',
      'sds-deliveries/export',
      () => service.exportDeliveries({ status: 'sent' }, 'csv'),
    ],
    [
      'simulate',
      'POST',
      'adr/calculate-simulation',
      () => service.simulate({ items: [{ product_id: 'p1', quantity: 2, unit: 'PZ' }] }),
    ],
    [
      'getDeliveryNoteSummary',
      'GET',
      'ddt/n1/adr-summary',
      () => service.getDeliveryNoteSummary('n1', 'de'),
    ],
    [
      'assignTransport',
      'PUT',
      'ddt/n1/adr-assignment',
      () => service.assignTransport('n1', 'd1', 'v1'),
    ],
    [
      'downloadInstructions',
      'GET',
      'ddt/n1/adr-instructions-pdf',
      () => service.downloadInstructions('n1', 'fr'),
    ],
    ['listDrivers', 'GET', 'adr/drivers', () => service.listDrivers()],
    [
      'createDriver',
      'POST',
      'adr/drivers',
      () => service.saveDriver({ driver_name: 'Mario' }, null),
    ],
    [
      'updateDriver',
      'PUT',
      'adr/drivers/d1',
      () => service.saveDriver({ driver_name: 'Mario' }, 'd1'),
    ],
    ['deleteDriver', 'DELETE', 'adr/drivers/d1', () => service.deleteDriver('d1')],
    ['listVehicles', 'GET', 'adr/vehicles', () => service.listVehicles()],
    [
      'createVehicle',
      'POST',
      'adr/vehicles',
      () => service.saveVehicle({ license_plate: 'AB123CD' }, null),
    ],
    [
      'updateVehicle',
      'PUT',
      'adr/vehicles/v1',
      () => service.saveVehicle({ has_orange_plates: true }, 'v1'),
    ],
    ['deleteVehicle', 'DELETE', 'adr/vehicles/v1', () => service.deleteVehicle('v1')],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();
    const request = httpTesting.expectOne((candidate) => candidate.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush(
      request.request.responseType === 'blob'
        ? new Blob()
        : { success: true, message: 'ok', data: null },
    );
  });

  it('sends the filters of the catalogue and the ledger as query parameters and drops the empty ones', () => {
    service.listCatalog({ q: '1263', hazard_class: '3', packing_group: '' }).subscribe();
    const catalog = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/adr/un-catalog`,
    );
    expect(catalog.request.params.get('q')).toBe('1263');
    expect(catalog.request.params.get('hazard_class')).toBe('3');
    expect(catalog.request.params.has('packing_group')).toBe(false);
    catalog.flush({ success: true, message: 'ok', data: [] });

    service.listDeliveries({ customer_id: 'c1', from: '2026-01-01', status: '' }).subscribe();
    const ledger = httpTesting.expectOne((candidate) => candidate.url === `${base}/sds-deliveries`);
    expect(ledger.request.params.get('customer_id')).toBe('c1');
    expect(ledger.request.params.get('from')).toBe('2026-01-01');
    expect(ledger.request.params.has('status')).toBe(false);
    ledger.flush({ success: true, message: 'ok', data: [] });
  });

  it('exports the ledger with the format and the filters, as a blob', () => {
    service.exportDeliveries({ product_id: 'p1' }, 'pdf').subscribe();
    const request = httpTesting.expectOne(
      (candidate) => candidate.url === `${base}/sds-deliveries/export`,
    );
    expect(request.request.params.get('format')).toBe('pdf');
    expect(request.request.params.get('product_id')).toBe('p1');
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['x']));
  });

  it('uploads a safety data sheet as multipart form data with the flags and without the empty optional fields', () => {
    const file = new File(['%PDF'], 'sheet.pdf', { type: 'application/pdf' });

    service
      .uploadRevision('p1', file, {
        language: 'de',
        version_number: null,
        revision_date: '2026-10-01',
        effective_date: null,
        reach_compliant: true,
        opchim_compliant: false,
        is_extended_sds: true,
        change_summary: 'New H statements',
      })
      .subscribe();

    const request = httpTesting.expectOne(`${base}/products/p1/sds-revisions`);
    const body = request.request.body as FormData;

    expect(request.request.method).toBe('POST');
    expect(body).toBeInstanceOf(FormData);
    expect((body.get('file') as File).name).toBe('sheet.pdf');
    expect(body.get('language')).toBe('de');
    expect(body.get('reach_compliant')).toBe('1');
    expect(body.get('opchim_compliant')).toBe('0');
    expect(body.get('is_extended_sds')).toBe('1');
    expect(body.get('change_summary')).toBe('New H statements');
    expect(body.has('version_number')).toBe(false);
    expect(body.has('effective_date')).toBe(false);
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('confirms the publication of a revision in the body', () => {
    service.publishRevision('r1').subscribe();
    const request = httpTesting.expectOne(`${base}/sds-revisions/r1/publish`);
    expect(request.request.body).toEqual({ confirm: true });
    request.flush({ success: true, message: 'ok', data: null });
  });

  it('sends the driver and the vehicle of the assignment, null when cleared', () => {
    service.assignTransport('n1', null, 'v1').subscribe();
    const request = httpTesting.expectOne(`${base}/ddt/n1/adr-assignment`);
    expect(request.request.body).toEqual({ driver_certificate_id: null, vehicle_profile_id: 'v1' });
    request.flush({ success: true, message: 'ok', data: null });
  });
});
