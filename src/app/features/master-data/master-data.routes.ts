import { Routes } from '@angular/router';

/** Master Data Management (Mod 145): the Deduplication Center. The parent route guards the module (see `app.routes.ts`). */
export const MASTER_DATA_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'deduplication',
  },
  {
    path: 'deduplication',
    data: { breadcrumb: 'NAV.MDM_DEDUP', title: 'PAGE_TITLE.MDM_DEDUP' },
    loadComponent: () =>
      import('./mdm-deduplication-center.component').then((m) => m.MdmDeduplicationCenterComponent),
  },
];
