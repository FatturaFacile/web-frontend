import { Routes } from '@angular/router';

/** Beekeeping and honey production (Mod 296). The parent route guards the module (see `app.routes.ts`). */
export const BEEKEEPING_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.BEEKEEPING_DASHBOARD', title: 'PAGE_TITLE.BEEKEEPING_DASHBOARD' },
    loadComponent: () => import('./dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'hives',
    data: { breadcrumb: 'NAV.BEEKEEPING_HIVES', title: 'PAGE_TITLE.BEEKEEPING_HIVES' },
    loadComponent: () => import('./hives.component').then((m) => m.HivesComponent),
  },
  {
    path: 'varroa',
    data: { breadcrumb: 'NAV.BEEKEEPING_VARROA', title: 'PAGE_TITLE.BEEKEEPING_VARROA' },
    loadComponent: () => import('./varroa.component').then((m) => m.VarroaComponent),
  },
  {
    path: 'compliance',
    data: { breadcrumb: 'NAV.BEEKEEPING_COMPLIANCE', title: 'PAGE_TITLE.BEEKEEPING_COMPLIANCE' },
    loadComponent: () => import('./compliance.component').then((m) => m.ComplianceComponent),
  },
  {
    path: 'honey',
    data: { breadcrumb: 'NAV.BEEKEEPING_HONEY', title: 'PAGE_TITLE.BEEKEEPING_HONEY' },
    loadComponent: () => import('./honey.component').then((m) => m.HoneyComponent),
  },
  {
    // Saving the profile is gated inside the page by the `tax` ability.
    path: 'tax',
    data: { breadcrumb: 'NAV.BEEKEEPING_TAX', title: 'PAGE_TITLE.BEEKEEPING_TAX' },
    loadComponent: () => import('./tax.component').then((m) => m.TaxComponent),
  },
];
