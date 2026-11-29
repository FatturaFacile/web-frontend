import { describe, expect, it } from 'vitest';
import { CUTTING_ROUTES } from './cutting.routes';

describe('cutting routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(CUTTING_ROUTES.map((route) => route.path)).toEqual(['', 'remnants', 'stock', ':id']);

    for (const route of CUTTING_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.CUTTING_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.CUTTING_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('opens the job list on the module root and keeps the workspace last so it does not swallow the other pages', () => {
    expect(CUTTING_ROUTES[0].pathMatch).toBe('full');
    expect(CUTTING_ROUTES.at(-1)?.path).toBe(':id');
  });
});
