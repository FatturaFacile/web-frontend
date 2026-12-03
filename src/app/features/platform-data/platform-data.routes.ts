import { Routes } from '@angular/router';

/** `/platform/*`: the data explorer (server side tables, streaming and background exports and imports). */
export const PLATFORM_DATA_ROUTES: Routes = [
  {
    path: 'data',
    data: { breadcrumb: 'NAV.PLATFORM_DATA_EXPLORER', title: 'PAGE_TITLE.PLATFORM_DATA_EXPLORER' },
    loadComponent: () => import('./data-explorer.component').then((m) => m.DataExplorerComponent),
  },
  { path: '', pathMatch: 'full', redirectTo: 'data' },
];
