import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IndustrialAccountingApiService } from './industrial-accounting-api.service';

describe('IndustrialAccountingApiService', () => {
  let service: IndustrialAccountingApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/industrial-accounting`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [IndustrialAccountingApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(IndustrialAccountingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a cost center with a POST and changes it with a PUT', () => {
    service.saveCostCenter({ code: 'P1', name: 'Press', category: 'ProductionDirect' }).subscribe();
    const create = http.expectOne(`${base}/cost-centers`);
    expect(create.request.method).toBe('POST');
    create.flush({ data: {} });

    service
      .saveCostCenter({ code: 'P1', name: 'Press', category: 'ProductionDirect' }, 'abc')
      .subscribe();
    const update = http.expectOne(`${base}/cost-centers/abc`);
    expect(update.request.method).toBe('PUT');
    update.flush({ data: {} });
  });

  it('reads and saves the driver matrix of a period and syncs the drivers', () => {
    service.getDriverMatrix(2027, 3).subscribe();
    const read = http.expectOne((req) => req.url === `${base}/driver-matrix`);
    expect(read.request.params.get('period_year')).toBe('2027');
    expect(read.request.params.get('period_month')).toBe('3');
    read.flush({ data: [] });

    service
      .saveDriverMatrix(2027, 3, [
        {
          source_cost_center_id: 'a',
          target_cost_center_id: 'b',
          driver_id: null,
          driver_quantity: 2,
          allocation_percentage: null,
        },
      ])
      .subscribe();
    const save = http.expectOne(`${base}/driver-matrix`);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body.cells).toHaveLength(1);
    save.flush({ data: [] });

    service.syncDrivers(2027, 3).subscribe();
    const sync = http.expectOne(`${base}/driver-matrix/sync`);
    expect(sync.request.body).toEqual({ period_year: 2027, period_month: 3 });
    sync.flush({ data: { synced_pools: 0 } });
  });

  it('simulates and closes a BAB run with the same request', () => {
    const request = {
      period_year: 2027,
      period_month: 1,
      accounting_standard: 'CH_BAB_FER',
      allocation_method: 'RECIPROCAL_MATRIX',
    } as const;

    service.simulate(request).subscribe();
    const simulate = http.expectOne(`${base}/allocation-runs/simulate`);
    expect(simulate.request.method).toBe('POST');
    expect(simulate.request.body.allocation_method).toBe('RECIPROCAL_MATRIX');
    simulate.flush({ data: {} });

    service.closePeriod(request).subscribe();
    http.expectOne(`${base}/allocation-runs/close`).flush({ data: {} });
  });

  it('reads the BAB sheet, the journal, the Sankey and the variances', () => {
    service.getMatrix('run-1').subscribe();
    http.expectOne(`${base}/allocation-runs/run-1/matrix`).flush({ data: {} });

    service.getJournal('run-1').subscribe();
    http.expectOne(`${base}/allocation-runs/run-1/journal`).flush({ data: [] });

    service.getSankey({ period_year: 2027, period_month: 1 }).subscribe();
    const sankey = http.expectOne((req) => req.url === `${base}/cost-flows`);
    expect(sankey.request.params.get('period_month')).toBe('1');
    sankey.flush({ data: {} });

    service.getVariances({ run_id: 'run-1' }).subscribe();
    const variances = http.expectOne((req) => req.url === `${base}/variances`);
    expect(variances.request.params.get('run_id')).toBe('run-1');
    variances.flush({ data: {} });
  });

  it('computes the ABC cost, saves pools and reads the contribution margins', () => {
    service.computeAbc('IT_OIC13', [{ quantity: 10 }], false).subscribe();
    const compute = http.expectOne(`${base}/abc/calculations/compute`);
    expect(compute.request.body).toEqual({
      accounting_standard: 'IT_OIC13',
      items: [{ quantity: 10 }],
      persist: false,
    });
    compute.flush({ data: [] });

    service.savePool({ code: 'SETUP', name: 'Set-ups' }).subscribe();
    expect(http.expectOne(`${base}/abc/pools`).request.method).toBe('POST');

    service.savePool({ name: 'Set-ups' }, 'p1').subscribe();
    expect(http.expectOne(`${base}/abc/pools/p1`).request.method).toBe('PUT');

    service.deletePool('p1').subscribe();
    expect(http.expectOne(`${base}/abc/pools/p1`).request.method).toBe('DELETE');

    service.getContributionMargin('family', { from: '2027-01-01' }).subscribe();
    const margins = http.expectOne((req) => req.url === `${base}/abc/contribution-margin`);
    expect(margins.request.params.get('group_by')).toBe('family');
    expect(margins.request.params.get('from')).toBe('2027-01-01');
    margins.flush({ data: [] });
  });

  it('generates the valuation and downloads the export as a blob', () => {
    service
      .generateValuation(2027, 12, 'IT_OIC13', [{ item_type: 'FINISHED_GOOD', quantity: 1 }])
      .subscribe();
    const generate = http.expectOne(`${base}/wip-valuations/generate`);
    expect(generate.request.body.period_month).toBe(12);
    generate.flush({ data: [] });

    service.exportValuation(2027, 12, 'CH_BAB_FER', 'pdf').subscribe();
    const download = http.expectOne((req) => req.url === `${base}/wip-valuations/export`);
    expect(download.request.responseType).toBe('blob');
    expect(download.request.params.get('format')).toBe('pdf');
    expect(download.request.params.get('accounting_standard')).toBe('CH_BAB_FER');
    download.flush(new Blob(['x']));
  });
});
