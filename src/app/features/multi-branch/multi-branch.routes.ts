import { Routes } from '@angular/router';

/** Multi-branch (Mod 185): branches, sectional sequences, geographic price lists, Art. 36 separate VAT activities and the branch P&L. The parent route guards the module (see `app.routes.ts`). */
export const MULTI_BRANCH_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'branches' },
  {
    path: 'branches',
    data: { breadcrumb: 'NAV.MULTI_BRANCH_BRANCHES', title: 'PAGE_TITLE.MULTI_BRANCH_BRANCHES' },
    loadComponent: () =>
      import('./multi-branch-branches.component').then((m) => m.MultiBranchBranchesComponent),
  },
  {
    path: 'sequences',
    data: { breadcrumb: 'NAV.MULTI_BRANCH_SEQUENCES', title: 'PAGE_TITLE.MULTI_BRANCH_SEQUENCES' },
    loadComponent: () =>
      import('./multi-branch-sequences.component').then((m) => m.MultiBranchSequencesComponent),
  },
  {
    path: 'price-lists',
    data: {
      breadcrumb: 'NAV.MULTI_BRANCH_PRICE_LISTS',
      title: 'PAGE_TITLE.MULTI_BRANCH_PRICE_LISTS',
    },
    loadComponent: () =>
      import('./multi-branch-price-lists.component').then((m) => m.MultiBranchPriceListsComponent),
  },
  {
    path: 'art36',
    data: { breadcrumb: 'NAV.MULTI_BRANCH_ART36', title: 'PAGE_TITLE.MULTI_BRANCH_ART36' },
    loadComponent: () =>
      import('./multi-branch-art36.component').then((m) => m.MultiBranchArt36Component),
  },
  {
    path: 'art36-settlement',
    data: {
      breadcrumb: 'NAV.MULTI_BRANCH_ART36_SETTLEMENT',
      title: 'PAGE_TITLE.MULTI_BRANCH_ART36_SETTLEMENT',
    },
    loadComponent: () =>
      import('./multi-branch-art36-settlement.component').then(
        (m) => m.MultiBranchArt36SettlementComponent,
      ),
  },
  {
    path: 'pnl',
    data: { breadcrumb: 'NAV.MULTI_BRANCH_PNL', title: 'PAGE_TITLE.MULTI_BRANCH_PNL' },
    loadComponent: () =>
      import('./multi-branch-pnl.component').then((m) => m.MultiBranchPnlComponent),
  },
];
