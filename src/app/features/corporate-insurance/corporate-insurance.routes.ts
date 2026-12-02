import { Routes } from '@angular/router';

/** Corporate insurance and claims (Mod 225). The parent route guards the module (see `app.routes.ts`). */
export const CORPORATE_INSURANCE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.CORPORATE_INSURANCE_DASHBOARD',
      title: 'PAGE_TITLE.CORPORATE_INSURANCE_DASHBOARD',
    },
    loadComponent: () =>
      import('./insurance-dashboard.component').then((m) => m.InsuranceDashboardComponent),
  },
  {
    path: 'policies',
    data: {
      breadcrumb: 'NAV.CORPORATE_INSURANCE_POLICIES',
      title: 'PAGE_TITLE.CORPORATE_INSURANCE_POLICIES',
    },
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./policies.component').then((m) => m.PoliciesComponent),
      },
      {
        path: ':id',
        data: {
          breadcrumb: 'PAGE_TITLE.CORPORATE_INSURANCE_POLICY_DETAIL',
          title: 'PAGE_TITLE.CORPORATE_INSURANCE_POLICY_DETAIL',
        },
        loadComponent: () =>
          import('./policy-detail.component').then((m) => m.PolicyDetailComponent),
      },
    ],
  },
  {
    path: 'premium-adjustments',
    data: {
      breadcrumb: 'NAV.CORPORATE_INSURANCE_PREMIUM_ADJUSTMENTS',
      title: 'PAGE_TITLE.CORPORATE_INSURANCE_PREMIUM_ADJUSTMENTS',
    },
    loadComponent: () =>
      import('./premium-adjustments.component').then((m) => m.PremiumAdjustmentsComponent),
  },
  {
    path: 'claims',
    data: {
      breadcrumb: 'NAV.CORPORATE_INSURANCE_CLAIMS',
      title: 'PAGE_TITLE.CORPORATE_INSURANCE_CLAIMS',
    },
    loadComponent: () => import('./claims.component').then((m) => m.ClaimsComponent),
  },
];
