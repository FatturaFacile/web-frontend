import { Routes } from '@angular/router';

/** Universal supplier catalogue and price comparison (Mod 205). The parent route guards the module (see `app.routes.ts`). */
export const SUPPLIER_CATALOG_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.SUPCAT_CATALOG', title: 'PAGE_TITLE.SUPCAT_CATALOG' },
    loadComponent: () => import('./catalog-explorer.component').then((m) => m.CatalogExplorerComponent),
  },
  {
    path: 'imports',
    data: { breadcrumb: 'NAV.SUPCAT_IMPORTS', title: 'PAGE_TITLE.SUPCAT_IMPORTS' },
    loadComponent: () => import('./import-monitor.component').then((m) => m.ImportMonitorComponent),
  },
  {
    path: 'discounts',
    data: { breadcrumb: 'NAV.SUPCAT_DISCOUNTS', title: 'PAGE_TITLE.SUPCAT_DISCOUNTS' },
    loadComponent: () => import('./discount-matrix.component').then((m) => m.DiscountMatrixComponent),
  },
  {
    path: 'etim-mappings',
    data: { breadcrumb: 'NAV.SUPCAT_ETIM_MAPPINGS', title: 'PAGE_TITLE.SUPCAT_ETIM_MAPPINGS' },
    loadComponent: () => import('./etim-mapping.component').then((m) => m.EtimMappingComponent),
  },
  {
    path: 'origin',
    data: { breadcrumb: 'NAV.SUPCAT_ORIGIN', title: 'PAGE_TITLE.SUPCAT_ORIGIN' },
    loadComponent: () => import('./origin.component').then((m) => m.SupplierOriginComponent),
  },
  {
    path: 'comparison',
    data: { breadcrumb: 'NAV.SUPCAT_COMPARISON', title: 'PAGE_TITLE.SUPCAT_COMPARISON' },
    loadComponent: () => import('./price-comparison.component').then((m) => m.PriceComparisonComponent),
  },
  {
    path: 'price-diffs',
    data: { breadcrumb: 'NAV.SUPCAT_PRICE_DIFFS', title: 'PAGE_TITLE.SUPCAT_PRICE_DIFFS' },
    loadComponent: () => import('./price-diffs.component').then((m) => m.PriceDiffsComponent),
  },
  {
    path: 'price-diffs/:id',
    data: { breadcrumb: 'NAV.SUPCAT_PRICE_DIFF', title: 'PAGE_TITLE.SUPCAT_PRICE_DIFF' },
    loadComponent: () => import('./price-diff-detail.component').then((m) => m.PriceDiffDetailComponent),
  },
];
