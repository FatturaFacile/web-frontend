import { Routes } from '@angular/router';

/** Private security and vigilance (Mod 282). The parent route guards the module (see `app.routes.ts`). */
export const PRIVATE_SECURITY_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.PRIVATE_SECURITY_OPERATIONS',
      title: 'PAGE_TITLE.PRIVATE_SECURITY_OPERATIONS',
    },
    loadComponent: () =>
      import('./ps-operations-room.component').then((m) => m.PsOperationsRoomComponent),
  },
  {
    path: 'guards',
    data: { breadcrumb: 'NAV.PRIVATE_SECURITY_GUARDS', title: 'PAGE_TITLE.PRIVATE_SECURITY_GUARDS' },
    loadComponent: () => import('./ps-guards.component').then((m) => m.PsGuardsComponent),
  },
  {
    path: 'shifts',
    data: { breadcrumb: 'NAV.PRIVATE_SECURITY_SHIFTS', title: 'PAGE_TITLE.PRIVATE_SECURITY_SHIFTS' },
    loadComponent: () => import('./ps-shifts.component').then((m) => m.PsShiftsComponent),
  },
  {
    path: 'patrols',
    data: { breadcrumb: 'NAV.PRIVATE_SECURITY_PATROLS', title: 'PAGE_TITLE.PRIVATE_SECURITY_PATROLS' },
    loadComponent: () => import('./ps-patrols.component').then((m) => m.PsPatrolsComponent),
  },
  {
    path: 'alarms',
    data: { breadcrumb: 'NAV.PRIVATE_SECURITY_ALARMS', title: 'PAGE_TITLE.PRIVATE_SECURITY_ALARMS' },
    loadComponent: () => import('./ps-alarms.component').then((m) => m.PsAlarmsComponent),
  },
  {
    path: 'contracts',
    data: {
      breadcrumb: 'NAV.PRIVATE_SECURITY_CONTRACTS',
      title: 'PAGE_TITLE.PRIVATE_SECURITY_CONTRACTS',
    },
    loadComponent: () => import('./ps-contracts.component').then((m) => m.PsContractsComponent),
  },
  {
    path: 'billing',
    data: { breadcrumb: 'NAV.PRIVATE_SECURITY_BILLING', title: 'PAGE_TITLE.PRIVATE_SECURITY_BILLING' },
    loadComponent: () => import('./ps-billing.component').then((m) => m.PsBillingComponent),
  },
];
