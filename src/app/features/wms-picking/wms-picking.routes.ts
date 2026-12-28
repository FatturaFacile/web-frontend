import { Routes } from '@angular/router';
import { WMS_PACKING_SESSIONS_PAGE } from './packing-sessions.page';

/** `/wms/picking/*`: wave console, wave detail, guided execution and settings. */
export const WMS_PICKING_ROUTES: Routes = [
  {
    path: 'waves',
    data: { breadcrumb: 'NAV.WMS_PICKING_WAVES', title: 'PAGE_TITLE.WMS_PICKING_WAVES' },
    loadComponent: () => import('./wave-console.component').then((m) => m.WaveConsoleComponent),
  },
  {
    path: 'waves/:id',
    data: { breadcrumb: 'NAV.WMS_PICKING_WAVE', title: 'PAGE_TITLE.WMS_PICKING_WAVE' },
    loadComponent: () => import('./wave-detail.component').then((m) => m.WaveDetailComponent),
  },
  {
    path: 'execute/:taskId',
    data: { breadcrumb: 'NAV.WMS_PICKING_EXECUTE', title: 'PAGE_TITLE.WMS_PICKING_EXECUTE' },
    loadComponent: () => import('./pick-execution.component').then((m) => m.PickExecutionComponent),
  },
  {
    path: 'settings',
    data: { breadcrumb: 'NAV.WMS_PICKING_SETTINGS', title: 'PAGE_TITLE.WMS_PICKING_SETTINGS' },
    loadComponent: () =>
      import('./picking-settings.component').then((m) => m.PickingSettingsComponent),
  },
  { path: '', pathMatch: 'full', redirectTo: 'waves' },
];

/** `/wms/packing/*`: the packing workbench and its sessions, the carton types and the pallets. */
export const WMS_PACKING_ROUTES: Routes = [
  {
    path: 'workbench',
    data: { breadcrumb: 'NAV.WMS_PACKING_WORKBENCH', title: 'PAGE_TITLE.WMS_PACKING_WORKBENCH' },
    loadComponent: () =>
      import('./packing-workbench.component').then((m) => m.PackingWorkbenchComponent),
  },
  {
    path: 'sessions',
    data: {
      breadcrumb: 'NAV.WMS_PACKING_SESSIONS',
      title: 'PAGE_TITLE.WMS_PACKING_SESSIONS',
      page: WMS_PACKING_SESSIONS_PAGE,
    },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  {
    path: 'carton-types',
    data: { breadcrumb: 'NAV.WMS_CARTON_TYPES', title: 'PAGE_TITLE.WMS_CARTON_TYPES' },
    loadComponent: () =>
      import('../wms-logistics/carton-types.component').then((m) => m.CartonTypesComponent),
  },
  {
    path: 'pallets',
    data: { breadcrumb: 'NAV.WMS_PALLET_BUILDS', title: 'PAGE_TITLE.WMS_PALLET_BUILDS' },
    loadComponent: () =>
      import('../wms-logistics/pallet-consolidation.component').then(
        (m) => m.PalletConsolidationComponent,
      ),
  },
  { path: '', pathMatch: 'full', redirectTo: 'workbench' },
];
