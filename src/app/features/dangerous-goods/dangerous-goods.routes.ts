import { Routes } from '@angular/router';

/** Dangerous goods (Mod 236): UN catalogue, 1,000 point simulator, SDS dispatch ledger and ADR drivers / vehicles. The parent route guards the module (see `app.routes.ts`). */
export const DANGEROUS_GOODS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'catalog' },
  {
    path: 'catalog',
    data: { breadcrumb: 'NAV.ADR_CATALOG', title: 'PAGE_TITLE.ADR_CATALOG' },
    loadComponent: () => import('./adr-catalog.component').then((m) => m.AdrCatalogComponent),
  },
  {
    path: 'simulator',
    data: { breadcrumb: 'NAV.ADR_SIMULATOR', title: 'PAGE_TITLE.ADR_SIMULATOR' },
    loadComponent: () => import('./adr-simulator.component').then((m) => m.AdrSimulatorComponent),
  },
  {
    path: 'ledger',
    data: { breadcrumb: 'NAV.ADR_LEDGER', title: 'PAGE_TITLE.ADR_LEDGER' },
    loadComponent: () => import('./adr-ledger.component').then((m) => m.AdrLedgerComponent),
  },
  {
    path: 'equipment',
    data: { breadcrumb: 'NAV.ADR_EQUIPMENT', title: 'PAGE_TITLE.ADR_EQUIPMENT' },
    loadComponent: () => import('./adr-equipment.component').then((m) => m.AdrEquipmentComponent),
  },
];
