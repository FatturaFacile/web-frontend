import { Routes } from '@angular/router';

/** Integrated QMS + CMMS (Mod 066, issue #199). The parent route guards the module (see `app.routes.ts`). */
export const QMC_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.QMC_OVERVIEW', title: 'PAGE_TITLE.QMC_OVERVIEW' },
    loadComponent: () => import('./qmc-overview.component').then((m) => m.QmcOverviewComponent),
  },
  {
    path: 'inspection-plans',
    data: { breadcrumb: 'NAV.QMC_INSPECTION_PLANS', title: 'PAGE_TITLE.QMC_INSPECTION_PLANS' },
    loadComponent: () =>
      import('./qmc-inspection-plans.component').then((m) => m.QmcInspectionPlansComponent),
  },
  {
    path: 'inspections',
    data: { breadcrumb: 'NAV.QMC_INSPECTIONS', title: 'PAGE_TITLE.QMC_INSPECTIONS' },
    loadComponent: () =>
      import('./qmc-inspections.component').then((m) => m.QmcInspectionsComponent),
  },
  {
    path: 'ncrs',
    data: { breadcrumb: 'NAV.QMC_NCRS', title: 'PAGE_TITLE.QMC_NCRS' },
    loadComponent: () => import('./qmc-ncrs.component').then((m) => m.QmcNcrsComponent),
  },
  {
    path: 'eight-d',
    data: { breadcrumb: 'NAV.QMC_EIGHT_D', title: 'PAGE_TITLE.QMC_EIGHT_D' },
    loadComponent: () => import('./qmc-eight-d.component').then((m) => m.QmcEightDComponent),
  },
  {
    path: 'eight-d/:id',
    data: { breadcrumb: 'NAV.QMC_EIGHT_D', title: 'PAGE_TITLE.QMC_EIGHT_D' },
    loadComponent: () => import('./qmc-eight-d.component').then((m) => m.QmcEightDComponent),
  },
  {
    path: 'instruments',
    data: { breadcrumb: 'NAV.QMC_INSTRUMENTS', title: 'PAGE_TITLE.QMC_INSTRUMENTS' },
    loadComponent: () =>
      import('./qmc-instruments.component').then((m) => m.QmcInstrumentsComponent),
  },
  {
    path: 'assets',
    data: { breadcrumb: 'NAV.QMC_ASSETS', title: 'PAGE_TITLE.QMC_ASSETS' },
    loadComponent: () => import('./qmc-assets.component').then((m) => m.QmcAssetsComponent),
  },
  {
    path: 'plans',
    data: { breadcrumb: 'NAV.QMC_PLANS', title: 'PAGE_TITLE.QMC_PLANS' },
    loadComponent: () => import('./qmc-plans.component').then((m) => m.QmcPlansComponent),
  },
  {
    path: 'work-orders',
    data: { breadcrumb: 'NAV.QMC_WORK_ORDERS', title: 'PAGE_TITLE.QMC_WORK_ORDERS' },
    loadComponent: () =>
      import('./qmc-work-orders.component').then((m) => m.QmcWorkOrdersComponent),
  },
];
