import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { PAGOPA_EBILL_MODULE } from './pagopa-ebill.util';

/** PagoPA national node and Swiss eBill hub (Mod 351). The parent route (see `app.routes.ts`) guards the session and the feature flag. */
export const PAGOPA_EBILL_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [moduleGuard(PAGOPA_EBILL_MODULE)],
    data: { breadcrumb: 'NAV.PAGOPA_COCKPIT', title: 'PAGE_TITLE.PAGOPA_COCKPIT' },
    loadComponent: () =>
      import('./pagopa-cockpit.component').then((m) => m.PagoPaCockpitComponent),
  },
  {
    path: 'pagopa-config',
    canActivate: [moduleGuard(PAGOPA_EBILL_MODULE)],
    data: { breadcrumb: 'NAV.PAGOPA_CONFIG', title: 'PAGE_TITLE.PAGOPA_CONFIG' },
    loadComponent: () => import('./pagopa-config.component').then((m) => m.PagoPaConfigComponent),
  },
  {
    path: 'ebill',
    canActivate: [moduleGuard(PAGOPA_EBILL_MODULE)],
    data: { breadcrumb: 'NAV.EBILL_HUB', title: 'PAGE_TITLE.EBILL_HUB' },
    loadComponent: () => import('./ebill-hub.component').then((m) => m.EbillHubComponent),
  },
];
