import { Routes } from '@angular/router';
import { moduleGuard } from '../../../core/auth/auth.guard';
import { SIEM_MODULE } from '../../../core/models/siem.model';

/**
 * Security console (Mod 113, issue #359). The parent route (see `app.routes.ts`) guards the session; the console needs the `siem` module (tenant
 * administrators, CISO, DPO). The own devices (`/security/sessions`) are open to every signed-in member.
 */
export const SIEM_ROUTES: Routes = [
  {
    path: '',
    canActivate: [moduleGuard(SIEM_MODULE)],
    loadComponent: () => import('./siem-shell.component').then((m) => m.SiemShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'access' },
      {
        path: 'access',
        data: { breadcrumb: 'SIEM.TAB.ACCESS', title: 'PAGE_TITLE.SIEM' },
        loadComponent: () =>
          import('./siem-access-log.component').then((m) => m.SiemAccessLogComponent),
      },
      {
        path: 'sessions',
        data: { breadcrumb: 'SIEM.TAB.SESSIONS', title: 'PAGE_TITLE.SIEM', scope: 'tenant' },
        loadComponent: () =>
          import('./siem-sessions.component').then((m) => m.SiemSessionsComponent),
      },
      {
        path: 'technical',
        data: { breadcrumb: 'SIEM.TAB.TECHNICAL', title: 'PAGE_TITLE.SIEM' },
        loadComponent: () =>
          import('./siem-technical-logs.component').then((m) => m.SiemTechnicalLogsComponent),
      },
    ],
  },
];

/** The own devices of any member: no module is needed. */
export const MY_SESSIONS_ROUTES: Routes = [
  {
    path: '',
    data: {
      breadcrumb: 'SIEM.NAV.MY_SESSIONS',
      title: 'PAGE_TITLE.SIEM_MY_SESSIONS',
      scope: 'mine',
    },
    loadComponent: () => import('./siem-sessions.component').then((m) => m.SiemSessionsComponent),
  },
];
