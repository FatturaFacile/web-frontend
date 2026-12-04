import { Routes } from '@angular/router';

/** OpenAPI.com Invoice. The parent route guards the module (see `app.routes.ts`). */
export const OPENAPI_INVOICE_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    data: {
      breadcrumb: 'NAV.OPENAPI_INVOICE_DASHBOARD',
      title: 'PAGE_TITLE.OPENAPI_INVOICE_DASHBOARD',
    },
    loadComponent: () => import('./oai-dashboard.component').then((m) => m.OaiDashboardComponent),
  },
  {
    path: 'settings',
    data: {
      breadcrumb: 'NAV.OPENAPI_INVOICE_SETTINGS',
      title: 'PAGE_TITLE.OPENAPI_INVOICE_SETTINGS',
    },
    loadComponent: () => import('./oai-settings.component').then((m) => m.OaiSettingsComponent),
  },
  {
    path: 'configurations',
    data: {
      breadcrumb: 'NAV.OPENAPI_INVOICE_CONFIGURATIONS',
      title: 'PAGE_TITLE.OPENAPI_INVOICE_CONFIGURATIONS',
    },
    loadComponent: () =>
      import('./oai-configurations.component').then((m) => m.OaiConfigurationsComponent),
  },
  {
    path: 'invoices',
    data: {
      breadcrumb: 'NAV.OPENAPI_INVOICE_INVOICES',
      title: 'PAGE_TITLE.OPENAPI_INVOICE_INVOICES',
    },
    loadComponent: () => import('./oai-invoices.component').then((m) => m.OaiInvoicesComponent),
  },
  {
    path: 'receipts',
    data: {
      breadcrumb: 'NAV.OPENAPI_INVOICE_RECEIPTS',
      title: 'PAGE_TITLE.OPENAPI_INVOICE_RECEIPTS',
    },
    loadComponent: () => import('./oai-receipts.component').then((m) => m.OaiReceiptsComponent),
  },
  {
    path: 'stores',
    data: {
      breadcrumb: 'NAV.OPENAPI_INVOICE_STORES',
      title: 'PAGE_TITLE.OPENAPI_INVOICE_STORES',
    },
    loadComponent: () => import('./oai-stores.component').then((m) => m.OaiStoresComponent),
  },
  {
    path: 'reporting',
    data: {
      breadcrumb: 'NAV.OPENAPI_INVOICE_REPORTING',
      title: 'PAGE_TITLE.OPENAPI_INVOICE_REPORTING',
    },
    loadComponent: () => import('./oai-reporting.component').then((m) => m.OaiReportingComponent),
  },
  {
    path: 'logs',
    data: {
      breadcrumb: 'NAV.OPENAPI_INVOICE_LOGS',
      title: 'PAGE_TITLE.OPENAPI_INVOICE_LOGS',
    },
    loadComponent: () => import('./oai-logs.component').then((m) => m.OaiLogsComponent),
  },
];
