import { Routes } from '@angular/router';

export const SCRAP_METAL_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./scrap-metal-dashboard.component').then((m) => m.ScrapMetalDashboardComponent),
  },
  {
    path: 'tickets',
    loadComponent: () =>
      import('./weighbridge-tickets.component').then((m) => m.WeighbridgeTicketsComponent),
  },
  {
    path: 'lme-fixing',
    loadComponent: () =>
      import('./lme-fixing.component').then((m) => m.LmeFixingComponent),
  },
  {
    path: 'purchase-receipts',
    loadComponent: () =>
      import('./purchase-receipts.component').then((m) => m.PurchaseReceiptsComponent),
  },
];
