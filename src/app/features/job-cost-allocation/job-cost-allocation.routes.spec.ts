import { describe, expect, it } from 'vitest';
import { JOB_COST_ALLOCATION_ROUTES } from './job-cost-allocation.routes';

describe('JOB_COST_ALLOCATION_ROUTES', () => {
  it('opens the pools configurator by default', () => {
    expect(JOB_COST_ALLOCATION_ROUTES[0]).toMatchObject({ path: '', redirectTo: 'pools' });
  });

  it('declares the three screens with the dictionary keys of the breadcrumb and the page title', () => {
    const screens = JOB_COST_ALLOCATION_ROUTES.filter((route) => route.loadComponent !== undefined);

    expect(screens.map((route) => route.path)).toEqual(['pools', 'simulation', 'statement']);
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.JOBCOST_/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.JOBCOST_/);
    }
  });

  it('lazy loads every screen component', async () => {
    const loaders = JOB_COST_ALLOCATION_ROUTES.filter((route) => route.loadComponent).map(
      (route) => route.loadComponent!(),
    );
    const components = await Promise.all(loaders);
    for (const component of components) {
      expect(component).toBeTruthy();
    }
  }, 60_000);
});
