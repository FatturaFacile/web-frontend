import { Routes } from '@angular/router';

/** Packaging and environmental contributions (Mod 151): returnable containers, periodic declarations, tariff tables and the container master. The parent route guards the module (see `app.routes.ts`). */
export const PACKAGING_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'returnables' },
  {
    path: 'returnables',
    data: { breadcrumb: 'NAV.PACKAGING_RETURNABLES', title: 'PAGE_TITLE.PACKAGING_RETURNABLES' },
    loadComponent: () => import('./returnables.component').then((m) => m.ReturnablesComponent),
  },
  {
    path: 'declarations',
    data: { breadcrumb: 'NAV.PACKAGING_DECLARATIONS', title: 'PAGE_TITLE.PACKAGING_DECLARATIONS' },
    loadComponent: () => import('./declarations.component').then((m) => m.DeclarationsComponent),
  },
  {
    path: 'tariffs',
    data: { breadcrumb: 'NAV.PACKAGING_TARIFFS', title: 'PAGE_TITLE.PACKAGING_TARIFFS' },
    loadComponent: () => import('./tariffs.component').then((m) => m.TariffsComponent),
  },
  {
    path: 'containers',
    data: { breadcrumb: 'NAV.PACKAGING_CONTAINERS', title: 'PAGE_TITLE.PACKAGING_CONTAINERS' },
    loadComponent: () => import('./containers.component').then((m) => m.ContainersComponent),
  },
];
