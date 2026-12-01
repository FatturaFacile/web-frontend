import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { SupplierCatalogApiService } from './supplier-catalog-api.service';

describe('SupplierCatalogApiService', () => {
  let service: SupplierCatalogApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/supplier-catalog`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SupplierCatalogApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SupplierCatalogApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('reads the catalogs and lists the imports with their filters', () => {
    service.getCatalogs().subscribe();
    httpTesting.expectOne(`${base}/catalogs`).flush({ data: {} });

    service.listImports({ status: 'parsing', supplier_id: 'sup-1', page: 2 }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/imports`);
    expect(list.request.params.get('status')).toBe('parsing');
    expect(list.request.params.get('supplier_id')).toBe('sup-1');
    expect(list.request.params.get('page')).toBe('2');
    list.flush({ data: [] });

    service.getImport('imp-1').subscribe();
    httpTesting.expectOne(`${base}/imports/imp-1`).flush({ data: {} });
    service.deleteImport('imp-1').subscribe();
    expect(httpTesting.expectOne(`${base}/imports/imp-1`).request.method).toBe('DELETE');
  });

  it('uploads a price list as multipart with the mapping and options as JSON text', () => {
    const file = new File(['<BMECAT/>'], 'catalog.xml', { type: 'text/xml' });

    service
      .uploadImport({
        file,
        supplier_id: 'sup-1',
        format: 'bmecat_2005',
        currency: 'CHF',
        diff_threshold: 7.5,
        mapping: { columns: { list_price: 'Preis' } },
        options: { charset: 'CP850' },
      })
      .subscribe();

    const request = httpTesting.expectOne(`${base}/imports`);
    const body = request.request.body as FormData;
    expect(request.request.method).toBe('POST');
    expect(body.get('supplier_id')).toBe('sup-1');
    expect(body.get('format')).toBe('bmecat_2005');
    expect(body.get('currency')).toBe('CHF');
    expect(body.get('diff_threshold')).toBe('7.5');
    expect(body.get('mapping')).toBe('{"columns":{"list_price":"Preis"}}');
    expect(body.get('options')).toBe('{"charset":"CP850"}');
    expect(body.get('file')).toBeInstanceOf(File);
    request.flush({ data: {} });
  });

  it('leaves the optional upload fields out when they are not set', () => {
    const file = new File(['x'], 'list.csv');
    service
      .uploadImport({ file, supplier_id: 's', format: 'auto', currency: null, diff_threshold: 5, mapping: null, options: null })
      .subscribe();

    const body = httpTesting.expectOne(`${base}/imports`).request.body as FormData;
    expect(body.has('currency')).toBe(false);
    expect(body.has('mapping')).toBe(false);
    expect(body.has('options')).toBe(false);
  });

  it('uploads a METEL discount family file', () => {
    service.importMetelDiscounts('sup-1', new File(['x'], 'sconti.txt')).subscribe();
    const request = httpTesting.expectOne(`${base}/discount-matrices/import-metel`);
    expect((request.request.body as FormData).get('supplier_id')).toBe('sup-1');
  });

  it('searches the catalogue with an array supplier filter and reads facets and details', () => {
    service
      .searchItems({ q: 'cavo', supplier_id: ['a', 'b'], etim_class: 'EC000001', promoted: false, price_max: 10 })
      .subscribe();
    const search = httpTesting.expectOne((req) => req.url === `${base}/items`);
    expect(search.request.params.get('q')).toBe('cavo');
    expect(search.request.params.getAll('supplier_id[]')).toEqual(['a', 'b']);
    expect(search.request.params.get('etim_class')).toBe('EC000001');
    expect(search.request.params.get('promoted')).toBe('false');
    expect(search.request.params.get('price_max')).toBe('10');
    search.flush({ data: [] });

    service.getFacets({ q: 'cavo' }).subscribe();
    expect(httpTesting.expectOne((req) => req.url === `${base}/items/facets`).request.params.get('q')).toBe('cavo');

    service.getItem('it-1').subscribe();
    httpTesting.expectOne(`${base}/items/it-1`).flush({ data: {} });
  });

  it('promotes an article', () => {
    service.promoteItem('it-1', { markup_percent: 25 }).subscribe();
    const request = httpTesting.expectOne(`${base}/items/it-1/promote`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ markup_percent: 25 });
  });

  it('creates, changes and deletes a discount rule', () => {
    const payload = {
      supplier_id: 'sup-1',
      rule_type: 'family' as const,
      code: 'ABB:F1',
      description: null,
      discount_1: 40,
      discount_2: 10,
      discount_3: 0,
      net_override_price: null,
      multiplier_override: null,
      valid_from: null,
      valid_until: null,
      is_active: true,
    };

    service.listDiscountRules({ supplier_id: 'sup-1', rule_type: 'family' }).subscribe();
    httpTesting.expectOne((req) => req.url === `${base}/discount-matrices`).flush({ data: [] });

    service.saveDiscountRule(payload).subscribe();
    expect(httpTesting.expectOne(`${base}/discount-matrices`).request.method).toBe('POST');

    service.saveDiscountRule(payload, 'r-1').subscribe();
    expect(httpTesting.expectOne(`${base}/discount-matrices/r-1`).request.method).toBe('PUT');

    service.deleteDiscountRule('r-1').subscribe();
    expect(httpTesting.expectOne(`${base}/discount-matrices/r-1`).request.method).toBe('DELETE');
  });

  it('evaluates a comparison and creates the purchase orders', () => {
    service.evaluate({ lines: [{ ean_gtin: '4006381333931', quantity: 5 }] }).subscribe();
    const evaluate = httpTesting.expectOne(`${base}/price-comparison/evaluate`);
    expect(evaluate.request.body.lines[0].quantity).toBe(5);

    service.createPurchaseOrders([{ item_id: 'it-1', quantity: 3 }]).subscribe();
    const orders = httpTesting.expectOne(`${base}/price-comparison/create-purchase-orders`);
    expect(orders.request.body).toEqual({ allocations: [{ item_id: 'it-1', quantity: 3 }] });
  });

  it('reads the price diff reports and recalculates the margins', () => {
    service.listDiffs({ only_alerts: true }).subscribe();
    expect(httpTesting.expectOne((req) => req.url === `${base}/price-diffs`).request.params.get('only_alerts')).toBe('true');

    service.getDiff('rep-1', { promoted: true, min_delta: 5 }).subscribe();
    const detail = httpTesting.expectOne((req) => req.url === `${base}/price-diffs/rep-1`);
    expect(detail.request.params.get('promoted')).toBe('true');
    expect(detail.request.params.get('min_delta')).toBe('5');

    service.recalculateMargins('rep-1', { item_ids: ['a'], mode: 'margin', update_draft_quotes: true }).subscribe();
    const recalculation = httpTesting.expectOne(`${base}/price-diffs/rep-1/recalculate-margins`);
    expect(recalculation.request.body).toEqual({ item_ids: ['a'], mode: 'margin', update_draft_quotes: true });
  });
});
