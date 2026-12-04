import { describe, expect, it } from 'vitest';
import { canAccessModule } from '@core';
import { moduleOfUrl } from '../../core/auth/menu-enabled.guard';
import { MENU_SECTIONS } from '../../layout/sidebar/menu-sections';
import { WORKSHOP_TIRE_SHOP_ROUTES } from './workshop-tire-shop.routes';
import { WORKSHOP_TIRE_SHOP_MODULE } from './workshop-tire-shop.util';

const BASE = '/workshop-tire-shop';

describe('workshop tire shop routes', () => {
  it('opens on the dashboard and declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(WORKSHOP_TIRE_SHOP_ROUTES.map((route) => route.path)).toEqual([
      '',
      'dashboard',
      'vehicles',
      'vehicles/:id',
      'tire-hotel',
      'warehouse-map',
      'picking',
      'planner',
      'work-orders',
      'work-orders/:id',
      'campaigns',
      'booking',
      'tariffs',
    ]);
    expect(WORKSHOP_TIRE_SHOP_ROUTES[0].redirectTo).toBe('dashboard');

    for (const route of WORKSHOP_TIRE_SHOP_ROUTES.slice(1)) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.WTS_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.WTS_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('loads the component of every page', async () => {
    for (const route of WORKSHOP_TIRE_SHOP_ROUTES.slice(1)) {
      const component = await (route.loadComponent as () => Promise<unknown>)();

      expect(component, route.path).toBeTypeOf('function');
    }
  });
});

describe('workshop tire shop navigation', () => {
  const group = MENU_SECTIONS.flatMap((section) => section.items).find(
    (item) => item.key === 'NAV.WORKSHOP_TIRE_SHOP',
  );

  it('has a menu group guarded by the module with one entry per page that has no parameter', () => {
    expect(group?.module).toBe(WORKSHOP_TIRE_SHOP_MODULE);
    const pages = WORKSHOP_TIRE_SHOP_ROUTES.map((route) => route.path ?? '').filter(
      (path) => path !== '' && !path.includes(':'),
    );

    expect(group?.children?.map((child) => child.route)).toEqual(
      pages.map((path) => `${BASE}/${path}`),
    );
    for (const child of group?.children ?? []) {
      const route = WORKSHOP_TIRE_SHOP_ROUTES.find(
        (item) => `${BASE}/${item.path}` === child.route,
      );

      expect(child.key, child.route).toBe(route?.data?.['breadcrumb']);
      expect(child.module).toBe(WORKSHOP_TIRE_SHOP_MODULE);
    }
  });

  it('guards the pages with the module, also the ones with a parameter', () => {
    for (const url of [
      `${BASE}/dashboard`,
      `${BASE}/vehicles/abc`,
      `${BASE}/work-orders/xyz`,
      `${BASE}/booking`,
    ]) {
      expect(moduleOfUrl(url), url).toBe(WORKSHOP_TIRE_SHOP_MODULE);
    }
  });

  it('lets the counter, the workshop and the warehouse write, finance read and bill, and members only read', () => {
    expect(canAccessModule(WORKSHOP_TIRE_SHOP_MODULE, 'write', ['technician'], [])).toBe(true);
    expect(canAccessModule(WORKSHOP_TIRE_SHOP_MODULE, 'write', ['warehouse'], [])).toBe(true);
    expect(canAccessModule(WORKSHOP_TIRE_SHOP_MODULE, 'write', ['sales'], [])).toBe(true);
    expect(canAccessModule(WORKSHOP_TIRE_SHOP_MODULE, 'write', ['accountant'], [])).toBe(true);
    expect(canAccessModule(WORKSHOP_TIRE_SHOP_MODULE, 'read', ['member'], [])).toBe(true);
    expect(canAccessModule(WORKSHOP_TIRE_SHOP_MODULE, 'write', ['member'], [])).toBe(false);
    expect(
      canAccessModule(WORKSHOP_TIRE_SHOP_MODULE, 'write', ['member'], ['workshop_tire_shop.write']),
    ).toBe(true);
    expect(
      canAccessModule(WORKSHOP_TIRE_SHOP_MODULE, 'read', ['member'], ['deny:workshop_tire_shop']),
    ).toBe(false);
  });
});
