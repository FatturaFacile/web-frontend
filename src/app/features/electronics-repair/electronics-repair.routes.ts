import { Routes } from '@angular/router';

/** Smartphone, PC and electronics repair shops (Mod 396). The parent route guards the module (see `app.routes.ts`). */
export const ELECTRONICS_REPAIR_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'board' },
  {
    path: 'intake',
    data: { breadcrumb: 'NAV.EREPAIR_INTAKE', title: 'PAGE_TITLE.EREPAIR_INTAKE' },
    loadComponent: () => import('./repair-intake.component').then((m) => m.RepairIntakeComponent),
  },
  {
    path: 'board',
    data: { breadcrumb: 'NAV.EREPAIR_BOARD', title: 'PAGE_TITLE.EREPAIR_BOARD' },
    loadComponent: () => import('./repair-board.component').then((m) => m.RepairBoardComponent),
  },
  {
    path: 'parts',
    data: { breadcrumb: 'NAV.EREPAIR_PARTS', title: 'PAGE_TITLE.EREPAIR_PARTS' },
    loadComponent: () => import('./repair-parts.component').then((m) => m.RepairPartsComponent),
  },
  {
    path: 'network',
    data: { breadcrumb: 'NAV.EREPAIR_NETWORK', title: 'PAGE_TITLE.EREPAIR_NETWORK' },
    loadComponent: () =>
      import('./repair-network.component').then((m) => m.RepairNetworkComponent),
  },
];
