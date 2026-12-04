import { Routes } from '@angular/router';

/** `/inventory/shelf-life/*`: expiry dashboard, FEFO / FIFO allocation with the pick confirmation, and the override log. */
export const SHELF_LIFE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.SHELF_LIFE_DASHBOARD', title: 'PAGE_TITLE.SHELF_LIFE_DASHBOARD' },
    loadComponent: () =>
      import('./shelf-life-dashboard.component').then((m) => m.ShelfLifeDashboardComponent),
  },
  {
    path: 'allocation',
    data: { breadcrumb: 'NAV.SHELF_LIFE_ALLOCATION', title: 'PAGE_TITLE.SHELF_LIFE_ALLOCATION' },
    loadComponent: () =>
      import('./fefo-allocation.component').then((m) => m.FefoAllocationComponent),
  },
  {
    path: 'allocation/:pickListId',
    data: { breadcrumb: 'NAV.SHELF_LIFE_ALLOCATION', title: 'PAGE_TITLE.SHELF_LIFE_ALLOCATION' },
    loadComponent: () =>
      import('./fefo-allocation.component').then((m) => m.FefoAllocationComponent),
  },
  {
    path: 'override-logs',
    data: {
      breadcrumb: 'NAV.SHELF_LIFE_OVERRIDE_LOGS',
      title: 'PAGE_TITLE.SHELF_LIFE_OVERRIDE_LOGS',
    },
    loadComponent: () =>
      import('./fefo-override-logs.component').then((m) => m.FefoOverrideLogsComponent),
  },
];
