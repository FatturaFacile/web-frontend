import { Routes } from '@angular/router';

/** Debt and leasing (Mod 147). The parent route guards the module (see `app.routes.ts`). */
export const DEBT_LEASING_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'pfn' },
  {
    path: 'pfn',
    data: { breadcrumb: 'NAV.DEBT_LEASING_PFN', title: 'PAGE_TITLE.DEBT_LEASING_PFN' },
    loadComponent: () => import('./pfn-dashboard.component').then((m) => m.PfnDashboardComponent),
  },
  {
    path: 'loans',
    data: { breadcrumb: 'NAV.DEBT_LEASING_LOANS', title: 'PAGE_TITLE.DEBT_LEASING_LOANS' },
    loadComponent: () =>
      import('./loans-mortgages.component').then((m) => m.LoansMortgagesComponent),
  },
  {
    path: 'leasing',
    data: { breadcrumb: 'NAV.DEBT_LEASING_LEASING', title: 'PAGE_TITLE.DEBT_LEASING_LEASING' },
    loadComponent: () =>
      import('./leasing-contracts.component').then((m) => m.LeasingContractsComponent),
  },
  {
    path: 'guarantees',
    data: {
      breadcrumb: 'NAV.DEBT_LEASING_GUARANTEES',
      title: 'PAGE_TITLE.DEBT_LEASING_GUARANTEES',
    },
    loadComponent: () =>
      import('./bank-guarantees.component').then((m) => m.BankGuaranteesComponent),
  },
  {
    path: 'reference-rates',
    data: { breadcrumb: 'NAV.DEBT_LEASING_RATES', title: 'PAGE_TITLE.DEBT_LEASING_RATES' },
    loadComponent: () =>
      import('./reference-rates.component').then((m) => m.ReferenceRatesComponent),
  },
];
