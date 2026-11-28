import { describe, expect, it } from 'vitest';
import { canAccessModule } from '@core';
import { PREMATURE_OPEN_ISSUE_MODULES } from '../../core/auth/feature-flag.guard';
import { isUrlOfEnabledMenuRoute, moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { SOLAR_OM_BILLING_MODULE, SOLAR_OM_MODULE } from './solar-om.util';

const PAGES = [
  '/solar-om',
  '/solar-om/twin',
  '/solar-om/thermography',
  '/solar-om/washing',
  '/solar-om/compliance',
];

describe('solar O&M navigation', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === 'NAV.SOLAR_OM',
  );

  it('has a menu group with the five pages, each with a translated name', () => {
    expect(group?.module).toBe(SOLAR_OM_MODULE);
    expect(group?.children?.map((child) => child.route)).toEqual(PAGES);
    expect(group?.children?.map((child) => child.key)).toEqual([
      'NAV.SOLAR_OM_DASHBOARD',
      'NAV.SOLAR_OM_TWIN',
      'NAV.SOLAR_OM_THERMOGRAPHY',
      'NAV.SOLAR_OM_WASHING',
      'NAV.SOLAR_OM_COMPLIANCE',
    ]);
  });

  it('opens every page from the menu and guards them with the module', () => {
    for (const page of PAGES) {
      expect(isUrlOfEnabledMenuRoute(page), page).toBe(true);
      expect(moduleOfUrl(page), page).toBe(SOLAR_OM_MODULE);
    }
  });

  it('puts the module behind its feature flag, as the other tracked modules', () => {
    expect(PREMATURE_OPEN_ISSUE_MODULES['solar_om']).toEqual({
      issue: 643,
      routePrefix: '/solar-om',
    });
  });
});

describe('solar O&M access', () => {
  const read = (roles: string[], permissions: string[] = []) =>
    canAccessModule(SOLAR_OM_MODULE, 'read', roles, permissions);
  const write = (roles: string[], permissions: string[] = []) =>
    canAccessModule(SOLAR_OM_MODULE, 'write', roles, permissions);
  const bill = (roles: string[], permissions: string[] = []) =>
    canAccessModule(SOLAR_OM_BILLING_MODULE, 'write', roles, permissions);

  it('lets operations staff and the finance roles work on the plants', () => {
    for (const role of ['owner', 'admin', 'operations_manager', 'technician', 'member']) {
      expect(read([role]), role).toBe(true);
      expect(write([role]), role).toBe(true);
    }
  });

  it('keeps the read-only accountant out of the write abilities', () => {
    expect(read(['accountant_readonly'])).toBe(true);
    expect(write(['accountant_readonly'])).toBe(false);
    expect(read(['sales'])).toBe(false);
  });

  it('reserves the invoices to the finance roles', () => {
    for (const role of ['owner', 'admin', 'accountant']) {
      expect(bill([role]), role).toBe(true);
    }
    for (const role of ['technician', 'operations_manager', 'accountant_readonly']) {
      expect(bill([role]), role).toBe(false);
    }
  });

  it('opens the abilities to a member granted the permissions on the membership', () => {
    expect(read(['sales'], ['solar_om.read'])).toBe(true);
    expect(write(['sales'], ['solar_om.read'])).toBe(false);
    expect(write(['sales'], ['solar_om.write'])).toBe(true);
    expect(bill(['technician'], ['solar_om.write'])).toBe(false);
    expect(bill(['technician'], ['solar_om.bill'])).toBe(true);
    expect(bill(['technician'], ['solar_om.*'])).toBe(true);
  });
});
