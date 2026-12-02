import { Routes } from '@angular/router';

/** Transfer pricing (Mod 226). The parent route guards the module (see `app.routes.ts`). */
export const TRANSFER_PRICING_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'agreements',
  },
  {
    path: 'agreements',
    data: { breadcrumb: 'NAV.TP_AGREEMENTS', title: 'PAGE_TITLE.TP_AGREEMENTS' },
    loadComponent: () => import('./agreements.component').then((m) => m.AgreementsComponent),
  },
  {
    path: 'runs',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.TP_RUNS', title: 'PAGE_TITLE.TP_RUNS' },
    loadComponent: () => import('./runs.component').then((m) => m.RunsComponent),
  },
  {
    path: 'runs/new',
    data: { breadcrumb: 'NAV.TP_RUN_WIZARD', title: 'PAGE_TITLE.TP_RUN_WIZARD' },
    loadComponent: () => import('./run-wizard.component').then((m) => m.RunWizardComponent),
  },
  {
    path: 'runs/:id',
    data: { breadcrumb: 'NAV.TP_RUN_DETAIL', title: 'PAGE_TITLE.TP_RUN_DETAIL' },
    loadComponent: () => import('./run-detail.component').then((m) => m.RunDetailComponent),
  },
  {
    path: 'corridor-monitor',
    data: { breadcrumb: 'NAV.TP_MONITOR', title: 'PAGE_TITLE.TP_MONITOR' },
    loadComponent: () => import('./monitor.component').then((m) => m.MonitorComponent),
  },
  {
    path: 'benchmarks',
    data: { breadcrumb: 'NAV.TP_BENCHMARKS', title: 'PAGE_TITLE.TP_BENCHMARKS' },
    loadComponent: () => import('./benchmarks.component').then((m) => m.BenchmarksComponent),
  },
  {
    path: 'dossiers',
    data: { breadcrumb: 'NAV.TP_DOSSIERS', title: 'PAGE_TITLE.TP_DOSSIERS' },
    loadComponent: () => import('./dossiers.component').then((m) => m.DossiersComponent),
  },
];
