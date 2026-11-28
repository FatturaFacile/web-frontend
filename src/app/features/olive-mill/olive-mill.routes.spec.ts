import { describe, expect, it } from 'vitest';
import { OLIVE_MILL_ROUTES } from './olive-mill.routes';

describe('olive mill routes', () => {
  it('opens on the dashboard and declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(OLIVE_MILL_ROUTES.map((route) => route.path)).toEqual([
      '',
      'dashboard',
      'deliveries',
      'schedule',
      'settlements',
      'tanks',
      'sian',
    ]);
    expect(OLIVE_MILL_ROUTES[0].redirectTo).toBe('dashboard');

    for (const route of OLIVE_MILL_ROUTES.slice(1)) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.OLIVE_MILL_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.OLIVE_MILL_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });
});
