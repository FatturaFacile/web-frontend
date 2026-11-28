import { describe, expect, it } from 'vitest';
import { canAccessModule } from '@core';
import { PREMATURE_OPEN_ISSUE_MODULES } from '../../core/auth/feature-flag.guard';
import { isUrlOfEnabledMenuRoute, moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { BEEKEEPING_MODULE, BEEKEEPING_TAX_MODULE } from './beekeeping.util';

const PAGES = [
  '/beekeeping',
  '/beekeeping/hives',
  '/beekeeping/varroa',
  '/beekeeping/compliance',
  '/beekeeping/honey',
  '/beekeeping/tax',
];

describe('beekeeping navigation', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === 'NAV.BEEKEEPING',
  );

  it('has a menu group with the six pages, each with a translated name', () => {
    expect(group?.module).toBe(BEEKEEPING_MODULE);
    expect(group?.children?.map((child) => child.route)).toEqual(PAGES);
    expect(group?.children?.map((child) => child.key)).toEqual([
      'NAV.BEEKEEPING_DASHBOARD',
      'NAV.BEEKEEPING_HIVES',
      'NAV.BEEKEEPING_VARROA',
      'NAV.BEEKEEPING_COMPLIANCE',
      'NAV.BEEKEEPING_HONEY',
      'NAV.BEEKEEPING_TAX',
    ]);
  });

  it('opens every page from the menu and guards them with the module', () => {
    for (const page of PAGES) {
      expect(isUrlOfEnabledMenuRoute(page), page).toBe(true);
      expect(moduleOfUrl(page), page).toBe(BEEKEEPING_MODULE);
    }
  });

  it('puts the module behind its feature flag, as the other tracked modules', () => {
    expect(PREMATURE_OPEN_ISSUE_MODULES['beekeeping']).toEqual({
      issue: 542,
      routePrefix: '/beekeeping',
    });
  });
});

describe('beekeeping access', () => {
  const read = (roles: string[], permissions: string[] = []) =>
    canAccessModule(BEEKEEPING_MODULE, 'read', roles, permissions);
  const write = (roles: string[], permissions: string[] = []) =>
    canAccessModule(BEEKEEPING_MODULE, 'write', roles, permissions);
  const tax = (roles: string[], permissions: string[] = []) =>
    canAccessModule(BEEKEEPING_TAX_MODULE, 'write', roles, permissions);

  it('lets owners, administrators, accountants, the read-only accountant and members read', () => {
    for (const role of ['owner', 'admin', 'accountant', 'accountant_readonly', 'member']) {
      expect(read([role]), role).toBe(true);
    }
    for (const role of ['sales', 'hr', 'warehouse']) {
      expect(read([role]), role).toBe(false);
    }
  });

  it('lets field staff maintain apiaries and hives, never a read-only role', () => {
    for (const role of ['owner', 'admin', 'accountant', 'member']) {
      expect(write([role]), role).toBe(true);
    }
    expect(write(['accountant_readonly'])).toBe(false);
  });

  it('reserves the agricultural tax profile to owner, admin and accountant', () => {
    for (const role of ['owner', 'admin', 'accountant']) {
      expect(tax([role]), role).toBe(true);
    }
    for (const role of ['member', 'accountant_readonly', 'sales']) {
      expect(tax([role]), role).toBe(false);
    }
  });

  it('opens the abilities to a member granted the permissions on the membership', () => {
    expect(read(['sales'], ['beekeeping.read'])).toBe(true);
    expect(write(['sales'], ['beekeeping.read'])).toBe(false);
    expect(write(['sales'], ['beekeeping.write'])).toBe(true);
    expect(tax(['member'], ['beekeeping.write'])).toBe(false);
    expect(tax(['member'], ['beekeeping.tax'])).toBe(true);
    expect(tax(['member'], ['beekeeping.*'])).toBe(true);
  });
});
