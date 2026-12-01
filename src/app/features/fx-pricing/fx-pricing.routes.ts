import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { FXP_MODULE } from './fx-pricing.util';

const PRICING = [moduleGuard(FXP_MODULE)];

/**
 * Dynamic multi-currency price lists (Issue #455). The parent route (see `app.routes.ts`) guards the session and the feature flag;
 * the child routes carry the access to the `fx_pricing` module.
 */
export const FX_PRICING_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'price-lists' },
  {
    path: 'price-lists',
    canActivate: PRICING,
    data: { breadcrumb: 'NAV.FX_PRICING_LISTS', title: 'PAGE_TITLE.FX_PRICING_LISTS' },
    loadComponent: () =>
      import('./fx-pricing-price-lists.component').then((m) => m.FxPriceListsComponent),
  },
  {
    path: 'price-lists/:id',
    canActivate: PRICING,
    data: { breadcrumb: 'NAV.FX_PRICING_DETAIL', title: 'PAGE_TITLE.FX_PRICING_DETAIL' },
    loadComponent: () =>
      import('./fx-pricing-price-list-detail.component').then((m) => m.FxPriceListDetailComponent),
  },
  {
    path: 'rounding-profiles',
    canActivate: PRICING,
    data: { breadcrumb: 'NAV.FX_PRICING_PROFILES', title: 'PAGE_TITLE.FX_PRICING_PROFILES' },
    loadComponent: () =>
      import('./fx-pricing-profiles.component').then((m) => m.FxProfilesComponent),
  },
];
