import { Routes } from '@angular/router';

/** Responsibility center accounting (Mod 226). The parent route guards the module (see `app.routes.ts`). */
export const RESPONSIBILITY_CENTERS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.RC_CENTERS',
      title: 'PAGE_TITLE.RC_CENTERS',
    },
    loadComponent: () => import('./centers.component').then((m) => m.CentersComponent),
  },
  {
    path: 'transfers',
    data: {
      breadcrumb: 'NAV.RC_TRANSFERS',
      title: 'PAGE_TITLE.RC_TRANSFERS',
    },
    loadComponent: () => import('./transfers.component').then((m) => m.TransfersComponent),
  },
];
