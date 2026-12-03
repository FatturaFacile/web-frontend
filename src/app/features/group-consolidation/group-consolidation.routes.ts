import { Routes } from '@angular/router';
import { GroupConsolidationStore } from './group-consolidation.store';

const TITLE = 'PAGE_TITLE.CONS_PERIMETERS';

export const GROUP_CONSOLIDATION_ROUTES: Routes = [
  {
    path: '',
    providers: [GroupConsolidationStore],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'perimeters' },
      {
        path: 'perimeters',
        data: { breadcrumb: 'NAV.CONS_PERIMETERS', title: TITLE },
        loadComponent: () =>
          import('./cons-perimeters.component').then((m) => m.ConsPerimetersComponent),
      },
      {
        path: 'perimeters/:id',
        data: { breadcrumb: 'NAV.CONS_WORKSPACE', title: 'PAGE_TITLE.CONS_WORKSPACE' },
        loadComponent: () =>
          import('./cons-workspace.component').then((m) => m.ConsWorkspaceComponent),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'overview' },
          {
            path: 'overview',
            data: { breadcrumb: 'NAV.CONS_OVERVIEW', title: 'PAGE_TITLE.CONS_OVERVIEW' },
            loadComponent: () =>
              import('./cons-wizard.component').then((m) => m.ConsWizardComponent),
          },
          {
            path: 'tree',
            data: { breadcrumb: 'NAV.CONS_TREE', title: 'PAGE_TITLE.CONS_TREE' },
            loadComponent: () =>
              import('./cons-ownership-tree.component').then((m) => m.ConsOwnershipTreeComponent),
          },
          {
            path: 'matrix',
            data: { breadcrumb: 'NAV.CONS_MATRIX', title: 'PAGE_TITLE.CONS_MATRIX' },
            loadComponent: () =>
              import('./cons-matrix.component').then((m) => m.ConsMatrixComponent),
          },
          {
            path: 'reconciliation',
            data: {
              breadcrumb: 'NAV.CONS_RECONCILIATION',
              title: 'PAGE_TITLE.CONS_RECONCILIATION',
            },
            loadComponent: () =>
              import('./cons-reconciliation.component').then((m) => m.ConsReconciliationComponent),
          },
          {
            path: 'upi',
            data: { breadcrumb: 'NAV.CONS_UPI', title: 'PAGE_TITLE.CONS_UPI' },
            loadComponent: () => import('./cons-upi.component').then((m) => m.ConsUpiComponent),
          },
          {
            path: 'goodwill',
            data: { breadcrumb: 'NAV.CONS_GOODWILL', title: 'PAGE_TITLE.CONS_GOODWILL' },
            loadComponent: () =>
              import('./cons-goodwill.component').then((m) => m.ConsGoodwillComponent),
          },
          {
            path: 'journals',
            data: { breadcrumb: 'NAV.CONS_JOURNALS', title: 'PAGE_TITLE.CONS_JOURNALS' },
            loadComponent: () =>
              import('./cons-journals.component').then((m) => m.ConsJournalsComponent),
          },
          {
            path: 'statements',
            data: { breadcrumb: 'NAV.CONS_STATEMENTS', title: 'PAGE_TITLE.CONS_STATEMENTS' },
            loadComponent: () =>
              import('./cons-statements.component').then((m) => m.ConsStatementsComponent),
          },
        ],
      },
    ],
  },
];
