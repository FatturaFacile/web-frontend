import { Routes } from '@angular/router';
import { FxTreasuryStore } from './fx-treasury.store';
import { FX_MARKET_RATES_PAGE } from './fx-market-rates.page';

export const FX_TREASURY_ROUTES: Routes = [
  {
    path: '',
    providers: [FxTreasuryStore],
    loadComponent: () =>
      import('./fx-treasury-shell.component').then((m) => m.FxTreasuryShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'risk' },
      {
        path: 'risk',
        data: { breadcrumb: 'NAV.FX_TREASURY_RISK', title: 'PAGE_TITLE.FX_TREASURY_RISK' },
        loadComponent: () => import('./fx-risk.component').then((m) => m.FxRiskComponent),
      },
      {
        path: 'contracts',
        data: {
          breadcrumb: 'NAV.FX_TREASURY_CONTRACTS',
          title: 'PAGE_TITLE.FX_TREASURY_CONTRACTS',
        },
        loadComponent: () => import('./fx-contracts.component').then((m) => m.FxContractsComponent),
      },
      {
        path: 'securities',
        data: {
          breadcrumb: 'NAV.FX_TREASURY_SECURITIES',
          title: 'PAGE_TITLE.FX_TREASURY_SECURITIES',
        },
        loadComponent: () =>
          import('./fx-securities.component').then((m) => m.FxSecuritiesComponent),
      },
      {
        path: 'cash-pools',
        data: {
          breadcrumb: 'NAV.FX_TREASURY_CASH_POOLS',
          title: 'PAGE_TITLE.FX_TREASURY_CASH_POOLS',
        },
        loadComponent: () =>
          import('./fx-cash-pools.component').then((m) => m.FxCashPoolsComponent),
      },
      {
        path: 'market-rates',
        data: {
          breadcrumb: 'NAV.FX_TREASURY_MARKET_RATES',
          title: 'PAGE_TITLE.FX_TREASURY_MARKET_RATES',
          page: FX_MARKET_RATES_PAGE,
        },
        loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
      },
      {
        path: 'compliance',
        data: {
          breadcrumb: 'NAV.FX_TREASURY_COMPLIANCE',
          title: 'PAGE_TITLE.FX_TREASURY_COMPLIANCE',
        },
        loadComponent: () =>
          import('./fx-compliance.component').then((m) => m.FxComplianceComponent),
      },
    ],
  },
];
