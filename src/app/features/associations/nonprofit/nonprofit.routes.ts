import { Routes } from '@angular/router';
import {
  NONPROFIT_CERTIFICATES_PAGE,
  NONPROFIT_FUNDS_PAGE,
  NONPROFIT_MEMBERS_PAGE,
  NONPROFIT_STATEMENTS_PAGE,
} from './nonprofit.pages';

const nonprofitPage = (path: string, breadcrumb: string, title: string, page: object) => ({
  path,
  data: { breadcrumb, title, page },
  loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
});

/** Non-profit area of the associations module: dashboard, member register, fee campaign, donations, funds, certificates and statutory accounts. */
export const NONPROFIT_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.NONPROFIT_DASHBOARD', title: 'NONPROFIT.DASH.TITLE' },
    loadComponent: () =>
      import('./dashboard/nonprofit-dashboard.component').then(
        (m) => m.NonProfitDashboardComponent,
      ),
  },
  nonprofitPage(
    'members',
    'NAV.NONPROFIT_MEMBERS',
    'RES.PAGE.NONPROFIT_MEMBERS',
    NONPROFIT_MEMBERS_PAGE,
  ),
  {
    path: 'fee-campaign',
    data: { breadcrumb: 'NAV.NONPROFIT_FEE_CAMPAIGN', title: 'NONPROFIT.WIZARD.TITLE' },
    loadComponent: () =>
      import('./fee-campaign/fee-campaign-wizard.component').then(
        (m) => m.FeeCampaignWizardComponent,
      ),
  },
  {
    path: 'donations',
    data: { breadcrumb: 'NAV.NONPROFIT_DONATIONS', title: 'NONPROFIT.DONATIONS.TITLE' },
    loadComponent: () =>
      import('./donations/donations-page.component').then((m) => m.NonProfitDonationsPageComponent),
  },
  nonprofitPage('funds', 'NAV.NONPROFIT_FUNDS', 'RES.PAGE.NONPROFIT_FUNDS', NONPROFIT_FUNDS_PAGE),
  nonprofitPage(
    'certificates',
    'NAV.NONPROFIT_CERTIFICATES',
    'RES.PAGE.NONPROFIT_CERTIFICATES',
    NONPROFIT_CERTIFICATES_PAGE,
  ),
  nonprofitPage(
    'statements',
    'NAV.NONPROFIT_STATEMENTS',
    'RES.PAGE.NONPROFIT_STATEMENTS',
    NONPROFIT_STATEMENTS_PAGE,
  ),
];
