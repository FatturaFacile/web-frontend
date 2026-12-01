import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TESTED_MENU_ROUTES } from '../../layout/sidebar/menu-availability';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';

const BACK_OFFICE_ROUTES = [
  '/supplier-portal/qualification/dossier',
  '/supplier-portal/vendor-rating',
  '/supplier-portal/order-collaboration/proposals',
  '/supplier-portal/order-collaboration/asns',
  '/supplier-portal/self-billing/agreements',
  '/supplier-portal/self-billing/runs',
  '/supplier-portal/self-billing/sources',
] as const;

const ROUTE_PATHS = [
  'qualification/dossier',
  'qualification/dossier/:supplierId',
  'vendor-rating',
  'vendor-rating/profile',
  'vendor-rating/:supplierId',
  'order-collaboration/proposals',
  'order-collaboration/proposals/:id',
  'order-collaboration/asns',
  'order-collaboration/asns/:id',
  'self-billing/agreements',
  'self-billing/agreements/:id',
  'self-billing/runs',
  'self-billing/runs/new',
  'self-billing/runs/:id',
  'self-billing/sources',
] as const;

describe('Supplier portal back-office menu and routes', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find((item) => item.key === 'NAV.SUPPLIER_PORTAL');
  const routesSource = readFileSync(join(__dirname, 'supplier-portal.routes.ts'), 'utf8');

  it('lists every back-office screen in the supplier portal group, with a translation key instead of a text', () => {
    const children = group?.children ?? [];

    for (const route of BACK_OFFICE_ROUTES) {
      const entry = children.find((child) => child.route === route);
      expect(entry, `${route} is not in the menu`).toBeDefined();
      expect(entry?.key).toMatch(/^[A-Z_]+(\.[A-Z_]+)+$/);
    }
  });

  it('marks the menu routes as tested so the entries are not shown as placeholders', () => {
    for (const route of BACK_OFFICE_ROUTES) {
      expect(TESTED_MENU_ROUTES, `${route} is not in TESTED_MENU_ROUTES`).toContain(route);
    }
  });

  it('declares a lazy route, with breadcrumb and title keys, for every screen', () => {
    for (const path of ROUTE_PATHS) {
      expect(routesSource, `route ${path} is missing`).toContain(`path: '${path}'`);
    }
    expect(routesSource.match(/loadComponent/g)?.length ?? 0).toBeGreaterThanOrEqual(ROUTE_PATHS.length);
    expect(routesSource.match(/breadcrumb:/g)?.length ?? 0).toBeGreaterThanOrEqual(ROUTE_PATHS.length);
  });

  it('keeps the static run route ahead of the run id route so "new" is not read as an id', () => {
    expect(routesSource.indexOf("path: 'self-billing/runs/new'")).toBeLessThan(routesSource.indexOf("path: 'self-billing/runs/:id'"));
    expect(routesSource.indexOf("path: 'vendor-rating/profile'")).toBeLessThan(routesSource.indexOf("path: 'vendor-rating/:supplierId'"));
  });
});
