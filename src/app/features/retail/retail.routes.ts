import { Routes } from '@angular/router';
import { RETAIL_POS_ADMIN_PAGE } from './back-office/pos-admin.page';

export const RETAIL_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'BREADCRUMB.VENDITA_AL_BANCO_AND_POS', title: 'PAGE_TITLE.VENDITA_AL_BANCO' },
    loadComponent: () =>
      import('./retail.component').then((m) => m.RetailComponent),
  },
  {
    path: 'register',
    data: { breadcrumb: 'RES.PAGE.RETAIL_REGISTER', title: 'RES.PAGE.RETAIL_REGISTER' },
    loadComponent: () => import('./pos/pos-register.page').then((m) => m.PosRegisterComponent),
  },
  {
    path: 'sessions',
    data: { breadcrumb: 'RES.PAGE.RETAIL_SESSIONS', title: 'RES.PAGE.RETAIL_SESSIONS' },
    loadComponent: () => import('./sessions/pos-sessions.page').then((m) => m.PosSessionsComponent),
  },
  {
    path: 'terminals',
    data: { breadcrumb: 'RES.PAGE.RETAIL_TERMINALS', title: 'RES.PAGE.RETAIL_TERMINALS' },
    loadComponent: () => import('./terminals/pos-terminals.page').then((m) => m.PosTerminalsComponent),
  },
  {
    path: 'omnichannel',
    data: { breadcrumb: 'RES.PAGE.RETAIL_OMNICHANNEL', title: 'RES.PAGE.RETAIL_OMNICHANNEL' },
    loadComponent: () => import('./omnichannel/omnichannel-hub.page').then((m) => m.OmnichannelHubComponent),
  },
  {
    path: 'cashier',
    data: { breadcrumb: 'RES.PAGE.RETAIL_CASHIER', title: 'RES.PAGE.RETAIL_CASHIER' },
    loadComponent: () => import('./cashier/cashier.page').then((m) => m.CashierComponent),
  },
  {
    path: 'pos-admin',
    data: { breadcrumb: 'RES.PAGE.RETAIL_POS_ADMIN', title: 'RES.PAGE.RETAIL_POS_ADMIN', page: RETAIL_POS_ADMIN_PAGE },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
];
