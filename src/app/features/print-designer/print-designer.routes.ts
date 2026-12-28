import { Routes } from '@angular/router';
import { PRINT_LOGOS_PAGE } from './print-logos.page';

/** `/print-designer/*`: template list, the document designer (new and existing), the letterhead profiles and their logos. */
export const PRINT_DESIGNER_ROUTES: Routes = [
  {
    path: 'templates',
    data: {
      breadcrumb: 'NAV.PRINT_DESIGNER_TEMPLATES',
      title: 'PAGE_TITLE.PRINT_DESIGNER_TEMPLATES',
    },
    loadComponent: () => import('./template-list.component').then((m) => m.TemplateListComponent),
  },
  {
    path: 'templates/new',
    data: { breadcrumb: 'NAV.PRINT_DESIGNER_NEW', title: 'PAGE_TITLE.PRINT_DESIGNER_DESIGNER' },
    loadComponent: () => import('./designer.component').then((m) => m.DesignerComponent),
  },
  {
    path: 'templates/:id',
    data: {
      breadcrumb: 'NAV.PRINT_DESIGNER_DESIGNER',
      title: 'PAGE_TITLE.PRINT_DESIGNER_DESIGNER',
    },
    loadComponent: () => import('./designer.component').then((m) => m.DesignerComponent),
  },
  {
    path: 'letterheads',
    data: {
      breadcrumb: 'NAV.PRINT_DESIGNER_LETTERHEADS',
      title: 'PAGE_TITLE.PRINT_DESIGNER_LETTERHEADS',
    },
    loadComponent: () => import('./letterheads.component').then((m) => m.LetterheadsComponent),
  },
  {
    path: 'logos',
    data: {
      breadcrumb: 'NAV.PRINT_DESIGNER_LOGOS',
      title: 'PAGE_TITLE.PRINT_DESIGNER_LOGOS',
      page: PRINT_LOGOS_PAGE,
    },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  { path: '', pathMatch: 'full', redirectTo: 'templates' },
];
