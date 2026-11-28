import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EyewearApiService } from './eyewear-api.service';

describe('EyewearApiService', () => {
  let service: EyewearApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/eyewear`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [EyewearApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EyewearApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const model = {
    code: 'AUR-01',
    name: 'Aurora',
    brand: 'Demo',
    regulatory_class: 'MEDICAL_DEVICE_CLASS_I_MDR' as const,
    material: 'CELLULOSE_ACETATE' as const,
  };
  const lot = {
    model_id: 'm1',
    colorway_id: 'c1',
    caliber_id: 'k1',
    quantity: 100,
  };

  const cases: [string, string, string, () => Observable<unknown>, boolean][] = [
    ['getStats', 'GET', 'dashboard/stats', () => service.getStats(), false],
    ['getReference', 'GET', 'reference', () => service.getReference(), false],
    ['getWorkInProgress', 'GET', 'work-in-progress', () => service.getWorkInProgress(), false],
    ['listModels', 'GET', 'models', () => service.listModels({ search: 'aur' }), false],
    ['getModel', 'GET', 'models/m1', () => service.getModel('m1'), false],
    ['createModel', 'POST', 'models', () => service.saveModel(model), false],
    ['updateModel', 'PUT', 'models/m1', () => service.saveModel(model, 'm1'), false],
    ['deleteModel', 'DELETE', 'models/m1', () => service.deleteModel('m1'), false],
    [
      'addCaliber',
      'POST',
      'models/m1/calibers',
      () => service.addCaliber('m1', { label: '52□18-145' }),
      false,
    ],
    ['deleteCaliber', 'DELETE', 'calibers/k1', () => service.deleteCaliber('k1'), false],
    [
      'createColorway',
      'POST',
      'models/m1/colorways',
      () => service.saveColorway({ code: 'C01', name: 'Black' }, 'm1'),
      false,
    ],
    [
      'updateColorway',
      'PUT',
      'colorways/c1',
      () => service.saveColorway({ code: 'C01', name: 'Black' }, 'm1', 'c1'),
      false,
    ],
    ['deleteColorway', 'DELETE', 'colorways/c1', () => service.deleteColorway('c1'), false],
    ['listVariants', 'GET', 'variants', () => service.listVariants({ model_id: 'm1' }), false],
    [
      'generateVariants',
      'POST',
      'models/m1/variants/generate',
      () => service.generateVariants('m1', { lens_types: ['DEMO_LENS'] }),
      false,
    ],
    [
      'laserPreview',
      'POST',
      'models/m1/laser-preview',
      () => service.laserPreview('m1', { colorway_id: 'c1', caliber_id: 'k1' }),
      false,
    ],
    [
      'updateVariant',
      'PUT',
      'variants/v1',
      () => service.updateVariant('v1', { stock_on_hand: 4 }),
      false,
    ],
    ['listBomRules', 'GET', 'models/m1/bom-rules', () => service.listBomRules('m1'), false],
    ['getBomMatrix', 'GET', 'models/m1/bom-matrix', () => service.getBomMatrix('m1'), false],
    [
      'createBomRule',
      'POST',
      'models/m1/bom-rules',
      () =>
        service.saveBomRule(
          { component_type: 'HINGE', component_code: 'H1', quantity_per_unit: 2 },
          'm1',
        ),
      false,
    ],
    [
      'updateBomRule',
      'PUT',
      'bom-rules/r1',
      () =>
        service.saveBomRule(
          { component_type: 'HINGE', component_code: 'H1', quantity_per_unit: 2 },
          'm1',
          'r1',
        ),
      false,
    ],
    ['deleteBomRule', 'DELETE', 'bom-rules/r1', () => service.deleteBomRule('r1'), false],
    ['listLots', 'GET', 'lots', () => service.listLots({ status: 'IN_PRODUCTION' }), false],
    ['getLot', 'GET', 'lots/l1', () => service.getLot('l1'), false],
    ['explodeLot', 'POST', 'lots/explode', () => service.explodeLot(lot), false],
    ['launchLot', 'POST', 'lots', () => service.launchLot(lot), false],
    [
      'transferStage',
      'POST',
      'lots/l1/transfer',
      () => service.transferStage('l1', { stage_id: 's1', quantity_out: 90 }),
      false,
    ],
    [
      'downloadLaserJob',
      'GET',
      'lots/l1/laser-export',
      () => service.downloadLaserJob('l1', 'CSV'),
      true,
    ],
    ['downloadDdt', 'GET', 'transfers/t1/ddt', () => service.downloadDdt('t1'), true],
    ['listBags', 'GET', 'sample-bags', () => service.listBags({ campaign: 'MIDO' }), false],
    ['getBag', 'GET', 'sample-bags/b1', () => service.getBag('b1'), false],
    [
      'assignBag',
      'POST',
      'sample-bags',
      () =>
        service.assignBag({
          agent_name: 'Luca',
          campaign: 'MIDO',
          campaign_year: 2028,
          items: [{ variant_id: 'v1' }],
        }),
      false,
    ],
    [
      'reconcileBag',
      'POST',
      'sample-bags/b1/reconcile',
      () => service.reconcileBag('b1', { close: true }),
      false,
    ],
    ['getCatalog', 'GET', 'trade-fair/catalog', () => service.getCatalog({ search: 'aur' }), false],
    ['lookupBarcode', 'GET', 'trade-fair/lookup', () => service.lookupBarcode('HT00000001'), false],
    [
      'previewOrder',
      'POST',
      'trade-fair/preview',
      () => service.previewOrder([{ barcode: 'HT00000001', quantity: 2 }]),
      false,
    ],
    ['listOrders', 'GET', 'trade-fair/orders', () => service.listOrders(), false],
    [
      'submitOrder',
      'POST',
      'trade-fair/orders',
      () => service.submitOrder({ lines: [{ variant_id: 'v1', quantity: 1 }] }),
      false,
    ],
    ['listPopRules', 'GET', 'pop-rules', () => service.listPopRules(), false],
    [
      'createPopRule',
      'POST',
      'pop-rules',
      () => service.savePopRule({ code: 'X', display_type: 'COUVETTE' }),
      false,
    ],
    [
      'updatePopRule',
      'PUT',
      'pop-rules/p1',
      () => service.savePopRule({ code: 'X', display_type: 'COUVETTE' }, 'p1'),
      false,
    ],
    ['deletePopRule', 'DELETE', 'pop-rules/p1', () => service.deletePopRule('p1'), false],
    ['listCompliance', 'GET', 'compliance', () => service.listCompliance(), false],
    ['getCompliance', 'GET', 'compliance/d1', () => service.getCompliance('d1'), false],
    [
      'generateCompliance',
      'POST',
      'compliance/generate',
      () => service.generateCompliance({ model_id: 'm1' }),
      false,
    ],
    [
      'downloadDeclaration',
      'GET',
      'compliance/d1/declaration',
      () => service.downloadDeclaration('d1', 'it'),
      true,
    ],
    [
      'downloadUdiLabels',
      'GET',
      'compliance/d1/udi-labels',
      () => service.downloadUdiLabels('d1'),
      true,
    ],
    [
      'downloadLeaflet',
      'GET',
      'compliance/d1/leaflet',
      () => service.downloadLeaflet('d1', 'de'),
      true,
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
    service.listLots({ status: 'IN_PRODUCTION', search: '', model_id: 'm1' }).subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/lots`);
    expect(request.request.params.get('status')).toBe('IN_PRODUCTION');
    expect(request.request.params.get('model_id')).toBe('m1');
    expect(request.request.params.has('search')).toBe(false);
    request.flush({});
  });

  it('asks for the laser job in the requested format', () => {
    service.downloadLaserJob('l1', 'XML').subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/lots/l1/laser-export`);
    expect(request.request.params.get('format')).toBe('XML');
    request.flush(new Blob(['x']));
  });

  it('sends the lines of the preview in the body', () => {
    service.previewOrder([{ variant_id: 'v1', quantity: 3 }]).subscribe();

    const request = httpTesting.expectOne(`${base}/trade-fair/preview`);
    expect(request.request.body).toEqual({ lines: [{ variant_id: 'v1', quantity: 3 }] });
    request.flush({});
  });
});
