import { Routes } from '@angular/router';

/** Collection remittances (Mod 146). The parent route guards the module (see `app.routes.ts`). */
export const COLLECTION_REMITTANCES_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.COLLECTION_REMITTANCES_WORKBENCH',
      title: 'PAGE_TITLE.COLLECTION_REMITTANCES_WORKBENCH',
    },
    loadComponent: () => import('./workbench.component').then((m) => m.WorkbenchComponent),
  },
  {
    path: 'batches',
    data: {
      breadcrumb: 'NAV.COLLECTION_REMITTANCES_BATCHES',
      title: 'PAGE_TITLE.COLLECTION_REMITTANCES_BATCHES',
    },
    loadComponent: () => import('./batches.component').then((m) => m.BatchesComponent),
  },
  {
    path: 'mandates',
    data: {
      breadcrumb: 'NAV.COLLECTION_REMITTANCES_MANDATES',
      title: 'PAGE_TITLE.COLLECTION_REMITTANCES_MANDATES',
    },
    loadComponent: () => import('./mandates.component').then((m) => m.MandatesComponent),
  },
  {
    path: 'credit-lines',
    data: {
      breadcrumb: 'NAV.COLLECTION_REMITTANCES_CREDIT_LINES',
      title: 'PAGE_TITLE.COLLECTION_REMITTANCES_CREDIT_LINES',
    },
    loadComponent: () => import('./credit-lines.component').then((m) => m.CreditLinesComponent),
  },
  {
    path: 'unpaids',
    data: {
      breadcrumb: 'NAV.COLLECTION_REMITTANCES_UNPAIDS',
      title: 'PAGE_TITLE.COLLECTION_REMITTANCES_UNPAIDS',
    },
    loadComponent: () => import('./unpaids.component').then((m) => m.UnpaidsComponent),
  },
];
