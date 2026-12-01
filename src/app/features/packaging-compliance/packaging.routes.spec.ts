import { describe, expect, it } from 'vitest';
import { PACKAGING_ROUTES } from './packaging.routes';

describe('PACKAGING_ROUTES', () => {
  it('opens the returnable packaging dashboard by default', () => {
    expect(PACKAGING_ROUTES[0]).toMatchObject({ path: '', redirectTo: 'returnables' });
  });

  it('declares the four screens with the dictionary keys of the breadcrumb and the page title', () => {
    const screens = PACKAGING_ROUTES.filter((route) => route.loadComponent !== undefined);

    expect(screens.map((route) => route.path)).toEqual([
      'returnables',
      'declarations',
      'tariffs',
      'containers',
    ]);
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.PACKAGING_/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.PACKAGING_/);
    }
  });

  it('lazy loads every screen component', async () => {
    for (const route of PACKAGING_ROUTES) {
      if (route.loadComponent) {
        expect(await route.loadComponent()).toBeTruthy();
      }
    }
  });
});
