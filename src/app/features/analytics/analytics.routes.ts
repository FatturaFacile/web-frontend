import { Routes } from '@angular/router';
import { moduleGuard } from '@core';
import { ANALYTICS_ADMIN_PAGE } from './analytics-admin.page';

export const ANALYTICS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.ANALYTICS_KPIS', title: 'NAV.ANALYTICS_KPIS' },
    loadComponent: () => import('./analytics.component').then((m) => m.AnalyticsComponent),
  },
  {
    path: 'designer',
    canActivate: [moduleGuard('analytics', 'read')],
    data: { breadcrumb: 'NAV.ANALYTICS_DESIGNER', title: 'NAV.ANALYTICS_DESIGNER' },
    loadComponent: () =>
      import('./report-designer.component').then((m) => m.ReportDesignerComponent),
  },
  {
    path: 'reports',
    canActivate: [moduleGuard('analytics', 'read')],
    data: { breadcrumb: 'NAV.ANALYTICS_REPORTS', title: 'NAV.ANALYTICS_REPORTS' },
    loadComponent: () =>
      import('./studio/reports-hub.component').then((m) => m.ReportsHubComponent),
  },
  {
    path: 'reports/designer',
    canActivate: [moduleGuard('analytics', 'read')],
    data: { breadcrumb: 'NAV.ANALYTICS_DESIGNER', title: 'NAV.ANALYTICS_DESIGNER' },
    loadComponent: () =>
      import('./studio/report-studio.component').then((m) => m.ReportStudioComponent),
  },
  {
    path: 'reports/designer/:id',
    canActivate: [moduleGuard('analytics', 'read')],
    data: { breadcrumb: 'NAV.ANALYTICS_DESIGNER', title: 'NAV.ANALYTICS_DESIGNER' },
    loadComponent: () =>
      import('./studio/report-studio.component').then((m) => m.ReportStudioComponent),
  },
  {
    path: 'exports',
    canActivate: [moduleGuard('analytics', 'read')],
    data: { breadcrumb: 'NAV.ANALYTICS_EXPORTS', title: 'NAV.ANALYTICS_EXPORTS' },
    loadComponent: () =>
      import('./export-schedules.component').then((m) => m.ExportSchedulesComponent),
  },
  {
    path: 'snapshots',
    canActivate: [moduleGuard('analytics', 'read')],
    data: { breadcrumb: 'NAV.ANALYTICS_SNAPSHOTS', title: 'NAV.ANALYTICS_SNAPSHOTS' },
    loadComponent: () => import('./kpi-snapshots.component').then((m) => m.KpiSnapshotsComponent),
  },
  {
    path: 'admin',
    canActivate: [moduleGuard('analytics', 'read')],
    data: {
      breadcrumb: 'NAV.ANALYTICS_ADMIN',
      title: 'PAGE_TITLE.ANALYTICS_ADMIN',
      page: ANALYTICS_ADMIN_PAGE,
    },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  {
    path: 'executive-dss',
    canActivate: [moduleGuard('bi_dss', 'read')],
    data: { breadcrumb: 'EXEC_DSS.NAV', title: 'EXEC_DSS.TITLE' },
    loadComponent: () => import('./dss/executive-dss.component').then((m) => m.ExecutiveDssComponent),
  },
];
