import { Routes } from '@angular/router';

/** Equine clinics, riding schools and stables (Mod 377). The parent route guards the module (see `app.routes.ts`). */
export const EQUINE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.EQUINE_DASHBOARD', title: 'PAGE_TITLE.EQUINE_DASHBOARD' },
    loadComponent: () =>
      import('./equine-dashboard.component').then((m) => m.EquineDashboardComponent),
  },
  {
    path: 'dossiers',
    data: { breadcrumb: 'NAV.EQUINE_DOSSIERS', title: 'PAGE_TITLE.EQUINE_DOSSIERS' },
    loadComponent: () =>
      import('./equine-dossiers.component').then((m) => m.EquineDossiersComponent),
  },
  {
    path: 'dossiers/:id',
    data: { breadcrumb: 'NAV.EQUINE_DOSSIER', title: 'PAGE_TITLE.EQUINE_DOSSIER' },
    loadComponent: () =>
      import('./equine-dossier-detail.component').then((m) => m.EquineDossierDetailComponent),
  },
  {
    path: 'clinical',
    data: { breadcrumb: 'NAV.EQUINE_CLINICAL', title: 'PAGE_TITLE.EQUINE_CLINICAL' },
    loadComponent: () =>
      import('./equine-clinical.component').then((m) => m.EquineClinicalComponent),
  },
  {
    path: 'reproduction',
    data: { breadcrumb: 'NAV.EQUINE_REPRODUCTION', title: 'PAGE_TITLE.EQUINE_REPRODUCTION' },
    loadComponent: () =>
      import('./equine-reproduction.component').then((m) => m.EquineReproductionComponent),
  },
  {
    path: 'stable',
    data: { breadcrumb: 'NAV.EQUINE_STABLE', title: 'PAGE_TITLE.EQUINE_STABLE' },
    loadComponent: () => import('./equine-stable.component').then((m) => m.EquineStableComponent),
  },
  {
    path: 'billing',
    data: { breadcrumb: 'NAV.EQUINE_BILLING', title: 'PAGE_TITLE.EQUINE_BILLING' },
    loadComponent: () => import('./equine-billing.component').then((m) => m.EquineBillingComponent),
  },
];
