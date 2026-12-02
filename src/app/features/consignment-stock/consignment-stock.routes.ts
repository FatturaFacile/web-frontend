import { Routes } from '@angular/router';

/** Consignment stock (Mod 186): dashboard, 365 day monitor, agreements, partner self-service, official register and valuation. The parent route guards the module (see `app.routes.ts`). */
export const CONSIGNMENT_STOCK_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    data: { breadcrumb: 'NAV.CONSIGNMENT_DASHBOARD', title: 'PAGE_TITLE.CONSIGNMENT_DASHBOARD' },
    loadComponent: () =>
      import('./consignment-dashboard.component').then((m) => m.ConsignmentDashboardComponent),
  },
  {
    path: 'monitor',
    data: { breadcrumb: 'NAV.CONSIGNMENT_MONITOR', title: 'PAGE_TITLE.CONSIGNMENT_MONITOR' },
    loadComponent: () =>
      import('./consignment-monitor.component').then((m) => m.ConsignmentMonitorComponent),
  },
  {
    path: 'agreements',
    data: { breadcrumb: 'NAV.CONSIGNMENT_AGREEMENTS', title: 'PAGE_TITLE.CONSIGNMENT_AGREEMENTS' },
    loadComponent: () =>
      import('./consignment-agreements.component').then((m) => m.ConsignmentAgreementsComponent),
  },
  {
    path: 'partner',
    data: { breadcrumb: 'NAV.CONSIGNMENT_PARTNER', title: 'PAGE_TITLE.CONSIGNMENT_PARTNER' },
    loadComponent: () =>
      import('./consignment-partner.component').then((m) => m.ConsignmentPartnerComponent),
  },
  {
    path: 'register',
    data: { breadcrumb: 'NAV.CONSIGNMENT_REGISTER', title: 'PAGE_TITLE.CONSIGNMENT_REGISTER' },
    loadComponent: () =>
      import('./consignment-register.component').then((m) => m.ConsignmentRegisterComponent),
  },
  {
    path: 'valuation',
    data: { breadcrumb: 'NAV.CONSIGNMENT_VALUATION', title: 'PAGE_TITLE.CONSIGNMENT_VALUATION' },
    loadComponent: () =>
      import('./consignment-valuation.component').then((m) => m.ConsignmentValuationComponent),
  },
];
