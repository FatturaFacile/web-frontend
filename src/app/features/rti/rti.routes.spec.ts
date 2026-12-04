import { describe, expect, it } from 'vitest';
import { RTI_ROUTES } from './rti.routes';

describe('RTI_ROUTES', () => {
  it('opens the dashboard by default', () => {
    expect(RTI_ROUTES[0]).toMatchObject({ path: '', redirectTo: 'dashboard' });
  });

  it('declares the eight screens with the dictionary keys of the breadcrumb and the page title', () => {
    const screens = RTI_ROUTES.filter((route) => route.loadComponent !== undefined);

    expect(screens.map((route) => route.path)).toEqual([
      'dashboard',
      'types',
      'units',
      'custody',
      'balances',
      'deposits',
      'sanitation',
      'billing',
    ]);
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.RTI_/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.RTI_/);
    }
  });

  it('lazy loads every screen component', async () => {
    for (const route of RTI_ROUTES) {
      if (route.loadComponent) {
        expect(await route.loadComponent()).toBeTruthy();
      }
    }
  });
});
