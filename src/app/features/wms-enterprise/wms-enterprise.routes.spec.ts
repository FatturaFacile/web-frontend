import { describe, expect, it } from 'vitest';
import { WMS_ROUTES } from '../wms/wms.routes';
import { WMS_ENTERPRISE_ROUTES } from './wms-enterprise.routes';

describe('enterprise WMS routes', () => {
  it('lazy loads the six screens and redirects the root to the command center', () => {
    expect(WMS_ENTERPRISE_ROUTES.map((route) => route.path)).toEqual([
      'center',
      'map',
      'load-units',
      'putaway',
      'stock',
      'dispatch',
      '',
    ]);
    expect(WMS_ENTERPRISE_ROUTES.at(-1)?.redirectTo).toBe('center');
  });

  it('gives every page a breadcrumb and a title key of the enterprise dictionary', () => {
    for (const route of WMS_ENTERPRISE_ROUTES.filter((candidate) => candidate.path)) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.WMS_ENT_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.WMS_ENT_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('is mounted under /wms/enterprise', () => {
    const mounted = WMS_ROUTES.find((route) => route.path === 'enterprise');

    expect(mounted?.loadChildren).toBeTypeOf('function');
    expect(mounted?.data?.['breadcrumb']).toBe('NAV.WMS_ENT');
  });
});
