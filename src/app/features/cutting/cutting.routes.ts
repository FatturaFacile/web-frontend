import { Routes } from '@angular/router';

/** 1D / 2D cutting stock and nesting optimizer (Mod 359). The parent route guards the module (see `app.routes.ts`). */
export const CUTTING_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.CUTTING_JOBS', title: 'PAGE_TITLE.CUTTING_JOBS' },
    loadComponent: () => import('./cutting-jobs.component').then((m) => m.CuttingJobsComponent),
  },
  {
    path: 'remnants',
    data: { breadcrumb: 'NAV.CUTTING_REMNANTS', title: 'PAGE_TITLE.CUTTING_REMNANTS' },
    loadComponent: () =>
      import('./cutting-remnants.component').then((m) => m.CuttingRemnantsComponent),
  },
  {
    path: 'stock',
    data: { breadcrumb: 'NAV.CUTTING_STOCK', title: 'PAGE_TITLE.CUTTING_STOCK' },
    loadComponent: () => import('./cutting-stock.component').then((m) => m.CuttingStockComponent),
  },
  {
    path: ':id',
    data: { breadcrumb: 'NAV.CUTTING_WORKSPACE', title: 'PAGE_TITLE.CUTTING_WORKSPACE' },
    loadComponent: () =>
      import('./cutting-workspace.component').then((m) => m.CuttingWorkspaceComponent),
  },
];
