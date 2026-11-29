import { Routes } from '@angular/router';

/** Notary offices (Mod 361). The parent route guards the module (see `app.routes.ts`). */
export const NOTARY_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.NOTARY_DASHBOARD', title: 'PAGE_TITLE.NOTARY_DASHBOARD' },
    loadComponent: () =>
      import('./notary-dashboard.component').then((m) => m.NotaryDashboardComponent),
  },
  {
    path: 'simulator',
    data: { breadcrumb: 'NAV.NOTARY_SIMULATOR', title: 'PAGE_TITLE.NOTARY_SIMULATOR' },
    loadComponent: () =>
      import('./notary-simulator.component').then((m) => m.NotarySimulatorComponent),
  },
  {
    path: 'dossiers',
    data: { breadcrumb: 'NAV.NOTARY_DOSSIERS', title: 'PAGE_TITLE.NOTARY_DOSSIERS' },
    loadComponent: () =>
      import('./notary-dossiers.component').then((m) => m.NotaryDossiersComponent),
  },
  {
    path: 'dossiers/:id',
    data: { breadcrumb: 'NAV.NOTARY_DOSSIER', title: 'PAGE_TITLE.NOTARY_DOSSIER' },
    loadComponent: () =>
      import('./notary-dossier-detail.component').then((m) => m.NotaryDossierDetailComponent),
  },
  {
    path: 'repertory',
    data: { breadcrumb: 'NAV.NOTARY_REPERTORY', title: 'PAGE_TITLE.NOTARY_REPERTORY' },
    loadComponent: () =>
      import('./notary-repertory.component').then((m) => m.NotaryRepertoryComponent),
  },
  {
    path: 'ledger',
    data: { breadcrumb: 'NAV.NOTARY_LEDGER', title: 'PAGE_TITLE.NOTARY_LEDGER' },
    loadComponent: () => import('./notary-ledger.component').then((m) => m.NotaryLedgerComponent),
  },
];
