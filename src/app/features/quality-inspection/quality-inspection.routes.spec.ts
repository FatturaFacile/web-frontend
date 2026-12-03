import { describe, expect, it } from 'vitest';
import { isUrlOfEnabledMenuRoute, moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { QUALITY_ROUTES } from '../quality/quality.routes';
import { QUALITY_INSPECTION_MENU, QUALITY_INSPECTION_ROUTES } from './quality-inspection.routes';
import { QUALITY_INSPECTION_MODULE } from './quality-inspection.util';

describe('quality inspection routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(QUALITY_INSPECTION_ROUTES.map((route) => route.path)).toEqual([
      'control-plans',
      'inspections',
      'inspections/:id',
      'spc-charts',
      'ncrs',
      'eight-d',
      'eight-d/:id',
      'copq',
    ]);

    for (const route of QUALITY_INSPECTION_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.QI_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.QI_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('hangs under the quality route next to the existing pages without clashing with them', () => {
    const paths = QUALITY_ROUTES.map((route) => route.path);

    for (const route of QUALITY_INSPECTION_ROUTES) {
      expect(paths, route.path).toContain(route.path);
    }
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain('spc');
    expect(paths).toContain('kpis');
  });
});

describe('quality inspection navigation', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === 'NAV.QUALITY_MANAGEMENT',
  );

  it('adds the six pages to the quality management group of the sidebar', () => {
    const entries = (group?.children ?? []).filter((child) => child.key.startsWith('NAV.QI_'));

    expect(entries.map((entry) => entry.key)).toEqual(
      QUALITY_INSPECTION_MENU.map((entry) => entry.key),
    );
    expect(entries.map((entry) => entry.route)).toEqual(
      QUALITY_INSPECTION_MENU.map((entry) => entry.route),
    );
    for (const entry of entries) {
      expect(entry.module).toBe(QUALITY_INSPECTION_MODULE);
    }
  });

  it('opens every page from the menu and guards it with the quality module', () => {
    for (const entry of QUALITY_INSPECTION_MENU) {
      expect(isUrlOfEnabledMenuRoute(entry.route), entry.route).toBe(true);
      expect(
        isUrlOfEnabledMenuRoute(`${entry.route}/00000000-0000-0000-0000-000000000000`),
        entry.route,
      ).toBe(true);
      expect(moduleOfUrl(entry.route), entry.route).toBe(QUALITY_INSPECTION_MODULE);
    }
  });
});
