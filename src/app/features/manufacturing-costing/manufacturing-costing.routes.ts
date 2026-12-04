import { Routes } from '@angular/router';
import { ManufacturingCostingStore } from './manufacturing-costing.store';

const TITLE = 'PAGE_TITLE.MANUFACTURING_COSTING';

export const MANUFACTURING_COSTING_ROUTES: Routes = [
  {
    path: '',
    providers: [ManufacturingCostingStore],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'rollup' },
      {
        path: 'rollup',
        data: { breadcrumb: 'manufacturing.costing.nav.rollup', title: TITLE },
        loadComponent: () => import('./mfc-rollup.component').then((m) => m.MfcRollupComponent),
      },
      {
        path: 'orders',
        data: { breadcrumb: 'manufacturing.costing.nav.orders', title: TITLE },
        loadComponent: () => import('./mfc-orders.component').then((m) => m.MfcOrdersComponent),
      },
      {
        path: 'orders/:orderId',
        data: { breadcrumb: 'manufacturing.costing.nav.sheet', title: TITLE },
        loadComponent: () =>
          import('./mfc-order-sheet.component').then((m) => m.MfcOrderSheetComponent),
      },
      {
        path: 'wip-valuation',
        data: { breadcrumb: 'manufacturing.costing.nav.wip', title: TITLE },
        loadComponent: () =>
          import('./mfc-wip-valuation.component').then((m) => m.MfcWipValuationComponent),
      },
      {
        path: 'variance-analysis',
        data: { breadcrumb: 'manufacturing.costing.nav.variance', title: TITLE },
        loadComponent: () =>
          import('./mfc-variance-analysis.component').then((m) => m.MfcVarianceAnalysisComponent),
      },
    ],
  },
];
