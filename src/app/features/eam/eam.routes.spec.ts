import { describe, expect, it } from 'vitest';
import { EAM_NAV } from './eam-shell.component';
import { EAM_ROUTES } from './eam.routes';

describe('EAM_ROUTES', () => {
  const shell = EAM_ROUTES[0];
  const children = shell?.children ?? [];
  const screens = children.filter((route) => route.loadComponent !== undefined);

  it('wraps every screen in the shell that keeps the breakdown quick action visible', () => {
    expect(EAM_ROUTES).toHaveLength(1);
    expect(shell?.path).toBe('');
    expect(shell?.loadComponent).toBeDefined();
  });

  it('opens the dashboard by default', () => {
    expect(children[0]).toMatchObject({ path: '', pathMatch: 'full', redirectTo: 'dashboard' });
  });

  it('declares the seven screens of the module', () => {
    expect(screens.map((route) => route.path)).toEqual([
      'dashboard',
      'assets',
      'plans',
      'work-orders',
      'calendar',
      'spares',
      'safety-register',
    ]);
  });

  it('gives every screen the dictionary keys of the breadcrumb and the page title', () => {
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.EAM_/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.EAM_/);
    }
  });

  it('shows one tab per screen, in the order of the routes', () => {
    expect(EAM_NAV.map((item) => item.path)).toEqual(screens.map((route) => route.path));
    for (const item of EAM_NAV) {
      expect(item.navKey).toMatch(/^NAV\.EAM_/);
    }
  });

  it('lazy loads the shell and every screen component', async () => {
    expect(await shell?.loadComponent?.()).toBeTruthy();
    for (const route of screens) {
      expect(await route.loadComponent?.()).toBeTruthy();
    }
  });
});
