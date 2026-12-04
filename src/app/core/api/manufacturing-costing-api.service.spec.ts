import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ManufacturingCostingApiService } from './manufacturing-costing-api.service';

describe('ManufacturingCostingApiService', () => {
  let service: ManufacturingCostingApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/manufacturing/costing`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ManufacturingCostingApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ManufacturingCostingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the rollup versions with the filters as query parameters and without the empty ones', () => {
    service.listVersions({ fiscal_year: 2027, status: 'simulated' }).subscribe();
    const request = http.expectOne((req) => req.url === `${base}/rollup-versions`);

    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('fiscal_year')).toBe('2027');
    expect(request.request.params.get('status')).toBe('simulated');
    expect(request.request.params.has('page')).toBe(false);
    request.flush({ data: [], meta: {} });
  });

  it('creates a version with a POST and recalculates a simulated one with a PUT', () => {
    const payload = {
      code: 'STD-2027',
      name: 'Standard 2027',
      fiscal_year: 2027,
      effective_from: '2027-01-01',
      effective_to: null,
      valuation_standard: 'swiss_co_fer17' as const,
      item_ids: [],
      notes: null,
    };

    service.runRollup(payload).subscribe();
    const create = http.expectOne(`${base}/rollup-versions`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush({ data: {} });

    const { code: _code, ...recalculation } = payload;
    service.recalculateRollup('v1', recalculation).subscribe();
    const update = http.expectOne(`${base}/rollup-versions/v1`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).not.toHaveProperty('code');
    update.flush({ data: {} });
  });

  it('freezes, archives and deletes a version', () => {
    service.freezeVersion('v1').subscribe();
    const freeze = http.expectOne(`${base}/rollup-versions/v1/freeze`);
    expect(freeze.request.method).toBe('POST');
    freeze.flush({ data: {} });

    service.archiveVersion('v1').subscribe();
    const archive = http.expectOne(`${base}/rollup-versions/v1/archive`);
    expect(archive.request.method).toBe('POST');
    archive.flush({ data: {} });

    service.deleteVersion('v1').subscribe();
    const remove = http.expectOne(`${base}/rollup-versions/v1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ data: null });
  });

  it('reads the tree of a version, optionally of one root item, and its items', () => {
    service.getTree('v1').subscribe();
    const all = http.expectOne((req) => req.url === `${base}/rollup-versions/v1/tree`);
    expect(all.request.params.has('root_item_id')).toBe(false);
    all.flush({ data: [] });

    service.getTree('v1', 'item-1').subscribe();
    const root = http.expectOne((req) => req.url === `${base}/rollup-versions/v1/tree`);
    expect(root.request.params.get('root_item_id')).toBe('item-1');
    root.flush({ data: [] });

    service.listVersionItems('v1', { search: 'bike' }).subscribe();
    const items = http.expectOne((req) => req.url === `${base}/rollup-versions/v1/items`);
    expect(items.request.params.get('search')).toBe('bike');
    items.flush({ data: [], meta: {} });
  });

  it('lists the order ledgers, reads a cost sheet and the entries of an order', () => {
    service.listOrders({ status: 'wip_active', search: 'PO-1' }).subscribe();
    const list = http.expectOne((req) => req.url === `${base}/orders`);
    expect(list.request.params.get('status')).toBe('wip_active');
    expect(list.request.params.get('search')).toBe('PO-1');
    list.flush({ data: [], meta: {} });

    service.getCostSheet('o1').subscribe();
    http.expectOne(`${base}/orders/o1`).flush({ data: {} });

    service.listEntries('o1', 'labor_time').subscribe();
    const entries = http.expectOne((req) => req.url === `${base}/orders/o1/entries`);
    expect(entries.request.params.get('entry_type')).toBe('labor_time');
    entries.flush({ data: [] });

    service.listVariances('o1').subscribe();
    http.expectOne(`${base}/orders/o1/variances`).flush({ data: [] });
  });

  it('posts a manual entry and changes the valuation method of the ledger with a PATCH', () => {
    service.postEntry('o1', { entry_type: 'labor_time', amount: 120 }).subscribe();
    const post = http.expectOne(`${base}/orders/o1/entries`);
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ entry_type: 'labor_time', amount: 120 });
    post.flush({ data: {} });

    service.updateLedger('o1', 'actual_cost').subscribe();
    const patch = http.expectOne(`${base}/orders/o1/ledger`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ valuation_method: 'actual_cost' });
    patch.flush({ data: {} });

    service.updateLedger('o1', 'standard_cost', false).subscribe();
    const withGl = http.expectOne(`${base}/orders/o1/ledger`);
    expect(withGl.request.body).toEqual({ valuation_method: 'standard_cost', post_to_gl: false });
    withGl.flush({ data: {} });
  });

  it('previews and settles an order with the chosen valuation method', () => {
    service.previewSettlement('o1', { valuation_method: 'standard_cost' }).subscribe();
    const preview = http.expectOne(`${base}/orders/o1/settlement/preview`);
    expect(preview.request.method).toBe('POST');
    expect(preview.request.body).toEqual({ valuation_method: 'standard_cost' });
    preview.flush({ data: {} });

    service
      .settle('o1', { valuation_method: 'actual_cost', posting_date: '2027-03-31' })
      .subscribe();
    const settle = http.expectOne(`${base}/orders/o1/settle`);
    expect(settle.request.method).toBe('POST');
    expect(settle.request.body).toEqual({
      valuation_method: 'actual_cost',
      posting_date: '2027-03-31',
    });
    settle.flush({ data: {} });
  });

  it('maintains the co-product rules', () => {
    service.listRules('bom-1').subscribe();
    const list = http.expectOne((req) => req.url === `${base}/co-product-rules`);
    expect(list.request.params.get('bom_id')).toBe('bom-1');
    list.flush({ data: [] });

    const rule = {
      bom_id: 'bom-1',
      product_item_id: 'item-2',
      product_type: 'co_product' as const,
      allocation_method: 'fixed_percentage' as const,
      output_ratio_qty: 1,
      unit_sales_price: 0,
      further_processing_cost_unit: 0,
      selling_cost_unit: 0,
      physical_basis_unit: 0,
      fixed_percentage: 30,
      is_active: true,
    };

    service.saveRule(rule).subscribe();
    const create = http.expectOne(`${base}/co-product-rules`);
    expect(create.request.method).toBe('POST');
    create.flush({ data: {} });

    service.saveRule(rule, 'r1').subscribe();
    const update = http.expectOne(`${base}/co-product-rules/r1`);
    expect(update.request.method).toBe('PUT');
    update.flush({ data: {} });

    service.deleteRule('r1').subscribe();
    const remove = http.expectOne(`${base}/co-product-rules/r1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ data: null });
  });

  it('reads the variance and WIP reports with their filters', () => {
    service
      .getVarianceReport({ from: '2027-01-01', category: 'material', work_center_id: null })
      .subscribe();
    const variance = http.expectOne((req) => req.url === `${base}/reports/variance-analysis`);
    expect(variance.request.params.get('from')).toBe('2027-01-01');
    expect(variance.request.params.get('category')).toBe('material');
    expect(variance.request.params.has('work_center_id')).toBe(false);
    variance.flush({ data: {} });

    service.getWipValuation({ standard: 'italian_oic13_tuir', fiscal_year: 2027 }).subscribe();
    const wip = http.expectOne((req) => req.url === `${base}/reports/wip-valuation`);
    expect(wip.request.params.get('standard')).toBe('italian_oic13_tuir');
    expect(wip.request.params.get('fiscal_year')).toBe('2027');
    wip.flush({ data: {} });
  });

  it('downloads an export as a blob with the dataset and the format', () => {
    service.exportReport('wip', 'xlsx', { fiscal_year: 2027 }).subscribe();
    const request = http.expectOne((req) => req.url === `${base}/reports/export`);

    expect(request.request.responseType).toBe('blob');
    expect(request.request.params.get('dataset')).toBe('wip');
    expect(request.request.params.get('format')).toBe('xlsx');
    expect(request.request.params.get('fiscal_year')).toBe('2027');
    request.flush(new Blob(['x']));
  });
});
