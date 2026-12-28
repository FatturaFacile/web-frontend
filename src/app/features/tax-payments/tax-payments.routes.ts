import { Routes } from '@angular/router';
import { VERRECHNUNGSSTEUER_PAGE } from './verrechnungssteuer.page';

/** Tax payment compliance (Mod 165): F24 dashboard and editor, ravvedimento simulator, tax credits, Swiss installments and the fiscal profile. The parent route guards the module (see `app.routes.ts`). */
export const TAX_PAYMENTS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'f24' },
  {
    path: 'f24',
    data: { breadcrumb: 'NAV.TAXPAY_F24', title: 'PAGE_TITLE.TAXPAY_F24' },
    loadComponent: () => import('./f24-list.component').then((m) => m.F24ListComponent),
  },
  {
    path: 'f24/:id',
    data: { breadcrumb: 'NAV.TAXPAY_F24_EDITOR', title: 'PAGE_TITLE.TAXPAY_F24_EDITOR' },
    loadComponent: () => import('./f24-editor.component').then((m) => m.F24EditorComponent),
  },
  {
    path: 'ravvedimento',
    data: { breadcrumb: 'NAV.TAXPAY_RAVVEDIMENTO', title: 'PAGE_TITLE.TAXPAY_RAVVEDIMENTO' },
    loadComponent: () =>
      import('./ravvedimento-page.component').then((m) => m.RavvedimentoPageComponent),
  },
  {
    path: 'credits',
    data: { breadcrumb: 'NAV.TAXPAY_CREDITS', title: 'PAGE_TITLE.TAXPAY_CREDITS' },
    loadComponent: () =>
      import('./tax-credits-page.component').then((m) => m.TaxCreditsPageComponent),
  },
  {
    path: 'swiss',
    data: { breadcrumb: 'NAV.TAXPAY_SWISS', title: 'PAGE_TITLE.TAXPAY_SWISS' },
    loadComponent: () => import('./swiss-taxes.component').then((m) => m.SwissTaxesComponent),
  },
  {
    path: 'verrechnungssteuer',
    data: {
      breadcrumb: 'NAV.TAXPAY_VERRECHNUNGSSTEUER',
      title: 'PAGE_TITLE.TAXPAY_VERRECHNUNGSSTEUER',
      page: VERRECHNUNGSSTEUER_PAGE,
    },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  {
    path: 'profile',
    data: { breadcrumb: 'NAV.TAXPAY_PROFILE', title: 'PAGE_TITLE.TAXPAY_PROFILE' },
    loadComponent: () => import('./tax-profile.component').then((m) => m.TaxProfileComponent),
  },
];
