import { describe, expect, it } from 'vitest';
import { FISCAL_PRINTERS_ROUTES } from './fiscal-printers.routes';

describe('fiscal printers routes', () => {
  it('declares every page with a breadcrumb, a title key, a module guard and a lazy component', () => {
    const pages = FISCAL_PRINTERS_ROUTES.filter((route) => route.path !== '');

    expect(pages.map((route) => route.path)).toEqual(['devices', 'receipts', 'closures']);

    for (const route of pages) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.FISCAL_PRINTERS_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.FISCAL_PRINTERS_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      expect(route.canActivate, route.path).toHaveLength(1);
    }
  });

  it('opens the devices page on the module root', () => {
    const root = FISCAL_PRINTERS_ROUTES.find((route) => route.path === '');

    expect(root?.pathMatch).toBe('full');
    expect(root?.redirectTo).toBe('devices');
  });

  it('loads the three page components', async () => {
    const components = await Promise.all(
      FISCAL_PRINTERS_ROUTES.filter((route) => route.loadComponent).map((route) =>
        (route.loadComponent as () => Promise<unknown>)(),
      ),
    );

    expect(components.every((component) => component !== undefined)).toBe(true);
  });
});
