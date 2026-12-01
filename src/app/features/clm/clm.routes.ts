import { Routes } from '@angular/router';

export const CLM_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.CLM_REPOSITORY', title: 'PAGE_TITLE.CLM_REPOSITORY' },
    loadComponent: () =>
      import('./pages/clm-repository.component').then((m) => m.ClmRepositoryComponent),
  },
  {
    path: 'contracts/:id',
    data: { breadcrumb: 'NAV.CLM_DETAIL', title: 'PAGE_TITLE.CLM_DETAIL' },
    loadComponent: () =>
      import('./pages/clm-contract-detail.component').then((m) => m.ClmContractDetailComponent),
  },
  {
    path: 'clause-library',
    data: { breadcrumb: 'NAV.CLM_CLAUSE_LIBRARY', title: 'PAGE_TITLE.CLM_CLAUSE_LIBRARY' },
    loadComponent: () =>
      import('./pages/clm-clause-library.component').then((m) => m.ClmClauseLibraryComponent),
  },
];
