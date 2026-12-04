import { Routes } from '@angular/router';

/** CMMS (issue #202): reliability dashboard, asset registry, maintenance plans, work orders and spare parts. The parent route guards the module (see `app.routes.ts`). */
export const CMMS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    data: { breadcrumb: 'NAV.CMMS_DASHBOARD', title: 'PAGE_TITLE.CMMS_DASHBOARD' },
    loadComponent: () => import('./cmms-dashboard.component').then((m) => m.CmmsDashboardComponent),
  },
  {
    path: 'assets',
    data: { breadcrumb: 'NAV.CMMS_ASSETS', title: 'PAGE_TITLE.CMMS_ASSETS' },
    loadComponent: () => import('./cmms-assets.component').then((m) => m.CmmsAssetsComponent),
  },
  {
    path: 'plans',
    data: { breadcrumb: 'NAV.CMMS_PLANS', title: 'PAGE_TITLE.CMMS_PLANS' },
    loadComponent: () => import('./cmms-plans.component').then((m) => m.CmmsPlansComponent),
  },
  {
    path: 'work-orders',
    data: { breadcrumb: 'NAV.CMMS_WORK_ORDERS', title: 'PAGE_TITLE.CMMS_WORK_ORDERS' },
    loadComponent: () =>
      import('./cmms-work-orders.component').then((m) => m.CmmsWorkOrdersComponent),
  },
  {
    path: 'work-orders/:id',
    data: { breadcrumb: 'NAV.CMMS_WORK_ORDERS', title: 'PAGE_TITLE.CMMS_WORK_ORDER_DETAIL' },
    loadComponent: () =>
      import('./cmms-work-order-detail.component').then((m) => m.CmmsWorkOrderDetailComponent),
  },
  {
    path: 'spare-parts',
    data: { breadcrumb: 'NAV.CMMS_SPARE_PARTS', title: 'PAGE_TITLE.CMMS_SPARE_PARTS' },
    loadComponent: () =>
      import('./cmms-spare-parts.component').then((m) => m.CmmsSparePartsComponent),
  },
];
