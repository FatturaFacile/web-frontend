import { Routes } from '@angular/router';

/** `/wms/enterprise/*`: command center, warehouse map, load units, putaway, stock and ledger, dispatch. */
export const WMS_ENTERPRISE_ROUTES: Routes = [
  {
    path: 'center',
    data: { breadcrumb: 'NAV.WMS_ENT_CENTER', title: 'PAGE_TITLE.WMS_ENT_CENTER' },
    loadComponent: () => import('./command-center.component').then((m) => m.CommandCenterComponent),
  },
  {
    path: 'map',
    data: { breadcrumb: 'NAV.WMS_ENT_MAP', title: 'PAGE_TITLE.WMS_ENT_MAP' },
    loadComponent: () => import('./warehouse-map.component').then((m) => m.WarehouseMapComponent),
  },
  {
    path: 'load-units',
    data: { breadcrumb: 'NAV.WMS_ENT_UNITS', title: 'PAGE_TITLE.WMS_ENT_UNITS' },
    loadComponent: () => import('./load-units.component').then((m) => m.LoadUnitsComponent),
  },
  {
    path: 'putaway',
    data: { breadcrumb: 'NAV.WMS_ENT_PUTAWAY', title: 'PAGE_TITLE.WMS_ENT_PUTAWAY' },
    loadComponent: () =>
      import('./putaway-workbench.component').then((m) => m.PutawayWorkbenchComponent),
  },
  {
    path: 'stock',
    data: { breadcrumb: 'NAV.WMS_ENT_STOCK', title: 'PAGE_TITLE.WMS_ENT_STOCK' },
    loadComponent: () => import('./stock-ledger.component').then((m) => m.StockLedgerComponent),
  },
  {
    path: 'dispatch',
    data: { breadcrumb: 'NAV.WMS_ENT_DISPATCH', title: 'PAGE_TITLE.WMS_ENT_DISPATCH' },
    loadComponent: () => import('./dispatch.component').then((m) => m.DispatchComponent),
  },
  { path: '', pathMatch: 'full', redirectTo: 'center' },
];
