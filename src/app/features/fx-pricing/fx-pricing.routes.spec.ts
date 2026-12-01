import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FX_PRICING_ROUTES } from './fx-pricing.routes';

describe('fx pricing routes', () => {
  const pages = FX_PRICING_ROUTES.filter((route) => !route.redirectTo);

  it('declares the price lists, the price list detail and the rounding profiles', () => {
    expect(FX_PRICING_ROUTES.map((route) => route.path)).toEqual([
      '',
      'price-lists',
      'price-lists/:id',
      'rounding-profiles',
    ]);
  });

  it('declares every page with a breadcrumb, a title key, a lazy component and the module guard', () => {
    for (const route of pages) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.FX_PRICING_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.FX_PRICING_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      expect(route.canActivate, route.path).toHaveLength(1);
    }
  });

  it('opens the price lists on the module root', () => {
    expect(FX_PRICING_ROUTES[0]).toMatchObject({ pathMatch: 'full', redirectTo: 'price-lists' });
  });

  it('guards every page with the same module guard', () => {
    expect(new Set(pages.map((route) => route.canActivate?.[0])).size).toBe(1);
  });

  it('registers the module under the application routes with the session, menu and feature flag guards', () => {
    const source = readFileSync(resolve(__dirname, '../../app.routes.ts'), 'utf8');
    const start = source.indexOf("path: 'fx-pricing'");
    const block = source.slice(start, source.indexOf("path: '", start + 10));

    expect(start).toBeGreaterThan(-1);
    expect(block).toContain(
      "canActivate: [authGuard, menuEnabledGuard, featureFlagGuard('fx_pricing')]",
    );
    expect(block).toContain("breadcrumb: 'NAV.FX_PRICING'");
    expect(block).toContain('FX_PRICING_ROUTES');
  });
});
