import { Routes } from '@angular/router';

/** Eyewear manufacturing, subcontracting, sample bags and UDI (Mod 378). The parent route guards the module (see `app.routes.ts`). */
export const EYEWEAR_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    data: { breadcrumb: 'NAV.EYEWEAR_DASHBOARD', title: 'PAGE_TITLE.EYEWEAR_DASHBOARD' },
    loadComponent: () =>
      import('./eyewear-dashboard.component').then((m) => m.EyewearDashboardComponent),
  },
  {
    path: 'collection',
    data: { breadcrumb: 'NAV.EYEWEAR_COLLECTION', title: 'PAGE_TITLE.EYEWEAR_COLLECTION' },
    loadComponent: () =>
      import('./eyewear-collection.component').then((m) => m.EyewearCollectionComponent),
  },
  {
    path: 'bom',
    data: { breadcrumb: 'NAV.EYEWEAR_BOM', title: 'PAGE_TITLE.EYEWEAR_BOM' },
    loadComponent: () => import('./eyewear-bom.component').then((m) => m.EyewearBomComponent),
  },
  {
    path: 'lots',
    data: { breadcrumb: 'NAV.EYEWEAR_LOTS', title: 'PAGE_TITLE.EYEWEAR_LOTS' },
    loadComponent: () => import('./eyewear-lots.component').then((m) => m.EyewearLotsComponent),
  },
  {
    path: 'bags',
    data: { breadcrumb: 'NAV.EYEWEAR_BAGS', title: 'PAGE_TITLE.EYEWEAR_BAGS' },
    loadComponent: () => import('./eyewear-bags.component').then((m) => m.EyewearBagsComponent),
  },
  {
    path: 'trade-fair',
    data: { breadcrumb: 'NAV.EYEWEAR_TRADE_FAIR', title: 'PAGE_TITLE.EYEWEAR_TRADE_FAIR' },
    loadComponent: () =>
      import('./eyewear-trade-fair.component').then((m) => m.EyewearTradeFairComponent),
  },
  {
    path: 'compliance',
    data: { breadcrumb: 'NAV.EYEWEAR_COMPLIANCE', title: 'PAGE_TITLE.EYEWEAR_COMPLIANCE' },
    loadComponent: () =>
      import('./eyewear-compliance.component').then((m) => m.EyewearComplianceComponent),
  },
];
