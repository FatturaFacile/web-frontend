import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { ARUBA_MODULE, ARUBA_SETTINGS_MODULE } from './aruba.util';

/** The pages of the invoices need the invoicing module; the connection settings need the system module (the API enforces both). */
const INVOICING = [moduleGuard(ARUBA_MODULE, 'read')];
const SETTINGS = [moduleGuard(ARUBA_SETTINGS_MODULE, 'read')];

/** Aruba Fatturazione Elettronica API v2. The parent route (see `app.routes.ts`) guards the session. */
export const ARUBA_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'sent' },
  {
    path: 'sent',
    canActivate: INVOICING,
    data: { breadcrumb: 'NAV.ARUBA_SENT', title: 'PAGE_TITLE.ARUBA_SENT' },
    loadComponent: () => import('./aruba-sent.component').then((m) => m.ArubaSentComponent),
  },
  {
    path: 'received',
    canActivate: INVOICING,
    data: { breadcrumb: 'NAV.ARUBA_RECEIVED', title: 'PAGE_TITLE.ARUBA_RECEIVED' },
    loadComponent: () => import('./aruba-received.component').then((m) => m.ArubaReceivedComponent),
  },
  {
    path: 'financial',
    canActivate: INVOICING,
    data: { breadcrumb: 'NAV.ARUBA_FINANCIAL', title: 'PAGE_TITLE.ARUBA_FINANCIAL' },
    loadComponent: () =>
      import('./aruba-financial.component').then((m) => m.ArubaFinancialComponent),
  },
  {
    path: 'simulator',
    canActivate: SETTINGS,
    data: { breadcrumb: 'NAV.ARUBA_SIMULATOR', title: 'PAGE_TITLE.ARUBA_SIMULATOR' },
    loadComponent: () =>
      import('./aruba-simulator.component').then((m) => m.ArubaSimulatorComponent),
  },
  {
    path: 'settings',
    canActivate: SETTINGS,
    data: { breadcrumb: 'NAV.ARUBA_SETTINGS', title: 'PAGE_TITLE.ARUBA_SETTINGS' },
    loadComponent: () => import('./aruba-settings.component').then((m) => m.ArubaSettingsComponent),
  },
];
