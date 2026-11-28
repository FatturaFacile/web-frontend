import { describe, expect, it } from 'vitest';
import { EQUINE_ROUTES } from './equine.routes';

describe('equine routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(EQUINE_ROUTES.map((route) => route.path)).toEqual([
      '',
      'dossiers',
      'dossiers/:id',
      'clinical',
      'reproduction',
      'stable',
      'billing',
    ]);

    for (const route of EQUINE_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.EQUINE_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.EQUINE_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('opens the dashboard on the module root', () => {
    expect(EQUINE_ROUTES[0].pathMatch).toBe('full');
  });
});
