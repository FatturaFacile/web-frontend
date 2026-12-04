import { Routes } from '@angular/router';

export const TREASURY_ROUTES: Routes = [
  {
    path: 'operations',
    data: { breadcrumb: 'NAV.TREASURY_OPERATIONS', title: 'NAV.TREASURY_OPERATIONS' },
    loadChildren: () =>
      import('./operations/treasury-operations.routes').then((m) => m.TREASURY_OPERATIONS_ROUTES),
  },
  {
    path: 'scadenzario',
    data: { breadcrumb: 'NAV.SCADENZARIO', title: 'NAV.SCADENZARIO' },
    loadComponent: () => import('./scadenzario/scadenzario.component').then((m) => m.ScadenzarioComponent),
  },
  {
    path: 'f24',
    data: { breadcrumb: 'NAV.TREASURY_F24', title: 'NAV.TREASURY_F24' },
    loadComponent: () => import('./f24/f24.component').then((m) => m.F24Component),
  },
  {
    path: '',
    data: { breadcrumb: 'NAV.TREASURY', title: 'NAV.TREASURY' },
    loadComponent: () =>
      import('./treasury.component').then((m) => m.TreasuryComponent),
  },
];
