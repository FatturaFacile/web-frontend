import { Routes } from '@angular/router';
import { moduleGuard } from '@core';
import { placeholderRoutes } from '../placeholder';

export const DOCS_ROUTES: Routes = [
  {
    path: 'developer',
    canActivate: [moduleGuard('integrations', 'read')],
    data: { breadcrumb: 'BREADCRUMB.DEVELOPER_PORTAL', title: 'PAGE_TITLE.DEVELOPER_PORTAL' },
    loadComponent: () => import('../developer/developer-portal.component').then((m) => m.DeveloperPortalComponent),
  },
  ...placeholderRoutes([
    ['intro', 'NAV.DOC_INTRO'],
    ['labels', 'NAV.DOC_LABELS'],
    ['use-cases', 'NAV.DOC_USE_CASES'],
  ]),
];
