import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CatalogApiService,
  CrmApiService,
  ProductCatalogApiService,
  QualityInspectionApiService,
  SettingsApiService,
} from '@core';
import { ReferenceStore } from './reference.store';

describe('ReferenceStore', () => {
  const qi = { getLookups: vi.fn() };
  const settings = { getTenantUsers: vi.fn() };
  const catalog = { getCategories: vi.fn() };
  const products = { listProducts: vi.fn(), getProduct: vi.fn() };
  const crm = { getSuppliers: vi.fn(), getContactById: vi.fn() };
  let store: InstanceType<typeof ReferenceStore>;

  beforeEach(() => {
    [qi, settings, catalog, products, crm].forEach((api) =>
      Object.values(api).forEach((mock) => mock.mockReset()),
    );
    TestBed.configureTestingModule({
      providers: [
        { provide: QualityInspectionApiService, useValue: qi },
        { provide: SettingsApiService, useValue: settings },
        { provide: CatalogApiService, useValue: catalog },
        { provide: ProductCatalogApiService, useValue: products },
        { provide: CrmApiService, useValue: crm },
      ],
    });
    store = TestBed.inject(ReferenceStore);
  });

  it('loads the lookups once', async () => {
    qi.getLookups.mockReturnValue(
      of({ success: true, message: '', data: { trigger_stages: ['pre_shipment'] } }),
    );

    await store.loadLookups();
    await store.loadLookups();

    expect(qi.getLookups).toHaveBeenCalledTimes(1);
    expect(store.lookups()?.trigger_stages).toEqual(['pre_shipment']);
  });

  it('searches the products and remembers their labels', async () => {
    products.listProducts.mockReturnValue(
      of({
        success: true,
        message: '',
        data: [{ id: 'p1', sku: 'SKU-1', name: 'Bolt' }],
        meta: {},
      }),
    );

    await store.searchProducts('bol');

    expect(products.listProducts).toHaveBeenCalledWith({ q: 'bol', per_page: 30, kind: 'catalog' });
    expect(store.productOptions()).toEqual([{ id: 'p1', label: 'SKU-1 · Bolt' }]);
    expect(store.productLabel('p1')).toBe('SKU-1 · Bolt');
    expect(store.productLabel(null)).toBe('');
  });

  it('resolves the names of product ids it has not seen, falling back to the id', async () => {
    products.getProduct.mockImplementation((id: string) =>
      id === 'ok' ? of({ data: { sku: 'S', name: 'Nut' } }) : throwError(() => new Error('gone')),
    );

    await store.ensureProducts(['ok', 'missing', null, 'ok']);
    await store.ensureProducts(['ok']);

    expect(store.productLabel('ok')).toBe('S · Nut');
    expect(store.productLabel('missing')).toBe('missing');
    expect(products.getProduct).toHaveBeenCalledTimes(2);
  });

  it('names suppliers by company or person', async () => {
    crm.getSuppliers.mockReturnValue(
      of({
        success: true,
        message: '',
        data: [
          { id: 's1', company_name: 'Acme AG', first_name: null, last_name: null },
          { id: 's2', company_name: null, first_name: 'Anna', last_name: 'Rossi' },
        ],
      }),
    );

    await store.searchSuppliers('a');

    expect(store.supplierLabel('s1')).toBe('Acme AG');
    expect(store.supplierLabel('s2')).toBe('Anna Rossi');
  });

  it('keeps an empty member list when the role may not read the users', async () => {
    settings.getTenantUsers.mockReturnValue(throwError(() => new Error('403')));

    await store.loadMembers();

    expect(store.members()).toEqual([]);
    settings.getTenantUsers.mockReturnValue(of({ data: [{ id: 'u1', name: 'Mia' }] }));
    await store.loadMembers();
    expect(store.memberLabel('u1')).toBe('Mia');
  });

  it('loads the product categories once', async () => {
    catalog.getCategories.mockReturnValue(of({ data: [{ id: 'c1', name: 'Fasteners' }] }));

    await store.loadCategories();
    await store.loadCategories();

    expect(catalog.getCategories).toHaveBeenCalledTimes(1);
    expect(store.categoryLabel('c1')).toBe('Fasteners');
  });
});
