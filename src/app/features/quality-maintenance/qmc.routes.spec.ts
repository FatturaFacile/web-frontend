import { describe, expect, it } from 'vitest';
import { MODULE_ACCESS } from '@core/auth/permissions';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { TESTED_MENU_ROUTES } from '../../layout/sidebar/menu-availability';
import { QMC_ROUTES } from './qmc.routes';
import { QUALITY_MAINTENANCE_MODULE } from './qmc.util';

describe('quality-maintenance routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(QMC_ROUTES.map((route) => route.path)).toEqual([
      '',
      'inspection-plans',
      'inspections',
      'ncrs',
      'eight-d',
      'eight-d/:id',
      'instruments',
      'assets',
      'plans',
      'work-orders',
    ]);

    for (const route of QMC_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.QMC_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.QMC_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('opens the overview on the module root', () => {
    expect(QMC_ROUTES[0].pathMatch).toBe('full');
  });

  it('is in the menu under its module key with a tested route for every page', () => {
    const group = MENU_SECTIONS.flatMap((section) => section.items).find(
      (item) => item.key === 'NAV.QMC',
    );
    const routes = group?.children?.map((child) => child.route);

    expect(group?.module).toBe(QUALITY_MAINTENANCE_MODULE);
    expect(routes).toEqual([
      '/qmc',
      '/qmc/inspection-plans',
      '/qmc/inspections',
      '/qmc/ncrs',
      '/qmc/eight-d',
      '/qmc/instruments',
      '/qmc/assets',
      '/qmc/plans',
      '/qmc/work-orders',
    ]);
    for (const route of routes ?? []) {
      expect(TESTED_MENU_ROUTES, String(route)).toContain(route);
    }
  });

  it('has access rules mirroring the API: every member reads, the operational roles write', () => {
    const access = MODULE_ACCESS[QUALITY_MAINTENANCE_MODULE];

    expect(access.read).toEqual(['*']);
    expect(access.write).toEqual([
      'owner',
      'admin',
      'production',
      'technician',
      'service_manager',
      'operations_manager',
      'member',
    ]);
    expect(access.grants?.read).toContain('quality_maintenance.read');
    expect(access.grants?.write).toContain('quality_maintenance.*');
  });

  it('has the access rule of the quality module too, and its KPI page is a tested menu route', () => {
    const access = MODULE_ACCESS['quality'];

    expect(access.read).toEqual(['*']);
    expect(access.write).toEqual([
      'owner',
      'admin',
      'production',
      'technician',
      'service_manager',
      'procurement_manager',
      'member',
    ]);
    expect(TESTED_MENU_ROUTES).toContain('/quality/kpis');
  });
});
