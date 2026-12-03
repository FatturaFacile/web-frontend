import { Routes } from '@angular/router';
import { moduleGuard } from '@core';
import { OMNICHANNEL_MODULE } from './omnichannel.util';

export const OMNICHANNEL_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inbox' },
  {
    path: 'inbox',
    canActivate: [moduleGuard(OMNICHANNEL_MODULE)],
    data: { breadcrumb: 'NAV.OMNICHANNEL_INBOX', titleKey: 'NAV.OMNICHANNEL_INBOX' },
    loadComponent: () => import('./inbox/omnichannel-inbox.component').then((m) => m.OmnichannelInboxComponent),
  },
];
