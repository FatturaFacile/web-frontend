import { describe, expect, it } from 'vitest';
import { DEBT_LEASING_ROUTES } from './debt-leasing.routes';

describe('debt and leasing routes', () => {
  it('opens on the net financial position and declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(DEBT_LEASING_ROUTES.map((route) => route.path)).toEqual([
      '',
      'pfn',
      'loans',
      'leasing',
      'guarantees',
      'reference-rates',
    ]);
    expect(DEBT_LEASING_ROUTES[0].redirectTo).toBe('pfn');

    for (const route of DEBT_LEASING_ROUTES.slice(1)) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.DEBT_LEASING_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.DEBT_LEASING_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });
});
