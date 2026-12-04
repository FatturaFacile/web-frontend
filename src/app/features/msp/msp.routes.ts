import { Routes } from '@angular/router';

/** Software house, system integrator and managed service provider (Mod 281). The parent route guards the module (see `app.routes.ts`). */
export const MSP_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.MSP_DASHBOARD', title: 'PAGE_TITLE.MSP_DASHBOARD' },
    loadComponent: () => import('./msp-dashboard.component').then((m) => m.MspDashboardComponent),
  },
  {
    path: 'contracts',
    data: { breadcrumb: 'NAV.MSP_CONTRACTS', title: 'PAGE_TITLE.MSP_CONTRACTS' },
    loadComponent: () => import('./msp-contracts.component').then((m) => m.MspContractsComponent),
  },
  {
    path: 'contracts/:id',
    data: { breadcrumb: 'NAV.MSP_CONTRACT', title: 'PAGE_TITLE.MSP_CONTRACT' },
    loadComponent: () =>
      import('./msp-contract-detail.component').then((m) => m.MspContractDetailComponent),
  },
  {
    path: 'sla',
    data: { breadcrumb: 'NAV.MSP_SLA', title: 'PAGE_TITLE.MSP_SLA' },
    loadComponent: () => import('./msp-sla.component').then((m) => m.MspSlaComponent),
  },
  {
    path: 'cloud',
    data: { breadcrumb: 'NAV.MSP_CLOUD', title: 'PAGE_TITLE.MSP_CLOUD' },
    loadComponent: () => import('./msp-cloud.component').then((m) => m.MspCloudComponent),
  },
  {
    path: 'reconciliation',
    data: { breadcrumb: 'NAV.MSP_RECONCILIATION', title: 'PAGE_TITLE.MSP_RECONCILIATION' },
    loadComponent: () =>
      import('./msp-reconciliation.component').then((m) => m.MspReconciliationComponent),
  },
  {
    path: 'assets',
    data: { breadcrumb: 'NAV.MSP_ASSETS', title: 'PAGE_TITLE.MSP_ASSETS' },
    loadComponent: () => import('./msp-assets.component').then((m) => m.MspAssetsComponent),
  },
  {
    path: 'assets/:id',
    data: { breadcrumb: 'NAV.MSP_ASSET', title: 'PAGE_TITLE.MSP_ASSETS' },
    loadComponent: () => import('./msp-assets.component').then((m) => m.MspAssetsComponent),
  },
  {
    path: 'release-notes',
    data: { breadcrumb: 'NAV.MSP_RELEASE_NOTES', title: 'PAGE_TITLE.MSP_RELEASE_NOTES' },
    loadComponent: () =>
      import('./msp-release-notes.component').then((m) => m.MspReleaseNotesComponent),
  },
];
