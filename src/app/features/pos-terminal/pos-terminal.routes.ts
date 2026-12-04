import { Routes } from '@angular/router';

/**
 * `/pos/*`: the omnichannel POS terminal (Mod 085). The terminal and the customer screen are public pages for the
 * application shell (full screen, no sidebar and header); the management pages render inside the ERP shell.
 */
export const POS_TERMINAL_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { publicPage: true, title: 'PAGE_TITLE.POS_TERMINAL' },
    loadComponent: () => import('./pos-terminal.page').then((m) => m.PosTerminalPageComponent),
  },
  {
    path: 'customer-display',
    data: { publicPage: true, title: 'PAGE_TITLE.POS_CUSTOMER_DISPLAY' },
    loadComponent: () =>
      import('./pos-customer-display.page').then((m) => m.PosCustomerDisplayPageComponent),
  },
  {
    path: 'terminals',
    data: { breadcrumb: 'NAV.POS_TERMINALS', title: 'PAGE_TITLE.POS_TERMINALS' },
    loadComponent: () => import('./pos-terminals.page').then((m) => m.PosTerminalsPageComponent),
  },
  {
    path: 'z-reports',
    data: { breadcrumb: 'NAV.POS_Z_REPORTS', title: 'PAGE_TITLE.POS_Z_REPORTS' },
    loadComponent: () => import('./pos-z-reports.page').then((m) => m.PosZReportsPageComponent),
  },
];
