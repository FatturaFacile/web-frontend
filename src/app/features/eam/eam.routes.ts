import { Routes } from '@angular/router';

/**
 * Industrial EAM / CMMS (Mod 149, issue #395): KPI cockpit, functional asset hierarchy, preventive plans, work orders,
 * maintenance vs production calendar, critical MRO spares and the regulatory safety register. The parent route guards the
 * module (see `app.routes.ts`); the shell keeps the section tabs and the breakdown quick action visible on every screen.
 */
export const EAM_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./eam-shell.component').then((m) => m.EamShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        data: { breadcrumb: 'NAV.EAM_DASHBOARD', title: 'PAGE_TITLE.EAM_DASHBOARD' },
        loadComponent: () =>
          import('./eam-dashboard.component').then((m) => m.EamDashboardComponent),
      },
      {
        path: 'assets',
        data: { breadcrumb: 'NAV.EAM_ASSETS', title: 'PAGE_TITLE.EAM_ASSETS' },
        loadComponent: () => import('./eam-assets.component').then((m) => m.EamAssetsComponent),
      },
      {
        path: 'plans',
        data: { breadcrumb: 'NAV.EAM_PLANS', title: 'PAGE_TITLE.EAM_PLANS' },
        loadComponent: () => import('./eam-plans.component').then((m) => m.EamPlansComponent),
      },
      {
        path: 'work-orders',
        data: { breadcrumb: 'NAV.EAM_WORK_ORDERS', title: 'PAGE_TITLE.EAM_WORK_ORDERS' },
        loadComponent: () =>
          import('./eam-work-orders.component').then((m) => m.EamWorkOrdersComponent),
      },
      {
        path: 'calendar',
        data: { breadcrumb: 'NAV.EAM_CALENDAR', title: 'PAGE_TITLE.EAM_CALENDAR' },
        loadComponent: () => import('./eam-calendar.component').then((m) => m.EamCalendarComponent),
      },
      {
        path: 'spares',
        data: { breadcrumb: 'NAV.EAM_SPARES', title: 'PAGE_TITLE.EAM_SPARES' },
        loadComponent: () => import('./eam-spares.component').then((m) => m.EamSparesComponent),
      },
      {
        path: 'safety-register',
        data: { breadcrumb: 'NAV.EAM_SAFETY_REGISTER', title: 'PAGE_TITLE.EAM_SAFETY_REGISTER' },
        loadComponent: () =>
          import('./eam-safety-register.component').then((m) => m.EamSafetyRegisterComponent),
      },
    ],
  },
];
