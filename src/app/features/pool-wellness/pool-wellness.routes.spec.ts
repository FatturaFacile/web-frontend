import { describe, expect, it } from 'vitest';
import { POOL_WELLNESS_ROUTES } from './pool-wellness.routes';

describe('pool wellness routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(POOL_WELLNESS_ROUTES.map((route) => route.path)).toEqual([
      '',
      'installations',
      'installations/:id',
      'calculator',
      'contracts',
      'visits',
      'register',
    ]);

    for (const route of POOL_WELLNESS_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.POOL_WELLNESS_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.POOL_WELLNESS_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('opens the dashboard on the module root', () => {
    expect(POOL_WELLNESS_ROUTES[0].pathMatch).toBe('full');
  });

  it('loads the component of every route', async () => {
    for (const route of POOL_WELLNESS_ROUTES) {
      const component = await (route.loadComponent as () => Promise<unknown>)();
      expect(component, route.path).toBeTruthy();
    }
  });
});
