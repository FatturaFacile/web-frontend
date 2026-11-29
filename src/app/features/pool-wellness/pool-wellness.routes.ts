import { Routes } from '@angular/router';

/** Swimming pools, wellness centers and water treatment (Mod 362). The parent route guards the module (see `app.routes.ts`). */
export const POOL_WELLNESS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.POOL_WELLNESS_DASHBOARD',
      title: 'PAGE_TITLE.POOL_WELLNESS_DASHBOARD',
    },
    loadComponent: () =>
      import('./pool-wellness-dashboard.component').then((m) => m.PoolWellnessDashboardComponent),
  },
  {
    path: 'installations',
    data: {
      breadcrumb: 'NAV.POOL_WELLNESS_INSTALLATIONS',
      title: 'PAGE_TITLE.POOL_WELLNESS_INSTALLATIONS',
    },
    loadComponent: () =>
      import('./pool-wellness-installations.component').then(
        (m) => m.PoolWellnessInstallationsComponent,
      ),
  },
  {
    path: 'installations/:id',
    data: {
      breadcrumb: 'NAV.POOL_WELLNESS_INSTALLATION',
      title: 'PAGE_TITLE.POOL_WELLNESS_INSTALLATION',
    },
    loadComponent: () =>
      import('./pool-wellness-installation-detail.component').then(
        (m) => m.PoolWellnessInstallationDetailComponent,
      ),
  },
  {
    path: 'calculator',
    data: {
      breadcrumb: 'NAV.POOL_WELLNESS_CALCULATOR',
      title: 'PAGE_TITLE.POOL_WELLNESS_CALCULATOR',
    },
    loadComponent: () =>
      import('./pool-wellness-calculator.component').then((m) => m.PoolWellnessCalculatorComponent),
  },
  {
    path: 'contracts',
    data: {
      breadcrumb: 'NAV.POOL_WELLNESS_CONTRACTS',
      title: 'PAGE_TITLE.POOL_WELLNESS_CONTRACTS',
    },
    loadComponent: () =>
      import('./pool-wellness-contracts.component').then((m) => m.PoolWellnessContractsComponent),
  },
  {
    path: 'visits',
    data: {
      breadcrumb: 'NAV.POOL_WELLNESS_VISITS',
      title: 'PAGE_TITLE.POOL_WELLNESS_VISITS',
    },
    loadComponent: () =>
      import('./pool-wellness-visits.component').then((m) => m.PoolWellnessVisitsComponent),
  },
  {
    path: 'register',
    data: {
      breadcrumb: 'NAV.POOL_WELLNESS_REGISTER',
      title: 'PAGE_TITLE.POOL_WELLNESS_REGISTER',
    },
    loadComponent: () =>
      import('./pool-wellness-register.component').then((m) => m.PoolWellnessRegisterComponent),
  },
];
