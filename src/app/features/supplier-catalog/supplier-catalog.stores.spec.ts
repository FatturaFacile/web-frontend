import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ProcurementApiService,
  SupCatalogs,
  SupDiffItem,
  SupDiffReport,
  SupDiscountRule,
  SupImport,
  SupItem,
  SupItemDetail,
  SupMaterialLine,
  SupplierCatalogApiService,
} from '@core';
import {
  SupplierCatalogComparisonStore,
  SupplierCatalogDiscountStore,
  SupplierCatalogExplorerStore,
  SupplierCatalogImportsStore,
  SupplierCatalogLookupStore,
  SupplierCatalogPriceDiffStore,
} from './supplier-catalog.stores';

const apiError = (code: string, detail = 'Refused') =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code, detail } }));

const makeItem = (id: string): SupItem =>
  ({ id, sku: `SKU-${id}`, is_promoted: false, promoted_product_id: null }) as unknown as SupItem;

const makeImport = (id: string, status = 'parsing'): SupImport =>
  ({ id, status } as unknown as SupImport);

const makeRule = (id: string): SupDiscountRule =>
  ({ id, discount_percent: 10 }) as unknown as SupDiscountRule;

describe('supplier-catalog.stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let procurement: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getCatalogs: vi.fn(() => of({ data: { currencies: ['EUR', 'CHF'] } as unknown as SupCatalogs })),
      searchItems: vi.fn(() => of({ data: [makeItem('i1')], meta: { total: 1 } })),
      getFacets: vi.fn(() => of({ data: { etim_classes: ['EC001'], merchandise_groups: [], suppliers: [] } })),
      getItem: vi.fn((id: string) => of({ data: { ...makeItem(id), description: 'Detail' } as unknown as SupItemDetail })),
      promoteItem: vi.fn(() => of({ data: { product_id: 'prod-9' } })),
      listImports: vi.fn(() => of({ data: [makeImport('imp1', 'parsing')], meta: { total: 1 } })),
      uploadImport: vi.fn(() => of({ data: makeImport('imp2', 'pending') })),
      getImport: vi.fn((id: string) => of({ data: makeImport(id, 'completed') })),
      deleteImport: vi.fn(() => of({ data: null })),
      listDiscountRules: vi.fn(() => of({ data: [makeRule('r1')], meta: { total: 1 } })),
      saveDiscountRule: vi.fn((_payload: unknown, id: string | null) => of({ data: makeRule(id ?? 'r2') })),
      deleteDiscountRule: vi.fn(() => of({ data: null })),
      importMetelDiscounts: vi.fn(() => of({ data: makeImport('imp-m', 'completed') })),
      evaluate: vi.fn(() => of({ data: { strategies: [] } })),
      createPurchaseOrders: vi.fn(() => of({ data: { purchase_orders: [{ id: 'po1' }] } })),
      listDiffs: vi.fn(() => of({ data: [{ id: 'd1' } as unknown as SupDiffReport], meta: { total: 1 } })),
      getDiff: vi.fn((id: string) =>
        of({ data: { report: { id } as unknown as SupDiffReport, items: [{ id: 'di1' } as unknown as SupDiffItem] }, meta: { total: 1 } }),
      ),
      recalculateMargins: vi.fn(() => of({ data: { updated: 3 } })),
    };

    procurement = {
      getSuppliers: vi.fn(() => of({ data: [{ id: 'sup-1', company_name: 'Acme' }] })),
    };

    TestBed.configureTestingModule({
      providers: [
        SupplierCatalogLookupStore,
        SupplierCatalogExplorerStore,
        SupplierCatalogImportsStore,
        SupplierCatalogDiscountStore,
        SupplierCatalogComparisonStore,
        SupplierCatalogPriceDiffStore,
        { provide: SupplierCatalogApiService, useValue: api },
        { provide: ProcurementApiService, useValue: procurement },
      ],
    });
  });

  describe('SupplierCatalogLookupStore', () => {
    it('loads catalogs and suppliers once and resolves supplierName', async () => {
      const store = TestBed.inject(SupplierCatalogLookupStore);
      await store.load();
      await store.load();

      expect(api['getCatalogs']).toHaveBeenCalledTimes(1);
      expect(store.loaded()).toBe(true);
      expect(store.supplierName('sup-1')).toBe('Acme');
      expect(store.supplierName('missing')).toBe('');
      expect(store.supplierName(null)).toBe('');
    });

    it('resets loaded on failure', async () => {
      api['getCatalogs'].mockReturnValueOnce(apiError('cat_err'));
      const store = TestBed.inject(SupplierCatalogLookupStore);
      await store.load();
      expect(store.loaded()).toBe(false);
    });
  });

  describe('SupplierCatalogExplorerStore', () => {
    it('searches, paginates, resets, opens/closes item, promotes, and handles errors', async () => {
      const store = TestBed.inject(SupplierCatalogExplorerStore);
      expect(store.hasFilters()).toBe(false);

      await store.search({ query: 'cable', etim_classes: ['EC001'] } as never);
      expect(store.hasFilters()).toBe(true);
      expect(store.items()).toHaveLength(1);

      await store.goToPage(2);
      expect(store.filters().page).toBe(2);
      await store.refresh();

      await store.openItem('i1');
      expect(store.detail()?.id).toBe('i1');

      const promo = await store.promote('i1');
      expect(promo.ok).toBe(true);
      expect(store.items()[0].is_promoted).toBe(true);
      expect(store.detail()?.promoted_product_id).toBe('prod-9');

      store.closeItem();
      expect(store.detail()).toBeNull();
      expect((await store.promote('i1')).ok).toBe(true);

      await store.reset();
      expect(store.hasFilters()).toBe(false);

      // Errors
      api['searchItems'].mockReturnValueOnce(apiError('search_err', 'Bad search'));
      await store.refresh();
      expect(store.error()?.message).toBe('Bad search');
      api['searchItems'].mockReturnValueOnce(throwError(() => new Error('net')));
      await store.refresh();
      expect(store.error()?.message).toBeUndefined();

      api['getItem'].mockReturnValueOnce(apiError('item_err'));
      await store.openItem('i1');
      expect(store.detailLoading()).toBe(false);

      api['promoteItem'].mockReturnValueOnce(apiError('promo_err'));
      expect((await store.promote('i1')).ok).toBe(false);
    });
  });

  describe('SupplierCatalogImportsStore', () => {
    it('loads, polls, filters, uploads, refreshes one, removes, and handles errors', async () => {
      const store = TestBed.inject(SupplierCatalogImportsStore);
      await store.load();
      expect(store.hasActive()).toBe(true);

      await store.poll();
      await store.setFilters({ status: 'completed' } as never);

      const up = await store.upload({} as never);
      expect(up.ok).toBe(true);
      expect(up.import?.id).toBe('imp2');

      const refreshed = await store.refreshOne('imp1');
      expect(refreshed?.status).toBe('completed');
      expect(store.hasActive()).toBe(true);

      expect((await store.remove('imp2')).ok).toBe(true);

      // Error branches
      api['listImports'].mockReturnValueOnce(apiError('imp_err', 'List failed'));
      await store.load();
      expect(store.error()?.message).toBe('List failed');

      api['uploadImport'].mockReturnValueOnce(apiError('up_err'));
      expect((await store.upload({} as never)).import).toBeNull();

      api['getImport'].mockReturnValueOnce(apiError('one_err'));
      expect(await store.refreshOne('imp1')).toBeNull();
    });
  });

  describe('SupplierCatalogDiscountStore', () => {
    it('loads, filters, saves, removes, imports METEL, and handles errors', async () => {
      const store = TestBed.inject(SupplierCatalogDiscountStore);
      await store.load();
      await store.setFilters({ supplier_id: 'sup-1' });
      expect((await store.save({} as never, null)).ok).toBe(true);
      expect((await store.save({} as never, 'r1')).ok).toBe(true);
      expect((await store.remove('r2')).ok).toBe(true);

      const metel = await store.importMetel('sup-1', new File(['x'], 'metel.txt'));
      expect(metel.ok).toBe(true);
      expect(metel.import?.id).toBe('imp-m');

      api['listDiscountRules'].mockReturnValueOnce(apiError('disc_err', 'Disc failed'));
      await store.load();
      expect(store.error()?.message).toBe('Disc failed');
      api['listDiscountRules'].mockReturnValueOnce(throwError(() => new Error('net')));
      await store.load();
      expect(store.error()?.message).toBeUndefined();
      api['listDiscountRules'].mockReturnValueOnce(of({ data: [] }));
      await store.load();
      expect(store.meta()).toBeNull();

      api['importMetelDiscounts'].mockReturnValueOnce(apiError('metel_err'));
      expect((await store.importMetel('sup-1', new File(['x'], 'm.txt'))).import).toBeNull();
    });
  });

  describe('SupplierCatalogComparisonStore', () => {
    it('manages lines, source, overrides, evaluates, creates orders, and handles errors', async () => {
      const store = TestBed.inject(SupplierCatalogComparisonStore);
      expect(store.canEvaluate()).toBe(false);

      store.addLine({ description: 'A', quantity: 2 } as unknown as SupMaterialLine);
      store.addLines([{ description: 'B', quantity: 3 } as unknown as SupMaterialLine]);
      store.updateLine(0, { quantity: 5 });
      expect(store.lines()[0].quantity).toBe(5);
      store.removeLine(1);
      expect(store.lines()).toHaveLength(1);

      store.setSource({ quote_id: 'q1' });
      expect(store.canEvaluate()).toBe(true);

      store.override('L1', 'sup-1');
      expect(store.overrides()['L1']).toBe('sup-1');
      store.override('L1', null);
      expect(store.overrides()['L1']).toBeUndefined();

      expect((await store.evaluate()).ok).toBe(true);
      expect(store.matrix()).not.toBeNull();

      expect((await store.createOrders([])).ok).toBe(true);
      expect(store.orders()).toHaveLength(1);

      api['evaluate'].mockReturnValueOnce(apiError('eval_err', 'Eval failed'));
      expect((await store.evaluate()).ok).toBe(false);
      expect(store.error()?.code).toBe('eval_err');
      api['evaluate'].mockReturnValueOnce(throwError(() => new Error('net')));
      expect((await store.evaluate()).ok).toBe(false);
      expect(store.error()?.code).toBeUndefined();

      api['createPurchaseOrders'].mockReturnValueOnce(apiError('po_err'));
      expect((await store.createOrders([])).ok).toBe(false);

      store.clear();
      expect(store.lines()).toEqual([]);
      expect(store.matrix()).toBeNull();
    });
  });

  describe('SupplierCatalogPriceDiffStore', () => {
    it('loads reports, details, sets filters, recalculates margins, and handles errors', async () => {
      const store = TestBed.inject(SupplierCatalogPriceDiffStore);
      await store.loadReports('sup-1');
      expect(store.reports()).toHaveLength(1);

      await store.loadDetail('d1');
      expect(store.report()?.id).toBe('d1');
      expect(store.items()).toHaveLength(1);

      await store.setFilters('d1', { only_alerts: false });
      const recalc = await store.recalculate('d1', {} as never);
      expect(recalc.ok).toBe(true);
      expect(recalc.summary).toEqual({ updated: 3 });

      api['listDiffs'].mockReturnValueOnce(apiError('rep_err', 'Reports failed'));
      await store.loadReports();
      expect(store.error()?.message).toBe('Reports failed');
      api['listDiffs'].mockReturnValueOnce(throwError(() => new Error('net')));
      await store.loadReports();
      expect(store.error()?.message).toBeUndefined();

      api['getDiff'].mockReturnValueOnce(apiError('det_err', 'Detail failed'));
      await store.loadDetail('d1');
      expect(store.error()?.message).toBe('Detail failed');
      api['getDiff'].mockReturnValueOnce(throwError(() => new Error('net')));
      await store.loadDetail('d1');
      expect(store.error()?.message).toBeUndefined();

      api['listDiffs'].mockReturnValueOnce(of({ data: [] }));
      await store.loadReports();
      expect(store.reportsMeta()).toBeNull();

      api['getDiff'].mockReturnValueOnce(of({ data: { report: { id: 'd1' }, items: [] } }));
      await store.loadDetail('d1');
      expect(store.itemsMeta()).toBeNull();

      api['recalculateMargins'].mockReturnValueOnce(apiError('rec_err'));
      expect((await store.recalculate('d1', {} as never)).summary).toBeNull();
    });
  });
});
