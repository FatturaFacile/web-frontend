import { describe, expect, it } from 'vitest';
import { MSP_ROUTES } from './msp.routes';

describe('msp routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(MSP_ROUTES.map((route) => route.path)).toEqual([
      '',
      'contracts',
      'contracts/:id',
      'sla',
      'cloud',
      'reconciliation',
      'assets',
      'assets/:id',
      'release-notes',
    ]);

    for (const route of MSP_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.MSP_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.MSP_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('opens the dashboard on the module root', () => {
    expect(MSP_ROUTES[0].pathMatch).toBe('full');
  });

  it('loads the component of every route', async () => {
    for (const route of MSP_ROUTES) {
      const component = await (route.loadComponent as () => Promise<unknown>)();
      expect(component, route.path).toBeTruthy();
    }
  });
});
