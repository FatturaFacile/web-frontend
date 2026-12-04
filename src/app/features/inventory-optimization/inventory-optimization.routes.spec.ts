import { describe, expect, it } from 'vitest';
import { WMS_ROUTES } from '../wms/wms.routes';
import { INVENTORY_OPTIMIZATION_ROUTES } from './inventory-optimization.routes';

describe('inventory optimization routes', () => {
  it('serves the workspace at the root with the breadcrumb and title keys of the dictionary', () => {
    expect(INVENTORY_OPTIMIZATION_ROUTES).toHaveLength(1);
    const [route] = INVENTORY_OPTIMIZATION_ROUTES;
    expect(route.path).toBe('');
    expect(route.data?.['breadcrumb']).toBe('NAV.WMS_INVENTORY_OPTIMIZATION');
    expect(route.data?.['title']).toBe('PAGE_TITLE.WMS_INVENTORY_OPTIMIZATION');
    expect(route.loadComponent).toBeTypeOf('function');
  });

  it('is lazy loaded under the WMS routes', () => {
    const wms = WMS_ROUTES.find((route) => route.path === 'inventory-optimization');
    expect(wms?.loadChildren).toBeTypeOf('function');
  });
});
