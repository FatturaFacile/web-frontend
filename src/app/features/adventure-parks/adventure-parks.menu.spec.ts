import { describe, expect, it } from 'vitest';
import { canAccessModule } from '@core';
import { PREMATURE_OPEN_ISSUE_MODULES } from '../../core/auth/feature-flag.guard';
import { isUrlOfEnabledMenuRoute, moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { ADVENTURE_PARKS_INVOICE_MODULE, ADVENTURE_PARKS_MODULE } from './adventure-parks.util';

const PAGES = [
  '/adventure-parks',
  '/adventure-parks/dressing-desk',
  '/adventure-parks/ppe',
  '/adventure-parks/school-trips',
];
const SETUP_PAGE = '/adventure-parks/setup';

describe('adventure parks navigation', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === 'NAV.ADVENTURE_PARKS',
  );

  it('has a menu group with the pages of the module, each with a translated name', () => {
    expect(group?.module).toBe(ADVENTURE_PARKS_MODULE);
    expect(group?.children?.map((child) => child.route)).toEqual([...PAGES, SETUP_PAGE]);
    expect(group?.children?.map((child) => child.key)).toEqual([
      'NAV.ADVENTURE_PARKS_DASHBOARD',
      'NAV.ADVENTURE_PARKS_DRESSING_DESK',
      'NAV.ADVENTURE_PARKS_PPE',
      'NAV.ADVENTURE_PARKS_SCHOOL_TRIPS',
      'NAV.ADVENTURE_PARKS_SETUP',
    ]);
  });

  it('opens every page from the menu and guards them with the module', () => {
    for (const page of PAGES) {
      expect(isUrlOfEnabledMenuRoute(page), page).toBe(true);
      expect(moduleOfUrl(page), page).toBe(ADVENTURE_PARKS_MODULE);
    }
  });

  it('guards the setup page with the management module', () => {
    expect(moduleOfUrl(SETUP_PAGE)).toBe('adventure_parks_manage');
    expect(canAccessModule('adventure_parks_manage', 'write', ['manager'], [])).toBe(true);
    expect(canAccessModule('adventure_parks_manage', 'read', ['operator'], [])).toBe(false);
  });

  it('puts the module behind its feature flag, as the other tracked modules', () => {
    expect(PREMATURE_OPEN_ISSUE_MODULES['adventure_parks']).toEqual({
      issue: 545,
      routePrefix: '/adventure-parks',
    });
  });
});

describe('adventure parks access', () => {
  it('lets managers and operators run the desk and keeps invoicing to the finance roles', () => {
    expect(canAccessModule(ADVENTURE_PARKS_MODULE, 'write', ['operator'], [])).toBe(true);
    expect(canAccessModule(ADVENTURE_PARKS_MODULE, 'write', ['sales'], [])).toBe(false);
    expect(canAccessModule(ADVENTURE_PARKS_INVOICE_MODULE, 'write', ['operator'], [])).toBe(false);
    expect(canAccessModule(ADVENTURE_PARKS_INVOICE_MODULE, 'write', ['accountant'], [])).toBe(true);
    expect(
      canAccessModule(
        ADVENTURE_PARKS_INVOICE_MODULE,
        'write',
        ['operator'],
        ['adventure_parks.invoice'],
      ),
    ).toBe(true);
  });
});
