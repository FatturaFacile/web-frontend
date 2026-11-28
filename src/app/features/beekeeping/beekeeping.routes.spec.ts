import { describe, expect, it } from 'vitest';
import { BEEKEEPING_ROUTES } from './beekeeping.routes';

describe('BEEKEEPING_ROUTES', () => {
  it('opens the pages of the module, the dashboard with the map first', () => {
    expect(BEEKEEPING_ROUTES.map((route) => route.path)).toEqual([
      '',
      'hives',
      'varroa',
      'compliance',
      'honey',
      'tax',
    ]);
  });

  it('lazy loads a standalone component for every page', async () => {
    for (const route of BEEKEEPING_ROUTES) {
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      const component = await (route.loadComponent as () => Promise<unknown>)();
      expect(component, route.path).toBeTruthy();
    }
  });

  it('gives each page a breadcrumb and a page title key', () => {
    for (const route of BEEKEEPING_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.BEEKEEPING_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.BEEKEEPING_/);
    }
  });

  it('guards no page of its own: the tax ability is checked inside the tax page', () => {
    expect(BEEKEEPING_ROUTES.every((route) => !route.canActivate)).toBe(true);
  });
});
