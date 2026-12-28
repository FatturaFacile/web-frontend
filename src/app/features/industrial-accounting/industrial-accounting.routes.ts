import { Routes } from '@angular/router';
import { IndustrialAccountingStore } from './industrial-accounting.store';
import { INDUSTRIAL_DRIVERS_PAGE } from './industrial-drivers.page';

export const INDUSTRIAL_ACCOUNTING_ROUTES: Routes = [
  {
    path: '',
    providers: [IndustrialAccountingStore],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'bab-matrix' },
      {
        path: 'cost-centers',
        data: { breadcrumb: 'ica.nav.costCenters', title: 'PAGE_TITLE.INDUSTRIAL_ACCOUNTING' },
        loadComponent: () =>
          import('./ia-cost-centers.component').then((m) => m.IaCostCentersComponent),
      },
      {
        path: 'bab-matrix',
        data: { breadcrumb: 'ica.nav.bab', title: 'PAGE_TITLE.INDUSTRIAL_ACCOUNTING' },
        loadComponent: () =>
          import('./ia-bab-matrix.component').then((m) => m.IaBabMatrixComponent),
      },
      {
        path: 'cost-flows',
        data: { breadcrumb: 'ica.nav.flows', title: 'PAGE_TITLE.INDUSTRIAL_ACCOUNTING' },
        loadComponent: () =>
          import('./ia-cost-flows.component').then((m) => m.IaCostFlowsComponent),
      },
      {
        path: 'variances',
        data: { breadcrumb: 'ica.nav.variances', title: 'PAGE_TITLE.INDUSTRIAL_ACCOUNTING' },
        loadComponent: () => import('./ia-variances.component').then((m) => m.IaVariancesComponent),
      },
      {
        path: 'abc-costing',
        data: { breadcrumb: 'ica.nav.abc', title: 'PAGE_TITLE.INDUSTRIAL_ACCOUNTING' },
        loadComponent: () =>
          import('./ia-abc-costing.component').then((m) => m.IaAbcCostingComponent),
      },
      {
        path: 'drivers',
        data: {
          breadcrumb: 'NAV.INDUSTRIAL_DRIVERS',
          title: 'PAGE_TITLE.INDUSTRIAL_DRIVERS',
          page: INDUSTRIAL_DRIVERS_PAGE,
        },
        loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
      },
      {
        path: 'wip-valuation',
        data: { breadcrumb: 'ica.nav.wip', title: 'PAGE_TITLE.INDUSTRIAL_ACCOUNTING' },
        loadComponent: () =>
          import('./ia-wip-valuation.component').then((m) => m.IaWipValuationComponent),
      },
    ],
  },
];
