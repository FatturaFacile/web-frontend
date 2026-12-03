import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { CF_MODULE } from './custom-fields.util';

const GUARD = [moduleGuard(CF_MODULE)];

/** No-code custom fields, form builder and print / PDF template designer (Mod 010). The parent route (see `app.routes.ts`) guards the session and the feature flag. */
export const CUSTOM_FIELDS_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'builder' },
  {
    path: 'builder',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.CUSTOM_FIELDS_BUILDER', title: 'PAGE_TITLE.CUSTOM_FIELDS_BUILDER' },
    loadComponent: () =>
      import('./form-builder.component').then((m) => m.CustomFieldsBuilderComponent),
  },
  {
    path: 'print-templates',
    canActivate: GUARD,
    data: {
      breadcrumb: 'NAV.CUSTOM_FIELDS_TEMPLATES',
      title: 'PAGE_TITLE.CUSTOM_FIELDS_TEMPLATES',
    },
    loadComponent: () =>
      import('./print-templates.component').then((m) => m.PrintTemplatesComponent),
  },
  {
    path: 'print-templates/:id',
    canActivate: GUARD,
    data: { breadcrumb: 'NAV.CUSTOM_FIELDS_DESIGNER', title: 'PAGE_TITLE.CUSTOM_FIELDS_DESIGNER' },
    loadComponent: () =>
      import('./template-designer.component').then((m) => m.TemplateDesignerComponent),
  },
];
