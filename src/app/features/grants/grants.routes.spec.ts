import { describe, expect, it } from 'vitest';
import { GRANTS_ROUTES } from './grants.routes';

describe('grants routes', () => {
  it('declares every page with a breadcrumb, a title key, a lazy component and the module guard', () => {
    expect(GRANTS_ROUTES.map((route) => route.path)).toEqual([
      '',
      'projects',
      'projects/:projectId/dossier',
      'simulator',
      'inspector',
      'timesheets',
      'schedule/:dossierId',
    ]);

    for (const route of GRANTS_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.GRANTS_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.GRANTS_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      expect(route.canActivate, route.path).toHaveLength(1);
    }
  });

  it('opens the dashboard on the module root', () => {
    expect(GRANTS_ROUTES[0].pathMatch).toBe('full');
  });

  it('shares one module guard instance across the pages', () => {
    expect(new Set(GRANTS_ROUTES.map((route) => route.canActivate?.[0])).size).toBe(1);
  });
});
