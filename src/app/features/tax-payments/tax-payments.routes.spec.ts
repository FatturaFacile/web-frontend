import { describe, expect, it } from 'vitest';
import { TAX_PAYMENTS_ROUTES } from './tax-payments.routes';

describe('tax payments routes', () => {
  it('opens the F24 dashboard by default', () => {
    expect(TAX_PAYMENTS_ROUTES[0]).toMatchObject({
      path: '',
      redirectTo: 'f24',
      pathMatch: 'full',
    });
  });

  it('serves the screens with translated breadcrumbs and titles', () => {
    const screens = TAX_PAYMENTS_ROUTES.filter((route) => route.loadComponent);

    expect(screens.map((route) => route.path)).toEqual(
      expect.arrayContaining(['f24', 'f24/:id', 'ravvedimento', 'credits', 'swiss']),
    );
    for (const route of screens) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\./);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\./);
    }
  });
});
