import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { PLUGINS_MODULE } from './plugins.util';

const GUARD = [moduleGuard(PLUGINS_MODULE)];

/** Plugin framework and extension marketplace (Mod 106). The parent route (see `app.routes.ts`) guards the session and the feature flag. */
export const PLUGINS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.PLUGINS_CATALOG', title: 'PAGE_TITLE.PLUGINS_CATALOG' },
    loadComponent: () =>
      import('./marketplace-catalog.component').then((m) => m.MarketplaceCatalogComponent),
  },
  {
    path: 'installed',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.PLUGINS_INSTALLED', title: 'PAGE_TITLE.PLUGINS_INSTALLED' },
    loadComponent: () =>
      import('./installed-plugins.component').then((m) => m.InstalledPluginsComponent),
  },
];
