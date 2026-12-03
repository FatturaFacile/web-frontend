import { describe, expect, it } from 'vitest';
import { BULK_OPERATIONS_ROUTES } from './bulk-operations.routes';

describe('bulk operations routes', () => {
  it('lazy loads the history, import wizard, bulk update and data quality pages', () => {
    expect(BULK_OPERATIONS_ROUTES.map((route) => route.path)).toEqual([
      '',
      'import',
      'bulk-update',
      'data-quality',
    ]);
    for (const route of BULK_OPERATIONS_ROUTES) {
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('gives every page a breadcrumb and a title key of the seeded dictionary', () => {
    for (const route of BULK_OPERATIONS_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.BULK_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.BULK_/);
    }
  });

  it('resolves every lazy component', async () => {
    for (const route of BULK_OPERATIONS_ROUTES) {
      const component = await (route.loadComponent as () => Promise<unknown>)();
      expect(component, route.path).toBeTruthy();
    }
  });
});
