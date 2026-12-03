import { Routes } from '@angular/router';

/** Bills of exchange and checks portfolio (Mod 229). The parent route guards the module (see `app.routes.ts`). */
export const BILLS_PORTFOLIO_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.BILLS_PORTFOLIO_VAULT',
      title: 'PAGE_TITLE.BILLS_PORTFOLIO_VAULT',
    },
    loadComponent: () => import('./portfolio.component').then((m) => m.PortfolioComponent),
  },
  {
    path: 'lists',
    data: {
      breadcrumb: 'NAV.BILLS_PORTFOLIO_LISTS',
      title: 'PAGE_TITLE.BILLS_PORTFOLIO_LISTS',
    },
    loadComponent: () => import('./lists.component').then((m) => m.ListsComponent),
  },
  {
    path: 'protests',
    data: {
      breadcrumb: 'NAV.BILLS_PORTFOLIO_PROTESTS',
      title: 'PAGE_TITLE.BILLS_PORTFOLIO_PROTESTS',
    },
    loadComponent: () => import('./protests.component').then((m) => m.ProtestsComponent),
  },
  {
    path: 'settings',
    data: {
      breadcrumb: 'NAV.BILLS_PORTFOLIO_SETTINGS',
      title: 'PAGE_TITLE.BILLS_PORTFOLIO_SETTINGS',
    },
    loadComponent: () => import('./settings.component').then((m) => m.SettingsComponent),
  },
];
