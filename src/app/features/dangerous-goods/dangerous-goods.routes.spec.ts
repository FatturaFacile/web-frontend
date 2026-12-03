import { describe, expect, it } from 'vitest';
import { DANGEROUS_GOODS_ROUTES } from './dangerous-goods.routes';

describe('DANGEROUS_GOODS_ROUTES', () => {
  it('opens the UN catalogue by default', () => {
    expect(DANGEROUS_GOODS_ROUTES[0]).toMatchObject({ path: '', redirectTo: 'catalog' });
  });

  it('declares the four screens with the dictionary keys of the breadcrumb and the page title', () => {
    const screens = DANGEROUS_GOODS_ROUTES.filter((route) => route.loadComponent !== undefined);

    expect(screens.map((route) => route.path)).toEqual([
      'catalog',
      'simulator',
      'ledger',
      'equipment',
    ]);
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.ADR_/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.ADR_/);
    }
  });

  it('lazy loads every screen component', async () => {
    for (const route of DANGEROUS_GOODS_ROUTES) {
      if (route.loadComponent) {
        expect(await route.loadComponent()).toBeTruthy();
      }
    }
  });
});
