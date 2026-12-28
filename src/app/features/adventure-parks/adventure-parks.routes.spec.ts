import { describe, expect, it } from 'vitest';
import { routes } from '../../app.routes';
import { ADVENTURE_PARKS_ROUTES } from './adventure-parks.routes';

describe('ADVENTURE_PARKS_ROUTES', () => {
  it('opens the pages of the module, the dashboard first', () => {
    expect(ADVENTURE_PARKS_ROUTES.map((route) => route.path)).toEqual([
      '',
      'dressing-desk',
      'ppe',
      'setup',
      'school-trips',
    ]);
  });

  it('lazy loads a standalone component for every page', async () => {
    for (const route of ADVENTURE_PARKS_ROUTES) {
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      const component = await (route.loadComponent as () => Promise<unknown>)();
      expect(component, route.path).toBeTruthy();
    }
  });

  it('gives each page a breadcrumb and a page title key', () => {
    for (const route of ADVENTURE_PARKS_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.ADVENTURE_PARKS_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.ADVENTURE_PARKS_/);
    }
  });
});

describe('the public waiver route', () => {
  const waiver = routes.find((route) => route.path === 'adventure-parks/waiver/:token');
  const module = routes.find((route) => route.path === 'adventure-parks');

  it('is declared outside the shell without any guard, before the guarded module', () => {
    expect(waiver).toBeDefined();
    expect(waiver?.data?.['publicPage']).toBe(true);
    expect(waiver?.canActivate).toBeUndefined();
    expect(routes.indexOf(waiver as never)).toBeLessThan(routes.indexOf(module as never));
  });

  it('guards the module itself', () => {
    expect(module?.canActivate?.length).toBeGreaterThanOrEqual(3);
  });

  it('lazy loads the wizard', async () => {
    const component = await (waiver?.loadComponent as () => Promise<unknown>)();
    expect(component).toBeTruthy();
  });
});
