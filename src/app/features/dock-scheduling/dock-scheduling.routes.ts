import { Routes } from '@angular/router';

/**
 * Dock scheduling and yard management (Mod 237): scheduler, loading dock configurator, live yard and gatehouse board, dwell time compliance and
 * the full-screen yard display. The parent route guards the module (see `app.routes.ts`); the public carrier portal and the gatehouse kiosk are
 * declared there too, outside the guarded module and the application shell.
 */
export const DOCK_SCHEDULING_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'scheduler' },
  {
    path: 'scheduler',
    data: { breadcrumb: 'NAV.DOCK_SCHEDULER', title: 'PAGE_TITLE.DOCK_SCHEDULER' },
    loadComponent: () => import('./dock-scheduler.component').then((m) => m.DockSchedulerComponent),
  },
  {
    path: 'docks',
    data: { breadcrumb: 'NAV.DOCK_CONFIG', title: 'PAGE_TITLE.DOCK_CONFIG' },
    loadComponent: () =>
      import('./dock-configurator.component').then((m) => m.DockConfiguratorComponent),
  },
  {
    path: 'yard',
    data: { breadcrumb: 'NAV.DOCK_YARD', title: 'PAGE_TITLE.DOCK_YARD' },
    loadComponent: () => import('./yard-board.component').then((m) => m.YardBoardComponent),
  },
  {
    // Full-screen LED / TV display: no application shell (`publicPage`), still behind the login of the parent route.
    path: 'yard-display',
    data: {
      publicPage: true,
      breadcrumb: 'NAV.DOCK_YARD_DISPLAY',
      title: 'PAGE_TITLE.DOCK_YARD_DISPLAY',
    },
    loadComponent: () => import('./yard-display.component').then((m) => m.YardDisplayComponent),
  },
  {
    path: 'dwell',
    data: { breadcrumb: 'NAV.DOCK_DWELL', title: 'PAGE_TITLE.DOCK_DWELL' },
    loadComponent: () =>
      import('./dwell-compliance.component').then((m) => m.DwellComplianceComponent),
  },
];
