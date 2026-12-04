import { Routes } from '@angular/router';

/**
 * Quality inspection, tolerance checks, NCR and 8D / CAPA (Mod 066). The pages are children of the `quality` route
 * (see `quality.routes.ts`), which guards the module, so the paths below are `/quality/<path>`.
 */
export const QUALITY_INSPECTION_ROUTES: Routes = [
  {
    path: 'control-plans',
    data: { breadcrumb: 'NAV.QI_CONTROL_PLANS', title: 'PAGE_TITLE.QI_CONTROL_PLANS' },
    loadComponent: () => import('./control-plans.component').then((m) => m.ControlPlansComponent),
  },
  {
    path: 'inspections',
    data: { breadcrumb: 'NAV.QI_INSPECTIONS', title: 'PAGE_TITLE.QI_INSPECTIONS' },
    loadComponent: () => import('./inspections.component').then((m) => m.InspectionsComponent),
  },
  {
    path: 'inspections/:id',
    data: { breadcrumb: 'NAV.QI_INSPECTIONS', title: 'PAGE_TITLE.QI_INSPECTIONS' },
    loadComponent: () =>
      import('./inspection-entry.component').then((m) => m.InspectionEntryComponent),
  },
  {
    path: 'spc-charts',
    data: { breadcrumb: 'NAV.QI_SPC_CHARTS', title: 'PAGE_TITLE.QI_SPC_CHARTS' },
    loadComponent: () => import('./spc.component').then((m) => m.SpcComponent),
  },
  {
    path: 'ncrs',
    data: { breadcrumb: 'NAV.QI_NCR_BOARD', title: 'PAGE_TITLE.QI_NCR_BOARD' },
    loadComponent: () => import('./ncr-board.component').then((m) => m.NcrBoardComponent),
  },
  {
    path: 'eight-d',
    data: { breadcrumb: 'NAV.QI_EIGHT_D', title: 'PAGE_TITLE.QI_EIGHT_D' },
    loadComponent: () => import('./eight-d-board.component').then((m) => m.EightDBoardComponent),
  },
  {
    path: 'eight-d/:id',
    data: { breadcrumb: 'NAV.QI_EIGHT_D', title: 'PAGE_TITLE.QI_EIGHT_D' },
    loadComponent: () =>
      import('./eight-d-workspace.component').then((m) => m.EightDWorkspaceComponent),
  },
  {
    path: 'copq',
    data: { breadcrumb: 'NAV.QI_COPQ', title: 'PAGE_TITLE.QI_COPQ' },
    loadComponent: () => import('./copq.component').then((m) => m.CopqComponent),
  },
];

/** The sidebar entries of the module in menu order: key, route and icon. */
export const QUALITY_INSPECTION_MENU: readonly { key: string; route: string; icon: string }[] = [
  { key: 'NAV.QI_CONTROL_PLANS', route: '/quality/control-plans', icon: 'fa-solid fa-list-check' },
  {
    key: 'NAV.QI_INSPECTIONS',
    route: '/quality/inspections',
    icon: 'fa-solid fa-magnifying-glass-chart',
  },
  { key: 'NAV.QI_SPC_CHARTS', route: '/quality/spc-charts', icon: 'fa-solid fa-chart-area' },
  { key: 'NAV.QI_NCR_BOARD', route: '/quality/ncrs', icon: 'fa-solid fa-triangle-exclamation' },
  { key: 'NAV.QI_EIGHT_D', route: '/quality/eight-d', icon: 'fa-solid fa-diagram-project' },
  { key: 'NAV.QI_COPQ', route: '/quality/copq', icon: 'fa-solid fa-coins' },
];
