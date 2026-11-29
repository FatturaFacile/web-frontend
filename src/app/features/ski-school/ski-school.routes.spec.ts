import { describe, expect, it } from 'vitest';
import { SKI_SCHOOL_ROUTES } from './ski-school.routes';

describe('ski school routes', () => {
  it('opens on the dashboard and declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(SKI_SCHOOL_ROUTES.map((route) => route.path)).toEqual([
      '',
      'dashboard',
      'planning',
      'courses',
      'instructors',
      'payouts',
    ]);
    expect(SKI_SCHOOL_ROUTES[0].redirectTo).toBe('dashboard');

    for (const route of SKI_SCHOOL_ROUTES.slice(1)) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.SKI_SCHOOL_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.SKI_SCHOOL_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });
});
