import { describe, expect, it } from 'vitest';
import { CONSIGNMENT_STOCK_ROUTES } from './consignment-stock.routes';

describe('CONSIGNMENT_STOCK_ROUTES', () => {
  it('opens the dashboard by default', () => {
    expect(CONSIGNMENT_STOCK_ROUTES[0]).toMatchObject({ path: '', redirectTo: 'dashboard' });
  });

  it('declares the six screens with the dictionary keys of the breadcrumb and the page title', () => {
    const screens = CONSIGNMENT_STOCK_ROUTES.filter((route) => route.loadComponent !== undefined);

    expect(screens.map((route) => route.path)).toEqual([
      'dashboard',
      'monitor',
      'agreements',
      'partner',
      'register',
      'valuation',
    ]);
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.CONSIGNMENT_/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.CONSIGNMENT_/);
    }
  });

  it('lazy loads every screen component', async () => {
    for (const route of CONSIGNMENT_STOCK_ROUTES) {
      if (route.loadComponent) {
        expect(await route.loadComponent()).toBeTruthy();
      }
    }
  });
});
