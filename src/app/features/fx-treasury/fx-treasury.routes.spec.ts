import { describe, expect, it } from 'vitest';
import { canAccessModule } from '@core';
import { isUrlOfEnabledMenuRoute, moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { FX_TREASURY_ROUTES } from './fx-treasury.routes';
import { FX_MODULE } from './fx-treasury.util';

const TESTED_PAGES = ['risk', 'contracts', 'securities', 'cash-pools', 'compliance'];
const PAGES = [...TESTED_PAGES, 'market-rates'];

describe('fx treasury routes', () => {
  const [root] = FX_TREASURY_ROUTES;

  it('provides one store and lazy loads the shell', async () => {
    expect(root.providers).toHaveLength(1);
    expect(typeof root.loadComponent).toBe('function');
    expect(await (root.loadComponent as () => Promise<unknown>)()).toBeDefined();
  });

  it('redirects the root to the risk page', () => {
    const redirect = root.children?.find((child) => child.path === '');

    expect(redirect?.redirectTo).toBe('risk');
  });

  it('lazy loads every page', async () => {
    for (const path of PAGES) {
      const page = root.children?.find((child) => child.path === path);

      expect(typeof page?.loadComponent, path).toBe('function');
      expect(await (page?.loadComponent as () => Promise<unknown>)(), path).toBeDefined();
    }
  });
});

describe('fx treasury navigation', () => {
  const items = MENU_SECTIONS.flatMap((section) => section.items).filter((item) =>
    (item.route ?? '').startsWith('/fx-treasury/'),
  );

  it('has one menu entry per page, guarded by the treasury module', () => {
    expect(items.map((item) => item.route ?? '').sort()).toEqual(
      PAGES.map((page) => `/fx-treasury/${page}`).sort(),
    );
    for (const item of items) {
      expect(item.module).toBe(FX_MODULE);
      expect(moduleOfUrl(item.route ?? ''), item.route).toBe(FX_MODULE);
    }
  });

  it('opens the tested pages from the menu', () => {
    for (const page of TESTED_PAGES) {
      expect(isUrlOfEnabledMenuRoute(`/fx-treasury/${page}`), page).toBe(true);
    }
  });

  it('uses the NAV.FX_TREASURY_* keys', () => {
    expect(items.map((item) => item.key).sort()).toEqual(
      [
        'NAV.FX_TREASURY_CASH_POOLS',
        'NAV.FX_TREASURY_COMPLIANCE',
        'NAV.FX_TREASURY_CONTRACTS',
        'NAV.FX_TREASURY_MARKET_RATES',
        'NAV.FX_TREASURY_RISK',
        'NAV.FX_TREASURY_SECURITIES',
      ].sort(),
    );
  });

  it('lets the read-only accountant read but not write', () => {
    expect(canAccessModule(FX_MODULE, 'read', ['accountant_readonly'])).toBe(true);
    expect(canAccessModule(FX_MODULE, 'write', ['accountant_readonly'])).toBe(false);
  });
});
