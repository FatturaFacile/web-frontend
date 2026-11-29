import { describe, expect, it } from 'vitest';
import { NOTARY_ROUTES } from './notary.routes';

describe('notary routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(NOTARY_ROUTES.map((route) => route.path)).toEqual([
      '',
      'simulator',
      'dossiers',
      'dossiers/:id',
      'repertory',
      'ledger',
    ]);

    for (const route of NOTARY_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.NOTARY_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.NOTARY_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('opens the dashboard on the module root', () => {
    expect(NOTARY_ROUTES[0].pathMatch).toBe('full');
  });
});
