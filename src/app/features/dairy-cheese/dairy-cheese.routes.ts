import { Routes } from '@angular/router';

/** Dairy and cheese manufacturing vertical (Mod 298). The parent route guards the module (see `app.routes.ts`). */
export const DAIRY_CHEESE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.DAIRY_CHEESE_DASHBOARD',
      title: 'PAGE_TITLE.DAIRY_DASHBOARD',
    },
    loadComponent: () => import('./dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'collection',
    data: {
      breadcrumb: 'NAV.DAIRY_CHEESE_COLLECTION',
      title: 'PAGE_TITLE.DAIRY_COLLECTION',
    },
    loadComponent: () => import('./collection.component').then((m) => m.CollectionComponent),
  },
  {
    path: 'vat-batches',
    data: {
      breadcrumb: 'NAV.DAIRY_CHEESE_VAT_BATCHES',
      title: 'PAGE_TITLE.DAIRY_VAT_BATCHES',
    },
    loadComponent: () => import('./vat-batches.component').then((m) => m.VatBatchesComponent),
  },
  {
    path: 'cellar',
    data: {
      breadcrumb: 'NAV.DAIRY_CHEESE_CELLAR',
      title: 'PAGE_TITLE.DAIRY_CELLAR',
    },
    loadComponent: () => import('./cellar.component').then((m) => m.CellarComponent),
  },
  {
    // Filing generation and the recall report are gated inside the page by the `regulatory` ability.
    path: 'compliance',
    data: {
      breadcrumb: 'NAV.DAIRY_CHEESE_COMPLIANCE',
      title: 'PAGE_TITLE.DAIRY_COMPLIANCE',
    },
    loadComponent: () => import('./compliance.component').then((m) => m.ComplianceComponent),
  },
];
