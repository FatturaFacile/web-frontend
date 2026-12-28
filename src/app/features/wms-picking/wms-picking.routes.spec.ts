import { describe, expect, it } from 'vitest';
import { WMS_PACKING_ROUTES, WMS_PICKING_ROUTES } from './wms-picking.routes';

describe('wave picking routes', () => {
  it('lazy loads the console, the detail, the execution and the settings', () => {
    expect(WMS_PICKING_ROUTES.map((route) => route.path)).toEqual([
      'waves',
      'waves/:id',
      'execute/:taskId',
      'settings',
      '',
    ]);
  });

  it('lazy loads the packing workbench, the sessions, the carton types and the pallet consolidation', () => {
    expect(WMS_PACKING_ROUTES.map((route) => route.path)).toEqual([
      'workbench',
      'sessions',
      'carton-types',
      'pallets',
      '',
    ]);
  });

  it('gives every page a breadcrumb and a title key', () => {
    for (const route of [...WMS_PICKING_ROUTES, ...WMS_PACKING_ROUTES].filter(
      (candidate) => candidate.path,
    )) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.WMS_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.WMS_/);
    }
  });
});
