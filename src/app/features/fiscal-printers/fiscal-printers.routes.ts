import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { FISCAL_PRINTERS_MODULE } from './fiscal-printers.util';

const GUARDS = [moduleGuard(FISCAL_PRINTERS_MODULE)];

/** Fiscal printers, Italian RT / Swiss EFT receipts and daily Z closures (Mod 086). The parent route (see `app.routes.ts`) guards the session and the feature flag. */
export const FISCAL_PRINTERS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'devices' },
  {
    path: 'devices',
    canActivate: GUARDS,
    data: {
      breadcrumb: 'NAV.FISCAL_PRINTERS_DEVICES',
      title: 'PAGE_TITLE.FISCAL_PRINTERS_DEVICES',
    },
    loadComponent: () => import('./fp-devices.component').then((m) => m.FpDevicesComponent),
  },
  {
    path: 'receipts',
    canActivate: GUARDS,
    data: {
      breadcrumb: 'NAV.FISCAL_PRINTERS_RECEIPTS',
      title: 'PAGE_TITLE.FISCAL_PRINTERS_RECEIPTS',
    },
    loadComponent: () => import('./fp-receipts.component').then((m) => m.FpReceiptsComponent),
  },
  {
    path: 'closures',
    canActivate: GUARDS,
    data: {
      breadcrumb: 'NAV.FISCAL_PRINTERS_CLOSURES',
      title: 'PAGE_TITLE.FISCAL_PRINTERS_CLOSURES',
    },
    loadComponent: () => import('./fp-closures.component').then((m) => m.FpClosuresComponent),
  },
];
