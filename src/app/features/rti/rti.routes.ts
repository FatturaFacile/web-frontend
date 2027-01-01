import { Routes } from '@angular/router';

/** Returnable transport items (Mod 234): dashboard, container types and rules, units, custody console, balances and pickups, sanitation and billing. The parent route guards the module (see `app.routes.ts`). */
export const RTI_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  // The notification of a pickup asked on the portal links here: the queue is a tab of the balances screen.
  { path: 'pickup-requests', redirectTo: '/rti/balances?tab=pickups' },
  {
    path: 'dashboard',
    data: { breadcrumb: 'NAV.RTI_DASHBOARD', title: 'PAGE_TITLE.RTI_DASHBOARD' },
    loadComponent: () => import('./rti-dashboard.component').then((m) => m.RtiDashboardComponent),
  },
  {
    path: 'types',
    data: { breadcrumb: 'NAV.RTI_TYPES', title: 'PAGE_TITLE.RTI_TYPES' },
    loadComponent: () => import('./rti-types.component').then((m) => m.RtiTypesComponent),
  },
  {
    path: 'units',
    data: { breadcrumb: 'NAV.RTI_UNITS', title: 'PAGE_TITLE.RTI_UNITS' },
    loadComponent: () => import('./rti-units.component').then((m) => m.RtiUnitsComponent),
  },
  {
    path: 'custody',
    data: { breadcrumb: 'NAV.RTI_CUSTODY', title: 'PAGE_TITLE.RTI_CUSTODY' },
    loadComponent: () => import('./rti-custody.component').then((m) => m.RtiCustodyComponent),
  },
  {
    path: 'balances',
    data: { breadcrumb: 'NAV.RTI_BALANCES', title: 'PAGE_TITLE.RTI_BALANCES' },
    loadComponent: () => import('./rti-balances.component').then((m) => m.RtiBalancesComponent),
  },
  {
    path: 'deposits',
    data: { breadcrumb: 'NAV.RTI_DEPOSITS', title: 'PAGE_TITLE.RTI_DEPOSITS' },
    loadComponent: () => import('./rti-deposits.component').then((m) => m.RtiDepositsComponent),
  },
  {
    path: 'sanitation',
    data: { breadcrumb: 'NAV.RTI_SANITATION', title: 'PAGE_TITLE.RTI_SANITATION' },
    loadComponent: () => import('./rti-sanitation.component').then((m) => m.RtiSanitationComponent),
  },
  {
    path: 'billing',
    data: { breadcrumb: 'NAV.RTI_BILLING', title: 'PAGE_TITLE.RTI_BILLING' },
    loadComponent: () => import('./rti-billing.component').then((m) => m.RtiBillingComponent),
  },
];
