import { Routes } from '@angular/router';

export const ACCOUNTING_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'ledger',
  },
  {
    path: 'ledger',
    data: { breadcrumb: 'BREADCRUMB.CONTABILITA_AND_FISCALE', title: 'PAGE_TITLE.CONTABILITA_DUAL_LEDGER' },
    loadComponent: () =>
      import('./accounting.component').then((m) => m.AccountingComponent),
  },
  {
    path: 'tax/stamp-duty',
    data: { breadcrumb: 'ACCOUNTING.TAX.STAMP.TITLE', title: 'ACCOUNTING.TAX.STAMP.TITLE' },
    loadComponent: () =>
      import('./tax/stamp-duty-report.component').then((m) => m.StampDutyReportComponent),
  },
  {
    path: 'tax/withholdings',
    data: { breadcrumb: 'ACCOUNTING.TAX.WITHHOLDING.TITLE', title: 'ACCOUNTING.TAX.WITHHOLDING.TITLE' },
    loadComponent: () =>
      import('./tax/withholding-report.component').then((m) => m.WithholdingReportComponent),
  },
  {
    path: 'tax/enasarco',
    data: { breadcrumb: 'ACCOUNTING.TAX.ENASARCO.TITLE', title: 'ACCOUNTING.TAX.ENASARCO.TITLE' },
    loadComponent: () =>
      import('./tax/enasarco-status.component').then((m) => m.EnasarcoStatusComponent),
  },
  {
    path: 'tax/engine',
    data: { breadcrumb: 'TAX_ENGINE.TITLE', title: 'TAX_ENGINE.TITLE' },
    loadComponent: () =>
      import('./tax-engine/tax-engine-dashboard.component').then(
        (m) => m.TaxEngineDashboardComponent,
      ),
  },
];
