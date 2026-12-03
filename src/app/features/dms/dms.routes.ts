import { Routes } from '@angular/router';

export const DMS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./dms.component').then((m) => m.DmsComponent),
  },
  {
    path: 'explorer',
    data: { title: 'PAGE_TITLE.DMS_EXPLORER' },
    loadComponent: () =>
      import('./dossier/dms-explorer.component').then((m) => m.DmsExplorerComponent),
  },
  {
    path: 'workflows',
    loadComponent: () =>
      import('./dms-workflows.component').then((m) => m.DmsWorkflowsComponent),
  },
];
