import { Routes } from '@angular/router';
import { CONTROLLING_SETUP_PAGE } from './controlling-setup.page';

export const CONTROLLING_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./controlling-shell.component').then((m) => m.ControllingShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'margins' },
      {
        path: 'margins',
        data: { breadcrumb: 'NAV.CONTROLLING_MARGINS', title: 'PAGE_TITLE.CONTROLLING_MARGINS' },
        loadComponent: () =>
          import('./controlling-margins.component').then((m) => m.ControllingMarginsComponent),
      },
      {
        path: 'working-capital',
        data: {
          breadcrumb: 'NAV.CONTROLLING_WORKING_CAPITAL',
          title: 'PAGE_TITLE.CONTROLLING_WORKING_CAPITAL',
        },
        loadComponent: () =>
          import('./controlling-working-capital.component').then(
            (m) => m.ControllingWorkingCapitalComponent,
          ),
      },
      {
        path: 'cost-centers',
        data: {
          breadcrumb: 'NAV.CONTROLLING_COST_CENTERS',
          title: 'PAGE_TITLE.CONTROLLING_COST_CENTERS',
        },
        loadComponent: () =>
          import('./controlling-cost-centers.component').then(
            (m) => m.ControllingCostCentersComponent,
          ),
      },
      {
        path: 'setup',
        data: {
          breadcrumb: 'NAV.CONTROLLING_SETUP',
          title: 'PAGE_TITLE.CONTROLLING_SETUP',
          page: CONTROLLING_SETUP_PAGE,
        },
        loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
      },
      {
        path: 'variance',
        data: { breadcrumb: 'NAV.CONTROLLING_VARIANCE', title: 'PAGE_TITLE.CONTROLLING_VARIANCE' },
        loadComponent: () =>
          import('./controlling-variance.component').then((m) => m.ControllingVarianceComponent),
      },
      {
        path: 'budgets',
        data: { breadcrumb: 'NAV.CONTROLLING_BUDGETS', title: 'PAGE_TITLE.CONTROLLING_BUDGETS' },
        loadComponent: () =>
          import('./controlling-budgets.component').then((m) => m.ControllingBudgetsComponent),
      },
      {
        path: 'ledger',
        data: { breadcrumb: 'NAV.CONTROLLING_LEDGER', title: 'PAGE_TITLE.CONTROLLING_LEDGER' },
        loadComponent: () =>
          import('./controlling-ledger.component').then((m) => m.ControllingLedgerComponent),
      },
    ],
  },
];
