import { Routes } from '@angular/router';
import { PRESERVATION_EVIDENCE_PAGE } from './preservation-evidence.page';

export const DIGITAL_PRESERVATION_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./digital-preservation-shell.component').then(
        (m) => m.DigitalPreservationShellComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        data: { breadcrumb: 'PRESERVATION.TAB_DASHBOARD', title: 'PRESERVATION.TITLE' },
        loadComponent: () =>
          import('./preservation-dashboard.component').then(
            (m) => m.PreservationDashboardComponent,
          ),
      },
      {
        path: 'batches',
        data: { breadcrumb: 'PRESERVATION.TAB_BATCHES', title: 'PRESERVATION.TITLE' },
        loadComponent: () =>
          import('./preservation-batches.component').then((m) => m.PreservationBatchesComponent),
      },
      {
        path: 'exhibition',
        data: { breadcrumb: 'PRESERVATION.TAB_EXHIBITION', title: 'PRESERVATION.TITLE' },
        loadComponent: () =>
          import('./preservation-exhibition.component').then(
            (m) => m.PreservationExhibitionComponent,
          ),
      },
      {
        path: 'configuration',
        data: { breadcrumb: 'PRESERVATION.TAB_CONFIGURATION', title: 'PRESERVATION.TITLE' },
        loadComponent: () =>
          import('./preservation-configuration.component').then(
            (m) => m.PreservationConfigurationComponent,
          ),
      },
      {
        path: 'swiss',
        data: { breadcrumb: 'PRESERVATION.TAB_SWISS', title: 'PRESERVATION.TITLE' },
        loadComponent: () =>
          import('./swiss-integrity-panel.component').then((m) => m.SwissIntegrityPanelComponent),
      },
      {
        path: 'evidence',
        data: {
          breadcrumb: 'NAV.PRESERVATION_EVIDENCE',
          title: 'PAGE_TITLE.PRESERVATION_EVIDENCE',
          page: PRESERVATION_EVIDENCE_PAGE,
        },
        loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
      },
      {
        path: 'audit',
        data: { breadcrumb: 'PRESERVATION.TAB_AUDIT', title: 'PRESERVATION.TITLE' },
        loadComponent: () =>
          import('./preservation-audit.component').then((m) => m.PreservationAuditComponent),
      },
    ],
  },
];
