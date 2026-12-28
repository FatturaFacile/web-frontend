import { Routes } from '@angular/router';
import { TAX_ENGINE_SETUP_PAGE } from './tax-engine-setup.page';

/** International tax rules engine (Mod 184). The parent route (see `app.routes.ts`) guards the session, the feature flag and the module access. */
export const TAX_ENGINE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.TAX_ENGINE_CROSS_BORDER', title: 'PAGE_TITLE.TAX_ENGINE_CROSS_BORDER' },
    loadComponent: () =>
      import('./cross-border-dashboard.component').then((m) => m.CrossBorderDashboardComponent),
  },
  {
    path: 'simulator',
    data: { breadcrumb: 'NAV.TAX_ENGINE_SIMULATOR', title: 'PAGE_TITLE.TAX_ENGINE_SIMULATOR' },
    loadComponent: () =>
      import('./tax-simulator.component').then((m) => m.TaxSimulatorPageComponent),
  },
  {
    path: 'pro-rata',
    data: { breadcrumb: 'NAV.TAX_ENGINE_PRO_RATA', title: 'PAGE_TITLE.TAX_ENGINE_PRO_RATA' },
    loadComponent: () => import('./pro-rata-wizard.component').then((m) => m.ProRataPageComponent),
  },
  {
    path: 'rates',
    data: { breadcrumb: 'NAV.TAX_ENGINE_RATES', title: 'PAGE_TITLE.TAX_ENGINE_RATES' },
    loadComponent: () => import('./rates-admin.component').then((m) => m.RatesAdminComponent),
  },
  {
    path: 'setup',
    data: {
      breadcrumb: 'NAV.TAX_ENGINE_SETUP',
      title: 'PAGE_TITLE.TAX_ENGINE_SETUP',
      page: TAX_ENGINE_SETUP_PAGE,
    },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
];
