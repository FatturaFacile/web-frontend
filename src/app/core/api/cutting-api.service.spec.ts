import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { CuttingApiService } from './cutting-api.service';

describe('CuttingApiService', () => {
  let service: CuttingApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/manufacturing`;
  const wms = `${environment.apiBaseUrl}/wms/reusable-remnants`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CuttingApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CuttingApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('lists jobs with the filters and reads the dictionary', () => {
    service
      .listJobs({ status: 'Solved', optimization_type: '1D_Linear', search: 'win' })
      .subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/cutting-jobs`);
    expect(list.request.params.get('status')).toBe('Solved');
    expect(list.request.params.get('optimization_type')).toBe('1D_Linear');
    expect(list.request.params.get('search')).toBe('win');
    list.flush({ data: [] });

    service.getDictionary().subscribe();
    httpTesting.expectOne(`${base}/cutting-dictionary`).flush({ data: {} });
  });

  it('creates, changes, cancels and deletes a job', () => {
    const payload = {
      name: 'Frames',
      material: 'Aluminium',
      optimization_type: '1D_Linear' as const,
    };

    service.saveJob(payload).subscribe();
    const create = httpTesting.expectOne(`${base}/cutting-jobs`);
    expect(create.request.method).toBe('POST');
    create.flush({ data: {} });

    service.saveJob(payload, 'j1').subscribe();
    const update = httpTesting.expectOne(`${base}/cutting-jobs/j1`);
    expect(update.request.method).toBe('PUT');
    update.flush({ data: {} });

    service.cancelJob('j1').subscribe();
    expect(httpTesting.expectOne(`${base}/cutting-jobs/j1/cancel`).request.method).toBe('POST');
    httpTesting.match(`${base}/cutting-jobs/j1/cancel`);

    service.deleteJob('j1').subscribe();
    expect(httpTesting.expectOne(`${base}/cutting-jobs/j1`).request.method).toBe('DELETE');
  });

  it('adds, imports, changes and deletes demand items', () => {
    service.addItems('j1', [{ quantity: 2, length_mm: 1000 }]).subscribe();
    const add = httpTesting.expectOne(`${base}/cutting-jobs/j1/demand-items`);
    expect(add.request.body).toEqual({ items: [{ quantity: 2, length_mm: 1000 }] });
    add.flush({ data: [] });

    service
      .importSources('j1', [{ type: 'Quote', id: 'q1', lines: [{ quantity: 1, length_mm: 500 }] }])
      .subscribe();
    const imported = httpTesting.expectOne(`${base}/cutting-jobs/j1/demand-items/import`);
    expect(imported.request.body.sources[0].type).toBe('Quote');
    imported.flush({ data: [] });

    service.updateItem('j1', 'i1', { quantity: 3 }).subscribe();
    expect(httpTesting.expectOne(`${base}/cutting-jobs/j1/demand-items/i1`).request.method).toBe(
      'PUT',
    );

    service.deleteItem('j1', 'i1').subscribe();
    const del = httpTesting
      .match(`${base}/cutting-jobs/j1/demand-items/i1`)
      .find((req) => req.request.method === 'DELETE');
    expect(del).toBeDefined();
  });

  it('solves, reads the patterns and executes a whole pattern or one cut', () => {
    service.solve('j1', { simulate: true, seed: 5 }).subscribe();
    const solve = httpTesting.expectOne(`${base}/cutting-jobs/j1/solve`);
    expect(solve.request.body).toEqual({ simulate: true, seed: 5 });
    solve.flush({ data: {} });

    service.listPatterns('j1').subscribe();
    httpTesting.expectOne(`${base}/cutting-jobs/j1/patterns`).flush({ data: [] });

    service.confirmPattern('j1', 'p1', { location: 'RACK-A1' }).subscribe();
    const confirm = httpTesting.expectOne(`${base}/cutting-jobs/j1/patterns/p1/confirm`);
    expect(confirm.request.body).toEqual({ location: 'RACK-A1' });
    confirm.flush({ data: {} });

    service.confirmStep('j1', 'p1', 3).subscribe();
    expect(
      httpTesting.expectOne(`${base}/cutting-jobs/j1/patterns/p1/steps/3/confirm`).request.method,
    ).toBe('POST');
  });

  it('downloads every export format as a blob', () => {
    const routes: [Parameters<CuttingApiService['exportJob']>[1], string][] = [
      ['csv', 'export/csv'],
      ['xml', 'export/xml'],
      ['dxf', 'export/dxf'],
      ['gcode', 'export/gcode'],
      ['labels', 'labels/pdf'],
    ];

    for (const [format, path] of routes) {
      service.exportJob('j1', format).subscribe();
      const request = httpTesting.expectOne(`${base}/cutting-jobs/j1/${path}`);
      expect(request.request.responseType).toBe('blob');
      request.flush(new Blob(['x']));
    }
  });

  it('manages the stock profiles and the WMS remnants', () => {
    service.listProfiles({ kind: 'SHEET', active: true }).subscribe();
    const profiles = httpTesting.expectOne((req) => req.url === `${base}/cutting-stock-profiles`);
    expect(profiles.request.params.get('kind')).toBe('SHEET');
    expect(profiles.request.params.get('active')).toBe('true');
    profiles.flush({ data: [] });

    service
      .saveProfile({ code: 'A', name: 'A', kind: 'LINEAR', material: 'Alu', length_mm: 6000 })
      .subscribe();
    expect(httpTesting.expectOne(`${base}/cutting-stock-profiles`).request.method).toBe('POST');

    service.listRemnants({ status: 'Available', min_length: 800 }).subscribe();
    const remnants = httpTesting.expectOne((req) => req.url === wms);
    expect(remnants.request.params.get('min_length')).toBe('800');
    remnants.flush({ data: [] });

    service.saveDefectZones('r1', [{ x: 1, y: 2, width: 3, height: 4, type: 'knot' }]).subscribe();
    const zones = httpTesting.expectOne(`${wms}/r1/defect-zones`);
    expect(zones.request.method).toBe('PUT');
    expect(zones.request.body.zones).toHaveLength(1);
    zones.flush({ data: {} });
  });
});
