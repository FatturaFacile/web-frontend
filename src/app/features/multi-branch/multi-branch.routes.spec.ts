import { describe, expect, it } from 'vitest';
import { MULTI_BRANCH_ROUTES } from './multi-branch.routes';

describe('MULTI_BRANCH_ROUTES', () => {
  it('opens the branches by default', () => {
    expect(MULTI_BRANCH_ROUTES[0]).toMatchObject({ path: '', redirectTo: 'branches' });
  });

  it('declares the six screens with the dictionary keys of the breadcrumb and the page title', () => {
    const screens = MULTI_BRANCH_ROUTES.filter((route) => route.loadComponent !== undefined);

    expect(screens.map((route) => route.path)).toEqual([
      'branches',
      'sequences',
      'price-lists',
      'art36',
      'art36-settlement',
      'pnl',
    ]);
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.MULTI_BRANCH_/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.MULTI_BRANCH_/);
    }
  });

  it('lazy loads every screen component', async () => {
    for (const route of MULTI_BRANCH_ROUTES) {
      if (route.loadComponent) {
        expect(await route.loadComponent()).toBeTruthy();
      }
    }
  });
});
