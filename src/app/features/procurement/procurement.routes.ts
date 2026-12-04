import { Routes } from '@angular/router';
import { PROCUREMENT_ADMIN_PAGE } from './admin.page';
import { PROCUREMENT_ORDERS_PAGE } from './orders.page';
import { SOURCING_PAGE } from './sourcing.page';
import { SUPPLIERS_PAGE } from './suppliers.page';

const procurementRoute = (path: string, breadcrumb: string, page: object) => ({
  path,
  data: { breadcrumb, title: breadcrumb, page },
  loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
});

export const PROCUREMENT_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'suppliers' },
  procurementRoute('suppliers', 'Fornitori & Qualifica', SUPPLIERS_PAGE),
  procurementRoute('sourcing', 'Sourcing & Contratti', SOURCING_PAGE),
  {
    path: 'requisitions',
    data: { breadcrumb: 'PR.TITLE', title: 'PR.TITLE' },
    loadComponent: () =>
      import('./requisitions/pr-list-page.component').then((m) => m.PrListPageComponent),
  },
  {
    path: 'requisitions/new',
    data: { breadcrumb: 'PR.CREATE_TITLE', title: 'PR.CREATE_TITLE' },
    loadComponent: () =>
      import('./requisitions/pr-form-page.component').then((m) => m.PrFormPageComponent),
  },
  {
    path: 'requisitions/convert',
    data: { breadcrumb: 'PR.CONVERT.TITLE', title: 'PR.CONVERT.TITLE' },
    loadComponent: () =>
      import('./requisitions/pr-convert-workbench.component').then(
        (m) => m.PrConvertWorkbenchComponent,
      ),
  },
  {
    path: 'requisitions/:id/edit',
    data: { breadcrumb: 'PR.EDIT_TITLE', title: 'PR.EDIT_TITLE' },
    loadComponent: () =>
      import('./requisitions/pr-form-page.component').then((m) => m.PrFormPageComponent),
  },
  {
    path: 'requisitions/:id',
    data: { breadcrumb: 'PR.DETAIL.TITLE', title: 'PR.DETAIL.TITLE' },
    loadComponent: () =>
      import('./requisitions/pr-detail-page.component').then((m) => m.PrDetailPageComponent),
  },
  {
    path: 'rfqs',
    data: { breadcrumb: 'RFQ.TITLE', title: 'RFQ.TITLE' },
    loadComponent: () =>
      import('./rfq/rfq-list-page.component').then((m) => m.RfqListPageComponent),
  },
  {
    path: 'rfqs/new',
    data: { breadcrumb: 'RFQ.CREATE_TITLE', title: 'RFQ.CREATE_TITLE' },
    loadComponent: () => import('./rfq/rfq-wizard.component').then((m) => m.RfqWizardComponent),
  },
  {
    path: 'rfqs/:id/edit',
    data: { breadcrumb: 'RFQ.EDIT_TITLE', title: 'RFQ.EDIT_TITLE' },
    loadComponent: () => import('./rfq/rfq-wizard.component').then((m) => m.RfqWizardComponent),
  },
  {
    path: 'rfqs/:id/matrix',
    data: { breadcrumb: 'RFQ.MATRIX.TITLE', title: 'RFQ.MATRIX.TITLE' },
    loadComponent: () =>
      import('./rfq/bid-comparison-matrix.component').then((m) => m.BidComparisonMatrixComponent),
  },
  { path: 'rfqs/:id', pathMatch: 'full', redirectTo: '/procurement/rfqs/:id/matrix' },
  {
    path: 'contracts/:id/balance',
    data: {
      breadcrumb: 'SUPPLIER_REBATES.BLANKET_BALANCE',
      title: 'SUPPLIER_REBATES.BLANKET_BALANCE',
    },
    loadComponent: () =>
      import('./blanket-balance.component').then((m) => m.BlanketBalanceComponent),
  },
  {
    path: 'goods-receiving',
    data: { breadcrumb: 'NAV.GOODS_RECEIVING', title: 'GR.LIST.TITLE' },
    loadChildren: () =>
      import('../goods-receiving/goods-receiving.routes').then((m) => m.GOODS_RECEIVING_ROUTES),
  },
  {
    path: 'overdue-orders',
    data: { breadcrumb: 'purchases.overdue.title', title: 'purchases.overdue.title' },
    loadComponent: () =>
      import('./fulfilment/overdue-orders-page.component').then(
        (m) => m.OverdueOrdersPageComponent,
      ),
  },
  {
    path: 'dropshipments',
    data: { breadcrumb: 'purchases.dropship.title', title: 'purchases.dropship.title' },
    loadComponent: () =>
      import('./fulfilment/dropship-list-page.component').then((m) => m.DropshipListPageComponent),
  },
  {
    path: 'dropshipments/:id',
    data: { breadcrumb: 'purchases.dropship.title', title: 'purchases.dropship.title' },
    loadComponent: () =>
      import('./fulfilment/dropship-detail-page.component').then(
        (m) => m.DropshipDetailPageComponent,
      ),
  },
  {
    path: 'invoice-matching',
    data: { breadcrumb: 'NAV.PROCUREMENT_INVOICE_MATCHING' },
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: {
          breadcrumb: 'NAV.PROCUREMENT_INVOICE_MATCHING',
          title: 'PAGE_TITLE.PROCUREMENT_INVOICE_MATCHING',
        },
        loadComponent: () =>
          import('./invoice-matching/invoice-matching-workbench-page.component').then(
            (m) => m.InvoiceMatchingWorkbenchPageComponent,
          ),
      },
      {
        path: 'blocked',
        data: {
          breadcrumb: 'NAV.PROCUREMENT_INVOICE_MATCHING_BLOCKED',
          title: 'PAGE_TITLE.PROCUREMENT_INVOICE_MATCHING_BLOCKED',
        },
        loadComponent: () =>
          import('./invoice-matching/invoice-matching-blocked-page.component').then(
            (m) => m.InvoiceMatchingBlockedPageComponent,
          ),
      },
      {
        path: 'rules',
        data: {
          breadcrumb: 'NAV.PROCUREMENT_INVOICE_MATCHING_RULES',
          title: 'PAGE_TITLE.PROCUREMENT_INVOICE_MATCHING_RULES',
        },
        loadComponent: () =>
          import('./invoice-matching/tolerance-rules-page.component').then(
            (m) => m.ToleranceRulesPageComponent,
          ),
      },
      {
        path: 'grir-closing',
        data: {
          breadcrumb: 'NAV.PROCUREMENT_INVOICE_MATCHING_GRIR',
          title: 'PAGE_TITLE.PROCUREMENT_INVOICE_MATCHING_GRIR',
        },
        loadComponent: () =>
          import('./invoice-matching/grir-closing-page.component').then(
            (m) => m.GrIrClosingPageComponent,
          ),
      },
      {
        path: ':id',
        data: {
          breadcrumb: 'PAGE_TITLE.PROCUREMENT_INVOICE_MATCHING_DETAIL',
          title: 'PAGE_TITLE.PROCUREMENT_INVOICE_MATCHING_DETAIL',
        },
        loadComponent: () =>
          import('./invoice-matching/invoice-match-detail-page.component').then(
            (m) => m.InvoiceMatchDetailPageComponent,
          ),
      },
    ],
  },
  {
    path: 'srm',
    data: { breadcrumb: 'NAV.PROCUREMENT_SRM', title: 'PAGE_TITLE.PROCUREMENT_SRM' },
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: { breadcrumb: 'NAV.PROCUREMENT_SRM', title: 'PAGE_TITLE.PROCUREMENT_SRM' },
        loadComponent: () =>
          import('./srm/srm-dashboard-page.component').then((m) => m.SrmDashboardPageComponent),
      },
      {
        path: 'scorecards',
        data: {
          breadcrumb: 'NAV.PROCUREMENT_SRM_SCORECARDS',
          title: 'PAGE_TITLE.PROCUREMENT_SRM_SCORECARDS',
        },
        loadComponent: () =>
          import('./srm/supplier-scorecards-page.component').then(
            (m) => m.SupplierScorecardsPageComponent,
          ),
      },
    ],
  },
  {
    path: 'supplier-master',
    data: {
      breadcrumb: 'NAV.SUPPLIER_MASTER',
      title: 'PAGE_TITLE.SUPPLIER_MASTER',
    },
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: { breadcrumb: 'NAV.SUPPLIER_MASTER', title: 'PAGE_TITLE.SUPPLIER_MASTER' },
        loadComponent: () =>
          import('./supplier-master/supplier-registry-page.component').then(
            (m) => m.SupplierRegistryPageComponent,
          ),
      },
      {
        path: 'settings',
        data: {
          breadcrumb: 'NAV.SUPPLIER_MASTER_SETTINGS',
          title: 'PAGE_TITLE.SUPPLIER_MASTER_SETTINGS',
        },
        loadComponent: () =>
          import('./supplier-master/supplier-master-settings-page.component').then(
            (m) => m.SupplierMasterSettingsPageComponent,
          ),
      },
      {
        path: ':id',
        data: {
          breadcrumb: 'PAGE_TITLE.SUPPLIER_MASTER_DETAIL',
          title: 'PAGE_TITLE.SUPPLIER_MASTER_DETAIL',
        },
        loadComponent: () =>
          import('./supplier-master/supplier-detail-page.component').then(
            (m) => m.SupplierDetailPageComponent,
          ),
      },
    ],
  },
  {
    path: 'document-flow/:type/:id',
    data: { breadcrumb: 'srm.flow.title', title: 'srm.flow.title' },
    loadComponent: () =>
      import('./srm/document-flow-page.component').then((m) => m.DocumentFlowPageComponent),
  },
  procurementRoute('orders', 'Ordini & Ricevimenti', PROCUREMENT_ORDERS_PAGE),
  procurementRoute('admin', 'Regole & Analisi', PROCUREMENT_ADMIN_PAGE),
];
