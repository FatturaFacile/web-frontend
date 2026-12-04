import { describe, expect, it } from 'vitest';
import { SUPPLIER_CATALOG_ROUTES } from './supplier-catalog.routes';

describe('supplier catalog routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(SUPPLIER_CATALOG_ROUTES.map((route) => route.path)).toEqual([
      '',
      'imports',
      'discounts',
      'etim-mappings',
      'origin',
      'comparison',
      'price-diffs',
      'price-diffs/:id',
    ]);

    for (const route of SUPPLIER_CATALOG_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.SUPCAT_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.SUPCAT_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('opens the catalogue explorer on the module root', () => {
    expect(SUPPLIER_CATALOG_ROUTES[0].path).toBe('');
    expect(SUPPLIER_CATALOG_ROUTES[0].pathMatch).toBe('full');
  });

  it('keeps the report detail after the report list', () => {
    const paths = SUPPLIER_CATALOG_ROUTES.map((route) => route.path);

    expect(paths.indexOf('price-diffs/:id')).toBeGreaterThan(paths.indexOf('price-diffs'));
  });
});
