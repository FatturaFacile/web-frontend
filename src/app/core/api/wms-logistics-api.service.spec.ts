import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WmsLogisticsApiService } from './wms-logistics-api.service';

describe('WmsLogisticsApiService', () => {
  let service: WmsLogisticsApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(WmsLogisticsApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('creates a carton type with a POST and changes it with a PUT', () => {
    service.saveCartonType({ code: 'BOX-X' }).subscribe();
    const created = httpMock.expectOne((req) => req.url.endsWith('/wms/packing/carton-types'));
    expect(created.request.method).toBe('POST');
    created.flush({ data: {} });

    service.saveCartonType({ name: 'Renamed' }, 'carton-1').subscribe();
    const updated = httpMock.expectOne((req) => req.url.endsWith('/wms/packing/carton-types/carton-1'));
    expect(updated.request.method).toBe('PUT');
    updated.flush({ data: {} });
  });

  it('lists the item profiles with the flag the API reads and drops the empty filters', () => {
    service.listItemProfiles({ search: '', missing: true }).subscribe();
    const request = httpMock.expectOne((req) => req.url.endsWith('/wms/packing/item-profiles'));
    expect(request.request.params.get('missing')).toBe('1');
    expect(request.request.params.has('search')).toBe(false);
    request.flush({ data: [] });
  });

  it('previews the cartonization of a session by default and creates the parcels on request', () => {
    service.cartonize('session-1', {}).subscribe();
    const preview = httpMock.expectOne((req) => req.url.endsWith('/wms/packing/sessions/session-1/cartonize'));
    expect(preview.request.method).toBe('POST');
    expect(preview.request.body).toEqual({});
    preview.flush({ data: {} });

    service.cartonize('session-1', { apply: true, replace_open: true }).subscribe();
    const apply = httpMock.expectOne((req) => req.url.endsWith('/wms/packing/sessions/session-1/cartonize'));
    expect(apply.request.body).toEqual({ apply: true, replace_open: true });
    apply.flush({ data: {} });
  });

  it('plans, builds and dissolves pallets under pallet-builds', () => {
    service.planPallets({ warehouse_id: 'wh-1' }).subscribe();
    httpMock.expectOne((req) => req.url.endsWith('/wms/pallet-builds/plan')).flush({ data: {} });

    service.buildPallets({ warehouse_id: 'wh-1', carrier: 'DHL' }).subscribe();
    const build = httpMock.expectOne((req) => req.url.endsWith('/wms/pallet-builds') && req.method === 'POST');
    expect(build.request.body).toEqual({ warehouse_id: 'wh-1', carrier: 'DHL' });
    build.flush({ data: [] });

    service.dissolvePalletBuild('build-1').subscribe();
    httpMock.expectOne((req) => req.url.endsWith('/wms/pallet-builds/build-1/dissolve')).flush({ data: {} });
  });
});
