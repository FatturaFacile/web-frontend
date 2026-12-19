import { describe, expect, it } from 'vitest';
import { FISCAL_ENGINE_ROUTES } from './fiscal-engine.routes';

describe('FISCAL_ENGINE_ROUTES', () => {
  it('defines overview, rules, and xml-check routes', () => {
    expect(FISCAL_ENGINE_ROUTES.map((route) => route.path)).toEqual(['', 'rules', 'xml-check']);
  });

  it('lazy loads a standalone component for every route', async () => {
    for (const route of FISCAL_ENGINE_ROUTES) {
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      const component = await (route.loadComponent as () => Promise<unknown>)();
      expect(component, route.path).toBeTruthy();
    }
  });

  it('assigns breadcrumb and title translation keys to every route', () => {
    for (const route of FISCAL_ENGINE_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.FISCAL_ENGINE/);
      expect(route.data?.['title'], route.path).toMatch(/^FISCAL_ENGINE\./);
    }
  });
});
