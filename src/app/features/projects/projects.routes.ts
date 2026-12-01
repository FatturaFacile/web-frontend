import { Routes } from '@angular/router';

export const PROJECTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/portfolio-overview.component').then((m) => m.PortfolioOverviewComponent),
  },
  {
    path: ':id',
    loadComponent: () =>
      import('./pages/project-workspace.component').then((m) => m.ProjectWorkspaceComponent),
  },
];
