import { Routes } from '@angular/router';
import { platformAdminGuard } from '../../core/auth/auth.guard';

/** Observability (issues #448 and #261). The parent route requires a signed-in user; everything but the connector status is for platform administrators. */
export const OBSERVABILITY_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'connectors' },
  {
    path: 'signals',
    canActivate: [platformAdminGuard],
    data: { breadcrumb: 'NAV.OBSERVABILITY_SIGNALS', title: 'PAGE_TITLE.OBSERVABILITY_SIGNALS' },
    loadComponent: () => import('./golden-signals-page.component').then((m) => m.GoldenSignalsPageComponent),
  },
  {
    path: 'explorer',
    canActivate: [platformAdminGuard],
    data: { breadcrumb: 'NAV.OBSERVABILITY_EXPLORER', title: 'PAGE_TITLE.OBSERVABILITY_EXPLORER' },
    loadComponent: () => import('./explorer-page.component').then((m) => m.ExplorerPageComponent),
  },
  {
    path: 'alerting',
    canActivate: [platformAdminGuard],
    data: { breadcrumb: 'NAV.OBSERVABILITY_ALERTING', title: 'PAGE_TITLE.OBSERVABILITY_ALERTING' },
    loadComponent: () => import('./alerting-page.component').then((m) => m.AlertingPageComponent),
  },
  {
    path: 'profiler',
    canActivate: [platformAdminGuard],
    data: {
      breadcrumb: 'NAV.OBSERVABILITY_PROFILER',
      title: 'PAGE_TITLE.OBSERVABILITY_PROFILER',
    },
    loadComponent: () => import('./profiler-page.component').then((m) => m.ProfilerPageComponent),
  },
  {
    path: 'connectors',
    data: {
      breadcrumb: 'NAV.CONNECTOR_STATUS',
      title: 'PAGE_TITLE.CONNECTOR_STATUS',
    },
    loadComponent: () =>
      import('./connector-status-page.component').then((m) => m.ConnectorStatusPageComponent),
  },
];
