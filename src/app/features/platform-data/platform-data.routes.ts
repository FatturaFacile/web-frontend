import { Routes } from '@angular/router';
import { PLATFORM_FIGURES_PAGE } from './platform-figures.page';

/** `/platform/*`: the data explorer (server side tables, streaming and background exports and imports) and the company figures. */
export const PLATFORM_DATA_ROUTES: Routes = [
  {
    path: 'data',
    data: { breadcrumb: 'NAV.PLATFORM_DATA_EXPLORER', title: 'PAGE_TITLE.PLATFORM_DATA_EXPLORER' },
    loadComponent: () => import('./data-explorer.component').then((m) => m.DataExplorerComponent),
  },
  {
    path: 'figures',
    data: {
      breadcrumb: 'NAV.PLATFORM_FIGURES',
      title: 'PAGE_TITLE.PLATFORM_FIGURES',
      page: PLATFORM_FIGURES_PAGE,
    },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  { path: '', pathMatch: 'full', redirectTo: 'data' },
];
