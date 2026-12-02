import { describe, expect, it } from 'vitest';
import { SHELF_LIFE_ROUTES } from './shelf-life.routes';

describe('shelf-life routes', () => {
  it('declares the dashboard, the allocation and the override log with a breadcrumb, a title and a lazy component', () => {
    expect(SHELF_LIFE_ROUTES.map((route) => route.path)).toEqual([
      '',
      'allocation',
      'allocation/:pickListId',
      'override-logs',
    ]);

    for (const route of SHELF_LIFE_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.SHELF_LIFE_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.SHELF_LIFE_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });
});
