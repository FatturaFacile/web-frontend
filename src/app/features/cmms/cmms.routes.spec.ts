import { describe, expect, it } from 'vitest';
import { CMMS_ROUTES } from './cmms.routes';

describe('CMMS_ROUTES', () => {
  it('opens the dashboard by default', () => {
    expect(CMMS_ROUTES[0]).toMatchObject({ path: '', redirectTo: 'dashboard' });
  });

  it('declares the screens with the dictionary keys of the breadcrumb and the page title', () => {
    const screens = CMMS_ROUTES.filter((route) => route.loadComponent !== undefined);

    expect(screens.map((route) => route.path)).toEqual([
      'dashboard',
      'assets',
      'plans',
      'work-orders',
      'work-orders/:id',
      'spare-parts',
    ]);
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.CMMS_/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.CMMS_/);
    }
  });

  it('lazy loads every screen component', async () => {
    for (const route of CMMS_ROUTES) {
      if (route.loadComponent) {
        expect(await route.loadComponent()).toBeTruthy();
      }
    }
  });
});
