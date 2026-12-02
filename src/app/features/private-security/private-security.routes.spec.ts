import { describe, expect, it } from 'vitest';
import { PRIVATE_SECURITY_ROUTES } from './private-security.routes';

describe('private security routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(PRIVATE_SECURITY_ROUTES.map((route) => route.path)).toEqual([
      '',
      'guards',
      'shifts',
      'patrols',
      'alarms',
      'contracts',
      'billing',
    ]);

    for (const route of PRIVATE_SECURITY_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.PRIVATE_SECURITY_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.PRIVATE_SECURITY_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('opens the operations room on the module root', () => {
    expect(PRIVATE_SECURITY_ROUTES[0].pathMatch).toBe('full');
  });
});
