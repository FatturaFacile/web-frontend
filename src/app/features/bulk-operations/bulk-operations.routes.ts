import { Routes } from '@angular/router';

/** `/bulk-operations/*`: operation history, guided import, bulk update and rollback, data quality and deduplication. */
export const BULK_OPERATIONS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.BULK_HISTORY', title: 'PAGE_TITLE.BULK_HISTORY' },
    loadComponent: () =>
      import('./pages/bulk-history-page.component').then((m) => m.BulkHistoryPageComponent),
  },
  {
    path: 'import',
    data: { breadcrumb: 'NAV.BULK_IMPORT', title: 'PAGE_TITLE.BULK_IMPORT' },
    loadComponent: () =>
      import('./pages/bulk-import-wizard-page.component').then(
        (m) => m.BulkImportWizardPageComponent,
      ),
  },
  {
    path: 'bulk-update',
    data: { breadcrumb: 'NAV.BULK_UPDATE', title: 'PAGE_TITLE.BULK_UPDATE' },
    loadComponent: () =>
      import('./pages/bulk-update-page.component').then((m) => m.BulkUpdatePageComponent),
  },
  {
    path: 'data-quality',
    data: { breadcrumb: 'NAV.BULK_QUALITY', title: 'PAGE_TITLE.BULK_QUALITY' },
    loadComponent: () =>
      import('./pages/bulk-quality-page.component').then((m) => m.BulkQualityPageComponent),
  },
];
