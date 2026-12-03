import { describe, expect, it } from 'vitest';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { WMS_ROUTES } from '../wms/wms.routes';
import { WMS_SCANNING_ROUTES } from './wms-scanning.routes';

describe('scanning routes', () => {
  it('lazy loads the terminal and the console', () => {
    expect(WMS_SCANNING_ROUTES.map((route) => route.path)).toEqual([
      'mobile-scanner',
      'scanning-console',
    ]);
    for (const route of WMS_SCANNING_ROUTES) {
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('gives every page a breadcrumb and a title key of the scanning dictionary', () => {
    for (const route of WMS_SCANNING_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.WMS_SCAN_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.WMS_SCAN_/);
    }
  });

  it('is mounted under /wms next to the other WMS pages', () => {
    const paths = WMS_ROUTES.map((route) => route.path);

    expect(paths).toContain('mobile-scanner');
    expect(paths).toContain('scanning-console');
    expect(paths).toContain('enterprise');
  });

  it('puts both screens in the sidebar under the WMS module', () => {
    const entries = MENU_SECTIONS.flatMap((section) => section.items).flatMap(
      (item) => item.children ?? [],
    );

    expect(entries.find((entry) => entry.key === 'NAV.WMS_SCAN_TERMINAL')).toMatchObject({
      route: '/wms/mobile-scanner',
      module: 'wms',
    });
    expect(entries.find((entry) => entry.key === 'NAV.WMS_SCAN_CONSOLE')).toMatchObject({
      route: '/wms/scanning-console',
      module: 'wms',
    });
  });
});
