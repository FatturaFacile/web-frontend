import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { GRANTS_MODULE } from './grants.util';

const GUARD = [moduleGuard(GRANTS_MODULE)];

/** Grants, R&D tax credits, Transizione 5.0 and Innosuisse (Mod 385). The parent route (see `app.routes.ts`) guards the session and the feature flag. */
export const GRANTS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.GRANTS_DASHBOARD', title: 'PAGE_TITLE.GRANTS_DASHBOARD' },
    loadComponent: () =>
      import('./grants-dashboard.component').then((m) => m.GrantsDashboardComponent),
  },
  {
    path: 'projects',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.GRANTS_PROJECTS', title: 'PAGE_TITLE.GRANTS_PROJECTS' },
    loadComponent: () =>
      import('./grants-projects.component').then((m) => m.GrantsProjectsComponent),
  },
  {
    path: 'projects/:projectId/dossier',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.GRANTS_DOSSIER', title: 'PAGE_TITLE.GRANTS_DOSSIER' },
    loadComponent: () => import('./grants-dossier.component').then((m) => m.GrantsDossierComponent),
  },
  {
    path: 'simulator',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.GRANTS_SIMULATOR', title: 'PAGE_TITLE.GRANTS_SIMULATOR' },
    loadComponent: () =>
      import('./grants-simulator.component').then((m) => m.GrantsSimulatorComponent),
  },
  {
    path: 'inspector',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.GRANTS_INSPECTOR', title: 'PAGE_TITLE.GRANTS_INSPECTOR' },
    loadComponent: () =>
      import('./grants-invoice-inspector.component').then((m) => m.GrantsInvoiceInspectorComponent),
  },
  {
    path: 'timesheets',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.GRANTS_TIMESHEETS', title: 'PAGE_TITLE.GRANTS_TIMESHEETS' },
    loadComponent: () =>
      import('./grants-timesheets.component').then((m) => m.GrantsTimesheetsComponent),
  },
  {
    path: 'schedule/:dossierId',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.GRANTS_SCHEDULE', title: 'PAGE_TITLE.GRANTS_SCHEDULE' },
    loadComponent: () =>
      import('./grants-schedule.component').then((m) => m.GrantsScheduleComponent),
  },
];
