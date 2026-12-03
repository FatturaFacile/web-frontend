import { describe, expect, it } from 'vitest';
import { PLUGINS_ROUTES } from './plugins.routes';

describe('PLUGINS_ROUTES', () => {
  it('exposes the catalog and the installed plugins', () => {
    expect(PLUGINS_ROUTES.map((route) => route.path)).toEqual(['', 'installed']);
  });

  it('guards every route by the plugins module', () => {
    for (const route of PLUGINS_ROUTES) {
      expect(route.canActivate).toHaveLength(1);
    }
  });

  it('names breadcrumbs and page titles through dictionary keys, never literal text', () => {
    for (const route of PLUGINS_ROUTES) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.PLUGINS_[A-Z]+$/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.PLUGINS_[A-Z]+$/);
    }
  });

  it('lazy loads the pages', async () => {
    const components = await Promise.all(
      PLUGINS_ROUTES.map((route) => (route.loadComponent as () => Promise<unknown>)()),
    );

    expect(components.every((component) => typeof component === 'function')).toBe(true);
  });
});
