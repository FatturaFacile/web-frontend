import { Routes } from '@angular/router';

/** `/wms/inventory-optimization`: ABC/XYZ matrix, dynamic safety stock, branch balancing and working capital simulator. */
export const INVENTORY_OPTIMIZATION_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.WMS_INVENTORY_OPTIMIZATION',
      title: 'PAGE_TITLE.WMS_INVENTORY_OPTIMIZATION',
    },
    loadComponent: () =>
      import('./inventory-optimization.component').then((m) => m.InventoryOptimizationComponent),
  },
];
