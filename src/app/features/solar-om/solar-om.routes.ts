import { Routes } from '@angular/router';

/** Solar PV and BESS operations and maintenance (Mod 397). The parent route guards the module (see `app.routes.ts`). */
export const SOLAR_OM_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.SOLAR_OM_DASHBOARD', title: 'PAGE_TITLE.SOLAR_OM_DASHBOARD' },
    loadComponent: () => import('./dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'twin',
    data: { breadcrumb: 'NAV.SOLAR_OM_TWIN', title: 'PAGE_TITLE.SOLAR_OM_TWIN' },
    loadComponent: () => import('./twin.component').then((m) => m.TwinComponent),
  },
  {
    path: 'thermography',
    data: { breadcrumb: 'NAV.SOLAR_OM_THERMOGRAPHY', title: 'PAGE_TITLE.SOLAR_OM_THERMOGRAPHY' },
    loadComponent: () => import('./thermography.component').then((m) => m.ThermographyComponent),
  },
  {
    path: 'washing',
    data: { breadcrumb: 'NAV.SOLAR_OM_WASHING', title: 'PAGE_TITLE.SOLAR_OM_WASHING' },
    loadComponent: () => import('./washing.component').then((m) => m.WashingComponent),
  },
  {
    path: 'compliance',
    data: { breadcrumb: 'NAV.SOLAR_OM_COMPLIANCE', title: 'PAGE_TITLE.SOLAR_OM_COMPLIANCE' },
    loadComponent: () => import('./compliance.component').then((m) => m.ComplianceComponent),
  },
];
