import { Routes } from '@angular/router';

export const PRIVATE_SCHOOLS_ROUTES: Routes = [
  {
    path: '',
    redirectTo: 'academic-setup',
    pathMatch: 'full',
  },
  {
    path: 'academic-setup',
    loadComponent: () =>
      import('./pages/academic-setup/academic-setup.component').then((m) => m.AcademicSetupComponent),
  },
  {
    path: 'tuition-billing',
    loadComponent: () =>
      import('./pages/tuition-billing/tuition-billing.component').then((m) => m.TuitionBillingComponent),
  },
  {
    path: 'class-register',
    loadComponent: () =>
      import('./pages/class-register/class-register.component').then((m) => m.ClassRegisterComponent),
  },
  {
    path: 'scrutiny',
    loadComponent: () =>
      import('./pages/scrutiny-report-cards/scrutiny-report-cards.component').then(
        (m) => m.ScrutinyReportCardsComponent,
      ),
  },
  {
    path: 'compliance',
    loadComponent: () =>
      import('./pages/compliance-center/compliance-center.component').then((m) => m.ComplianceCenterComponent),
  },
];
