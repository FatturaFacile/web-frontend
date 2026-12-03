import { describe, expect, it } from 'vitest';
import { CUSTOM_FIELDS_ROUTES } from './custom-fields.routes';

describe('custom fields routes', () => {
  it('declares the builder, the template list and the designer with a breadcrumb, a title key, a lazy component and the module guard', () => {
    expect(CUSTOM_FIELDS_ROUTES.map((route) => route.path)).toEqual([
      '',
      'builder',
      'print-templates',
      'print-templates/:id',
    ]);

    for (const route of CUSTOM_FIELDS_ROUTES.filter((candidate) => candidate.path !== '')) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.CUSTOM_FIELDS_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.CUSTOM_FIELDS_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      expect(route.canActivate, route.path).toHaveLength(1);
    }
  });

  it('opens the form builder on the module root', () => {
    expect(CUSTOM_FIELDS_ROUTES[0].pathMatch).toBe('full');
    expect(CUSTOM_FIELDS_ROUTES[0].redirectTo).toBe('builder');
  });
});
