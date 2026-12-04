import { Routes } from '@angular/router';
import { WMS_SCANNING_ROUTES } from '../wms-scanning/wms-scanning.routes';
import { WMS_CROSS_DOCK_PAGE, WMS_DOCKS_PAGE, WMS_SLOTTING_PAGE, WMS_TASKS_PAGE } from './wms.pages';
import { WMS_VLM_PAGE } from './wms-vlm.pages';

const pageRoute = (path: string, breadcrumb: string, title: string, page: object) => ({
  path,
  data: { breadcrumb, title, page },
  loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
});

export const WMS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.WMS_DASHBOARD', title: 'PAGE_TITLE.WMS_DASHBOARD' },
    loadComponent: () => import('./wms-dashboard.component').then((m) => m.WmsDashboardComponent),
  },
  pageRoute('tasks', 'NAV.WMS_TASKS', 'PAGE_TITLE.WMS_TASKS', WMS_TASKS_PAGE),
  pageRoute('slotting', 'NAV.WMS_SLOTTING', 'PAGE_TITLE.WMS_SLOTTING', WMS_SLOTTING_PAGE),
  pageRoute('cross-dock', 'NAV.WMS_CROSS_DOCK', 'PAGE_TITLE.WMS_CROSS_DOCK', WMS_CROSS_DOCK_PAGE),
  {
    path: 'cross-dock-adr',
    data: { breadcrumb: 'NAV.WMS_CROSS_DOCK_ADR', title: 'PAGE_TITLE.WMS_CROSS_DOCK_ADR' },
    loadComponent: () => import('./wms-cross-dock-adr.component').then((m) => m.WmsCrossDockAdrComponent),
  },
  pageRoute('docks', 'NAV.WMS_DOCKS', 'PAGE_TITLE.WMS_DOCKS', WMS_DOCKS_PAGE),
  pageRoute('vlm', 'NAV.WMS_VLM', 'PAGE_TITLE.WMS_VLM', WMS_VLM_PAGE),
  {
    path: 'picking',
    data: { breadcrumb: 'NAV.WMS_PICKING' },
    loadChildren: () => import('../wms-picking/wms-picking.routes').then((m) => m.WMS_PICKING_ROUTES),
  },
  {
    path: 'enterprise',
    data: { breadcrumb: 'NAV.WMS_ENT' },
    loadChildren: () =>
      import('../wms-enterprise/wms-enterprise.routes').then((m) => m.WMS_ENTERPRISE_ROUTES),
  },
  {
    path: 'inventory-optimization',
    loadChildren: () =>
      import('../inventory-optimization/inventory-optimization.routes').then(
        (m) => m.INVENTORY_OPTIMIZATION_ROUTES,
      ),
  },
  {
    path: 'packing',
    data: { breadcrumb: 'NAV.WMS_PACKING' },
    loadChildren: () => import('../wms-picking/wms-picking.routes').then((m) => m.WMS_PACKING_ROUTES),
  },
  ...WMS_SCANNING_ROUTES,
];
