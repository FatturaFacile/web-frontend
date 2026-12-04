import { Routes } from '@angular/router';

/** Supplier-facing portal: children of the shell, which handles the magic link and the session. */
export const SUPPLIER_AREA_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./supplier-area-shell.component').then((m) => m.SupplierAreaShellComponent),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./area-dashboard.component').then((m) => m.AreaDashboardComponent) },
      { path: 'rfqs', loadComponent: () => import('./area-rfqs.component').then((m) => m.AreaRfqsComponent) },
      { path: 'rfqs/:id', loadComponent: () => import('./area-rfq-detail.component').then((m) => m.AreaRfqDetailComponent) },
      { path: 'orders', loadComponent: () => import('./area-orders.component').then((m) => m.AreaOrdersComponent) },
      { path: 'orders/:id', loadComponent: () => import('./area-order-detail.component').then((m) => m.AreaOrderDetailComponent) },
      { path: 'asns', loadComponent: () => import('./area-asns.component').then((m) => m.AreaAsnsComponent) },
      { path: 'asns/new', loadComponent: () => import('./area-asn-form.component').then((m) => m.AreaAsnFormComponent) },
      { path: 'compliance', loadComponent: () => import('./area-compliance.component').then((m) => m.AreaComplianceComponent) },
      { path: 'invoices', loadComponent: () => import('./area-invoices.component').then((m) => m.AreaInvoicesComponent) },
      { path: 'profile', loadComponent: () => import('./area-profile.component').then((m) => m.AreaProfileComponent) },
      { path: 'activity', loadComponent: () => import('./area-activity.component').then((m) => m.AreaActivityComponent) },
    ],
  },
];
