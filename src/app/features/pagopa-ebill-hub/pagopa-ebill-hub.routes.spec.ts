import { describe, expect, it } from 'vitest';
import { PAGOPA_EBILL_ROUTES } from './pagopa-ebill-hub.routes';

describe('pagopa ebill hub routes', () => {
  it('declares every page with a breadcrumb, a title key, a guard and a lazy component', () => {
    expect(PAGOPA_EBILL_ROUTES.map((route) => route.path)).toEqual(['', 'pagopa-config', 'ebill']);

    for (const route of PAGOPA_EBILL_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.(PAGOPA|EBILL)_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.(PAGOPA|EBILL)_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      expect(route.canActivate, route.path).toHaveLength(1);
    }
  });

  it('opens the cockpit on the module root', () => {
    expect(PAGOPA_EBILL_ROUTES[0].pathMatch).toBe('full');
  });
});
