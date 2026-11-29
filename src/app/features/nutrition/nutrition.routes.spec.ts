import { describe, expect, it } from 'vitest';
import { NUTRITION_ROUTES } from './nutrition.routes';

describe('nutrition routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(NUTRITION_ROUTES.map((route) => route.path)).toEqual([
      '',
      'patients',
      'patients/:id',
      'billing-profile',
      'my',
      'my/:recordId',
    ]);

    for (const route of NUTRITION_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.NUTRITION_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.NUTRITION_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      expect(route.canActivate, route.path).toHaveLength(1);
    }
  });

  it('opens the dashboard on the module root', () => {
    expect(NUTRITION_ROUTES[0].pathMatch).toBe('full');
  });

  it('guards the practitioner pages and the patient portal with their own module', () => {
    const practitioner = NUTRITION_ROUTES.filter((route) => !route.path?.startsWith('my'));
    const portal = NUTRITION_ROUTES.filter((route) => route.path?.startsWith('my'));

    expect(practitioner).toHaveLength(4);
    expect(portal).toHaveLength(2);
    // Same guard instance for every page of a group: the module of the group is the only difference.
    expect(new Set(practitioner.map((route) => route.canActivate?.[0])).size).toBe(1);
    expect(new Set(portal.map((route) => route.canActivate?.[0])).size).toBe(1);
    expect(practitioner[0].canActivate?.[0]).not.toBe(portal[0].canActivate?.[0]);
  });
});
