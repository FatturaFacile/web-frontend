import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { NUTRITION_MODULE, NUTRITION_PATIENT_MODULE } from './nutrition.util';

/** The practitioner pages need the access to the practice module; the patient portal needs the access to the patient app. */
const PRACTITIONER = [moduleGuard(NUTRITION_MODULE)];
const PATIENT = [moduleGuard(NUTRITION_PATIENT_MODULE)];

/** Nutrition practice (Mod 270). The parent route (see `app.routes.ts`) guards the session and the feature flag. */
export const NUTRITION_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: PRACTITIONER,
    data: { breadcrumb: 'NAV.NUTRITION_DASHBOARD', title: 'PAGE_TITLE.NUTRITION_DASHBOARD' },
    loadComponent: () =>
      import('./nutrition-dashboard.component').then((m) => m.NutritionDashboardComponent),
  },
  {
    path: 'patients',
    canActivate: PRACTITIONER,
    data: { breadcrumb: 'NAV.NUTRITION_PATIENTS', title: 'PAGE_TITLE.NUTRITION_PATIENTS' },
    loadComponent: () =>
      import('./nutrition-patients.component').then((m) => m.NutritionPatientsComponent),
  },
  {
    path: 'patients/:id',
    canActivate: PRACTITIONER,
    data: { breadcrumb: 'NAV.NUTRITION_PATIENT', title: 'PAGE_TITLE.NUTRITION_PATIENT' },
    loadComponent: () =>
      import('./nutrition-patient-detail.component').then((m) => m.NutritionPatientDetailComponent),
  },
  {
    path: 'billing-profile',
    canActivate: PRACTITIONER,
    data: {
      breadcrumb: 'NAV.NUTRITION_BILLING_PROFILE',
      title: 'PAGE_TITLE.NUTRITION_BILLING_PROFILE',
    },
    loadComponent: () =>
      import('./nutrition-billing-profile.component').then(
        (m) => m.NutritionBillingProfilePageComponent,
      ),
  },
  {
    path: 'my',
    canActivate: PATIENT,
    data: { breadcrumb: 'NAV.NUTRITION_PORTAL', title: 'PAGE_TITLE.NUTRITION_PORTAL' },
    loadComponent: () =>
      import('./nutrition-portal.component').then((m) => m.NutritionPortalComponent),
  },
  {
    path: 'my/:recordId',
    canActivate: PATIENT,
    data: { breadcrumb: 'NAV.NUTRITION_PORTAL', title: 'PAGE_TITLE.NUTRITION_PORTAL' },
    loadComponent: () =>
      import('./nutrition-portal.component').then((m) => m.NutritionPortalComponent),
  },
];
