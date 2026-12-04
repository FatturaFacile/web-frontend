import { Routes } from '@angular/router';

/**
 * Goods receipt and incoming quality control (Mod 047), mounted under `/procurement/goods-receiving` (see
 * `procurement.routes.ts`: the parent routes guard the session, the menu entry and the procurement module).
 * Static paths come before `:id`.
 */
export const GOODS_RECEIVING_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.GOODS_RECEIVING', title: 'GR.LIST.TITLE' },
    loadComponent: () => import('./gr-list.page').then((m) => m.GrListPageComponent),
  },
  {
    path: 'new',
    data: { breadcrumb: 'GR.WORKBENCH.TITLE', title: 'GR.WORKBENCH.TITLE' },
    loadComponent: () => import('./gr-workbench.page').then((m) => m.GrWorkbenchPageComponent),
  },
  {
    path: 'settings',
    data: { breadcrumb: 'GR.SETTINGS.TITLE', title: 'GR.SETTINGS.TITLE' },
    loadComponent: () => import('./gr-settings.page').then((m) => m.GrSettingsPageComponent),
  },
  {
    path: ':id/edit',
    data: { breadcrumb: 'GR.WORKBENCH.EDIT_TITLE', title: 'GR.WORKBENCH.EDIT_TITLE' },
    loadComponent: () => import('./gr-workbench.page').then((m) => m.GrWorkbenchPageComponent),
  },
  {
    path: ':id',
    data: { breadcrumb: 'GR.DETAIL.TITLE', title: 'GR.DETAIL.TITLE' },
    loadComponent: () => import('./gr-detail.page').then((m) => m.GrDetailPageComponent),
  },
];
