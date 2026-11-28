import { Routes } from '@angular/router';

/** Olive oil mills and grain mills (Mod 297). The parent route guards the module (see `app.routes.ts`). */
export const OLIVE_MILL_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    data: { breadcrumb: 'NAV.OLIVE_MILL_DASHBOARD', title: 'PAGE_TITLE.OLIVE_MILL_DASHBOARD' },
    loadComponent: () =>
      import('./olive-mill-dashboard.component').then((m) => m.OliveMillDashboardComponent),
  },
  {
    path: 'deliveries',
    data: { breadcrumb: 'NAV.OLIVE_MILL_DELIVERIES', title: 'PAGE_TITLE.OLIVE_MILL_DELIVERIES' },
    loadComponent: () =>
      import('./olive-mill-deliveries.component').then((m) => m.OliveMillDeliveriesComponent),
  },
  {
    path: 'schedule',
    data: { breadcrumb: 'NAV.OLIVE_MILL_SCHEDULE', title: 'PAGE_TITLE.OLIVE_MILL_SCHEDULE' },
    loadComponent: () =>
      import('./olive-mill-schedule.component').then((m) => m.OliveMillScheduleComponent),
  },
  {
    path: 'settlements',
    data: { breadcrumb: 'NAV.OLIVE_MILL_SETTLEMENTS', title: 'PAGE_TITLE.OLIVE_MILL_SETTLEMENTS' },
    loadComponent: () =>
      import('./olive-mill-settlements.component').then((m) => m.OliveMillSettlementsComponent),
  },
  {
    path: 'tanks',
    data: { breadcrumb: 'NAV.OLIVE_MILL_TANKS', title: 'PAGE_TITLE.OLIVE_MILL_TANKS' },
    loadComponent: () =>
      import('./olive-mill-tanks.component').then((m) => m.OliveMillTanksComponent),
  },
  {
    path: 'sian',
    data: { breadcrumb: 'NAV.OLIVE_MILL_SIAN', title: 'PAGE_TITLE.OLIVE_MILL_SIAN' },
    loadComponent: () =>
      import('./olive-mill-sian.component').then((m) => m.OliveMillSianComponent),
  },
];
