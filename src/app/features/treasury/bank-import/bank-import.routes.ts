import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { BANK_IMPORT_MODULE } from './bank-import.util';

/**
 * Universal bank statement import (Mod 210), under `/treasury/bank-import`. The parent routes guard the session and the
 * menu; the pages need the same access to the treasury module as the other treasury pages.
 */
export const BANK_IMPORT_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [moduleGuard(BANK_IMPORT_MODULE)],
    data: { breadcrumb: 'NAV.BANK_IMPORT', title: 'PAGE_TITLE.BANK_IMPORT' },
    loadComponent: () =>
      import('./bank-import-wizard.page').then((m) => m.BankImportWizardPageComponent),
  },
  {
    path: 'profiles',
    canActivate: [moduleGuard(BANK_IMPORT_MODULE)],
    data: { breadcrumb: 'NAV.BANK_IMPORT_PROFILES', title: 'PAGE_TITLE.BANK_IMPORT_PROFILES' },
    loadComponent: () =>
      import('./bank-import-manage.page').then((m) => m.BankImportManagePageComponent),
  },
];
