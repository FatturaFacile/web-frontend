import { describe, expect, it } from 'vitest';
import { canAccessModule } from '@core';
import { PREMATURE_OPEN_ISSUE_MODULES } from '../../core/auth/feature-flag.guard';
import { isUrlOfEnabledMenuRoute, moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { DAIRY_CHEESE_ROUTES } from './dairy-cheese.routes';
import {
  DAIRY_CHEESE_MODULE,
  DAIRY_CHEESE_REGULATORY_MODULE,
  DAIRY_CHEESE_SETTLE_MODULE,
} from './dairy-cheese.util';

const PAGES = [
  '/dairy-cheese',
  '/dairy-cheese/collection',
  '/dairy-cheese/vat-batches',
  '/dairy-cheese/cellar',
  '/dairy-cheese/compliance',
];

describe('DAIRY_CHEESE_ROUTES', () => {
  it('opens the pages of the module, the dashboard first', () => {
    expect(DAIRY_CHEESE_ROUTES.map((route) => route.path)).toEqual([
      '',
      'collection',
      'vat-batches',
      'cellar',
      'compliance',
    ]);
  });

  it('lazy loads a standalone component for every page', async () => {
    for (const route of DAIRY_CHEESE_ROUTES) {
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      const component = await (route.loadComponent as () => Promise<unknown>)();
      expect(component, route.path).toBeTruthy();
    }
  });

  it('gives each page a breadcrumb and a page title key', () => {
    for (const route of DAIRY_CHEESE_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.DAIRY_CHEESE_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.DAIRY_/);
    }
  });

  it('guards no page of its own: the abilities are checked inside the pages', () => {
    expect(DAIRY_CHEESE_ROUTES.every((route) => !route.canActivate)).toBe(true);
  });
});

describe('dairy navigation', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === 'NAV.DAIRY_CHEESE',
  );

  it('has a menu group with the five pages', () => {
    expect(group?.module).toBe(DAIRY_CHEESE_MODULE);
    expect(group?.children?.map((child) => child.route)).toEqual(PAGES);
    expect(group?.children?.every((child) => child.key.startsWith('NAV.DAIRY_CHEESE_'))).toBe(true);
  });

  it('opens every page from the menu and guards them with the module', () => {
    for (const page of PAGES) {
      expect(isUrlOfEnabledMenuRoute(page), page).toBe(true);
      expect(moduleOfUrl(page), page).toBe(DAIRY_CHEESE_MODULE);
    }
  });

  it('puts the module behind its feature flag', () => {
    expect(PREMATURE_OPEN_ISSUE_MODULES['dairy_cheese']).toEqual({
      issue: 544,
      routePrefix: '/dairy-cheese',
    });
  });
});

describe('dairy access', () => {
  const read = (roles: string[], permissions: string[] = []) =>
    canAccessModule(DAIRY_CHEESE_MODULE, 'read', roles, permissions);
  const write = (roles: string[], permissions: string[] = []) =>
    canAccessModule(DAIRY_CHEESE_MODULE, 'write', roles, permissions);
  const settle = (roles: string[], permissions: string[] = []) =>
    canAccessModule(DAIRY_CHEESE_SETTLE_MODULE, 'write', roles, permissions);
  const regulatory = (roles: string[], permissions: string[] = []) =>
    canAccessModule(DAIRY_CHEESE_REGULATORY_MODULE, 'write', roles, permissions);

  it('lets production, quality and finance read and production keep the registers', () => {
    for (const role of [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'production',
      'technician',
    ]) {
      expect(read([role]), role).toBe(true);
    }
    for (const role of ['owner', 'admin', 'production', 'technician']) {
      expect(write([role]), role).toBe(true);
    }
    expect(write(['accountant_readonly'])).toBe(false);
    expect(read(['sales'])).toBe(false);
  });

  it('reserves the settlements to finance and the filings to the regulatory ability', () => {
    expect(settle(['accountant'])).toBe(true);
    expect(settle(['production'])).toBe(false);
    expect(regulatory(['production'])).toBe(true);
    expect(regulatory(['technician'])).toBe(false);
  });

  it('opens the abilities to a member granted the permission', () => {
    expect(write(['member'], ['dairy_cheese.write'])).toBe(true);
    expect(settle(['member'], ['dairy_cheese.settle'])).toBe(true);
    expect(regulatory(['member'], ['dairy_cheese.regulatory'])).toBe(true);
    expect(read(['member'], ['dairy_cheese.read'])).toBe(true);
  });
});
