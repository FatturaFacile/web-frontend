import { Routes } from '@angular/router';
import { MARGIN_OVERRIDES_PAGE } from './margin-overrides.page';

export const PRICING_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.PRICING_LISTS', title: 'PAGE_TITLE.PRICING_LISTS' },
    loadComponent: () =>
      import('./pricing-price-lists.component').then((m) => m.PricingPriceListsComponent),
  },
  {
    path: 'commercial',
    data: { breadcrumb: 'NAV.PRICING_COMMERCIAL', title: 'PAGE_TITLE.PRICING_COMMERCIAL' },
    loadComponent: () =>
      import('./pricing-commercial.component').then((m) => m.PricingCommercialComponent),
  },
  {
    path: 'margin-overrides',
    data: {
      breadcrumb: 'NAV.MARGIN_OVERRIDES',
      title: 'PAGE_TITLE.MARGIN_OVERRIDES',
      page: MARGIN_OVERRIDES_PAGE,
    },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
];
