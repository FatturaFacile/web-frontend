import { Routes } from '@angular/router';
import { GELATO_CATALOG_PAGE } from './gelato-catalog.page';

export const GELATO_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.GELATO_WORKBENCH', title: 'PAGE_TITLE.GELATO' },
    loadComponent: () => import('./gelato-workbench.component').then((m) => m.GelatoWorkbenchComponent),
  },
  {
    path: 'lots',
    data: { breadcrumb: 'NAV.GELATO_LOTS', title: 'PAGE_TITLE.GELATO' },
    loadComponent: () => import('./gelato-lots.component').then((m) => m.GelatoLotsComponent),
  },
  {
    path: 'catalog',
    data: { breadcrumb: 'NAV.GELATO_CATALOG', title: 'PAGE_TITLE.GELATO_CATALOG', page: GELATO_CATALOG_PAGE },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  {
    path: 'ganache',
    data: { breadcrumb: 'NAV.GELATO_GANACHE', title: 'PAGE_TITLE.GELATO' },
    loadComponent: () => import('./gelato-ganache.component').then((m) => m.GelatoGanacheComponent),
  },
  {
    path: 'showcase',
    data: { breadcrumb: 'NAV.GELATO_SHOWCASE', title: 'PAGE_TITLE.GELATO' },
    loadComponent: () => import('./gelato-showcase.component').then((m) => m.GelatoShowcaseComponent),
  },
];
