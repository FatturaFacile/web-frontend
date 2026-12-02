import { Routes } from '@angular/router';
import { CertifiedMailConfigStore } from './certified-mail-config.store';
import { CertifiedMailStore } from './certified-mail.store';

/** Certified mail gateway (Mod 306). The parent route guards the module (see `app.routes.ts`). */
export const CERTIFIED_MAIL_ROUTES: Routes = [
  {
    path: '',
    providers: [CertifiedMailStore, CertifiedMailConfigStore],
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: { breadcrumb: 'NAV.CERTIFIED_MAIL_INBOX', title: 'PAGE_TITLE.CERTIFIED_MAIL_INBOX' },
        loadComponent: () => import('./cm-inbox.component').then((m) => m.CmInboxComponent),
      },
      {
        path: 'deadlines',
        data: {
          breadcrumb: 'NAV.CERTIFIED_MAIL_DEADLINES',
          title: 'PAGE_TITLE.CERTIFIED_MAIL_DEADLINES',
        },
        loadComponent: () => import('./cm-deadlines.component').then((m) => m.CmDeadlinesComponent),
      },
      {
        path: 'accounts',
        data: {
          breadcrumb: 'NAV.CERTIFIED_MAIL_ACCOUNTS',
          title: 'PAGE_TITLE.CERTIFIED_MAIL_ACCOUNTS',
        },
        loadComponent: () => import('./cm-accounts.component').then((m) => m.CmAccountsComponent),
      },
      {
        path: 'templates',
        data: {
          breadcrumb: 'NAV.CERTIFIED_MAIL_TEMPLATES',
          title: 'PAGE_TITLE.CERTIFIED_MAIL_TEMPLATES',
        },
        loadComponent: () => import('./cm-templates.component').then((m) => m.CmTemplatesComponent),
      },
    ],
  },
];
