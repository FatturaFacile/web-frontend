import { describe, expect, it } from 'vitest';
import { EYEWEAR_ROUTES } from './eyewear.routes';

describe('eyewear routes', () => {
  it('opens on the dashboard and declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(EYEWEAR_ROUTES.map((route) => route.path)).toEqual([
      '',
      'dashboard',
      'collection',
      'bom',
      'lots',
      'bags',
      'trade-fair',
      'compliance',
    ]);
    expect(EYEWEAR_ROUTES[0].redirectTo).toBe('dashboard');

    for (const route of EYEWEAR_ROUTES.slice(1)) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.EYEWEAR_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.EYEWEAR_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });
});
