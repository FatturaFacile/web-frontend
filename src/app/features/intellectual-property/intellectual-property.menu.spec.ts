import { describe, expect, it } from 'vitest';
import { canAccessModule } from '@core';
import { PREMATURE_OPEN_ISSUE_MODULES } from '../../core/auth/feature-flag.guard';
import { isUrlOfEnabledMenuRoute, moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { INTELLECTUAL_PROPERTY_ROUTES } from './intellectual-property.routes';
import { INTELLECTUAL_PROPERTY_MODULE } from './intellectual-property.util';

const PAGES = [
  '/intellectual-property',
  '/intellectual-property/families',
  '/intellectual-property/licensing',
  '/intellectual-property/royalties',
  '/intellectual-property/patent-box',
];

describe('intellectual property navigation', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === 'NAV.INTELLECTUAL_PROPERTY',
  );

  it('has a menu group with the five pages, each with a translated name', () => {
    expect(group?.module).toBe(INTELLECTUAL_PROPERTY_MODULE);
    expect(group?.children?.map((child) => child.route)).toEqual(PAGES);
    expect(group?.children?.map((child) => child.key)).toEqual([
      'NAV.INTELLECTUAL_PROPERTY_DASHBOARD',
      'NAV.INTELLECTUAL_PROPERTY_FAMILIES',
      'NAV.INTELLECTUAL_PROPERTY_LICENSING',
      'NAV.INTELLECTUAL_PROPERTY_ROYALTIES',
      'NAV.INTELLECTUAL_PROPERTY_PATENT_BOX',
    ]);
  });

  it('opens every page from the menu and guards them with the module', () => {
    for (const page of PAGES) {
      expect(isUrlOfEnabledMenuRoute(page), page).toBe(true);
      expect(moduleOfUrl(page), page).toBe(INTELLECTUAL_PROPERTY_MODULE);
    }
  });

  it('puts the module behind its feature flag', () => {
    expect(PREMATURE_OPEN_ISSUE_MODULES['intellectual_property']).toEqual({
      issue: 630,
      routePrefix: '/intellectual-property',
    });
  });

  it('lazy loads one page per route with a translated title and breadcrumb', () => {
    expect(INTELLECTUAL_PROPERTY_ROUTES.map((route) => route.path)).toEqual([
      '',
      'families',
      'licensing',
      'royalties',
      'patent-box',
    ]);
    for (const route of INTELLECTUAL_PROPERTY_ROUTES) {
      expect(route.loadComponent).toBeTypeOf('function');
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.INTELLECTUAL_PROPERTY_/);
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.INTELLECTUAL_PROPERTY_/);
    }
  });
});

describe('intellectual property access', () => {
  const read = (roles: string[], permissions: string[] = []) =>
    canAccessModule(INTELLECTUAL_PROPERTY_MODULE, 'read', roles, permissions);
  const write = (roles: string[], permissions: string[] = []) =>
    canAccessModule(INTELLECTUAL_PROPERTY_MODULE, 'write', roles, permissions);

  it('lets finance, operations and HR read', () => {
    for (const role of [
      'owner',
      'admin',
      'accountant',
      'accountant_readonly',
      'operations_manager',
      'hr',
    ]) {
      expect(read([role]), role).toBe(true);
    }
    expect(read(['sales'])).toBe(false);
  });

  it('lets finance and operations managers write, never a read-only role', () => {
    for (const role of ['owner', 'admin', 'accountant', 'operations_manager']) {
      expect(write([role]), role).toBe(true);
    }
    expect(write(['accountant_readonly'])).toBe(false);
    expect(write(['hr'])).toBe(false);
  });

  it('honours the permissions granted by the API', () => {
    expect(read([], ['intellectual_property.read'])).toBe(true);
    expect(write([], ['intellectual_property.write'])).toBe(true);
    expect(write([], ['intellectual_property.read'])).toBe(false);
  });
});
