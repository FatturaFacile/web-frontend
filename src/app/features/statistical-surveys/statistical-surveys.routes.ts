import { Routes } from '@angular/router';

/** Official Statistical Surveys Center, UST/BFS Switzerland and ISTAT Italy (Mod 360). The parent route guards the module (see `app.routes.ts`). */
export const STATISTICAL_SURVEYS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.STATSURVEYS_DASHBOARD', title: 'PAGE_TITLE.STATSURVEYS_DASHBOARD' },
    loadComponent: () =>
      import('./statistical-surveys-obligations.component').then((m) => m.SvyObligationsComponent),
  },
  {
    path: 'runs/:runId',
    data: { breadcrumb: 'NAV.STATSURVEYS_RUN', title: 'PAGE_TITLE.STATSURVEYS_RUN' },
    loadComponent: () =>
      import('./statistical-surveys-run.component').then((m) => m.SvyRunComponent),
  },
  {
    path: 'mappings',
    data: { breadcrumb: 'NAV.STATSURVEYS_MAPPINGS', title: 'PAGE_TITLE.STATSURVEYS_MAPPINGS' },
    loadComponent: () =>
      import('./statistical-surveys-mappings.component').then((m) => m.SvyMappingsComponent),
  },
];
