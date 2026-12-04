import { Routes } from '@angular/router';

/** IP portfolio, royalties and Patent Box (Mod 384). The parent route guards the module (see `app.routes.ts`). */
export const INTELLECTUAL_PROPERTY_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.INTELLECTUAL_PROPERTY_DASHBOARD',
      title: 'PAGE_TITLE.INTELLECTUAL_PROPERTY_DASHBOARD',
    },
    loadComponent: () => import('./dashboard.component').then((m) => m.IpDashboardComponent),
  },
  {
    path: 'families',
    data: {
      breadcrumb: 'NAV.INTELLECTUAL_PROPERTY_FAMILIES',
      title: 'PAGE_TITLE.INTELLECTUAL_PROPERTY_FAMILIES',
    },
    loadComponent: () => import('./families.component').then((m) => m.FamiliesComponent),
  },
  {
    path: 'licensing',
    data: {
      breadcrumb: 'NAV.INTELLECTUAL_PROPERTY_LICENSING',
      title: 'PAGE_TITLE.INTELLECTUAL_PROPERTY_LICENSING',
    },
    loadComponent: () => import('./agreements.component').then((m) => m.AgreementsComponent),
  },
  {
    path: 'royalties',
    data: {
      breadcrumb: 'NAV.INTELLECTUAL_PROPERTY_ROYALTIES',
      title: 'PAGE_TITLE.INTELLECTUAL_PROPERTY_ROYALTIES',
    },
    loadComponent: () =>
      import('./royalty-simulator.component').then((m) => m.RoyaltySimulatorComponent),
  },
  {
    path: 'patent-box',
    data: {
      breadcrumb: 'NAV.INTELLECTUAL_PROPERTY_PATENT_BOX',
      title: 'PAGE_TITLE.INTELLECTUAL_PROPERTY_PATENT_BOX',
    },
    loadComponent: () => import('./patent-box.component').then((m) => m.PatentBoxComponent),
  },
];
