import { Routes } from '@angular/router';
import { moduleGuard } from '@core';
import { COLLABORATION_PERSONAL_MODULE } from './collaboration-workspace.util';

export const COLLABORATION_WORKSPACE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [moduleGuard(COLLABORATION_PERSONAL_MODULE)],
    data: { breadcrumb: 'NAV.COLLABORATION_WORKSPACE', titleKey: 'NAV.COLLABORATION_WORKSPACE' },
    loadComponent: () => import('./collaboration-workspace.component').then((m) => m.CollaborationWorkspaceComponent),
  },
  {
    path: 'oauth-callback',
    canActivate: [moduleGuard(COLLABORATION_PERSONAL_MODULE)],
    data: { breadcrumb: 'NAV.COLLABORATION_WORKSPACE', titleKey: 'NAV.COLLABORATION_WORKSPACE' },
    loadComponent: () => import('./oauth-callback.component').then((m) => m.CollaborationOAuthCallbackComponent),
  },
];
