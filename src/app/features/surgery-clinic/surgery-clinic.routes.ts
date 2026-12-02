import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { SURGERY_DOCTOR_MODULE, SURGERY_MODULE } from './surgery-clinic.util';

/** The clinic pages need the access to the clinic module; the doctor portal needs the access to the doctor module. */
const CLINIC = [moduleGuard(SURGERY_MODULE)];
const DOCTOR = [moduleGuard(SURGERY_DOCTOR_MODULE)];

/** Outpatient surgery clinic (Mod 309). The parent route (see `app.routes.ts`) guards the session and the feature flag. */
export const SURGERY_CLINIC_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: CLINIC,
    data: { breadcrumb: 'NAV.SURGERY_DASHBOARD', title: 'PAGE_TITLE.SURGERY_DASHBOARD' },
    loadComponent: () =>
      import('./surgery-dashboard.component').then((m) => m.SurgeryDashboardComponent),
  },
  {
    path: 'board',
    canActivate: CLINIC,
    data: { breadcrumb: 'NAV.SURGERY_BOARD', title: 'PAGE_TITLE.SURGERY_BOARD' },
    loadComponent: () => import('./surgery-board.component').then((m) => m.SurgeryBoardComponent),
  },
  {
    path: 'procedures/:id',
    canActivate: CLINIC,
    data: { breadcrumb: 'NAV.SURGERY_REGISTRY', title: 'PAGE_TITLE.SURGERY_REGISTRY' },
    loadComponent: () =>
      import('./surgery-procedure.component').then((m) => m.SurgeryProcedureComponent),
  },
  {
    path: 'procedures/:id/billing',
    canActivate: CLINIC,
    data: { breadcrumb: 'NAV.SURGERY_BILLING', title: 'PAGE_TITLE.SURGERY_BILLING' },
    loadComponent: () =>
      import('./surgery-billing.component').then((m) => m.SurgeryBillingComponent),
  },
  {
    path: 'fees',
    canActivate: CLINIC,
    data: { breadcrumb: 'NAV.SURGERY_FEES', title: 'PAGE_TITLE.SURGERY_FEES' },
    loadComponent: () => import('./surgery-fees.component').then((m) => m.SurgeryFeesComponent),
  },
  {
    path: 'master-data',
    canActivate: CLINIC,
    data: { breadcrumb: 'NAV.SURGERY_MASTER_DATA', title: 'PAGE_TITLE.SURGERY_MASTER_DATA' },
    loadComponent: () =>
      import('./surgery-master-data.component').then((m) => m.SurgeryMasterDataComponent),
  },
  {
    path: 'doctor-portal',
    canActivate: DOCTOR,
    data: { breadcrumb: 'NAV.SURGERY_DOCTOR_PORTAL', title: 'PAGE_TITLE.SURGERY_DOCTOR_PORTAL' },
    loadComponent: () =>
      import('./surgery-doctor-portal.component').then((m) => m.SurgeryDoctorPortalComponent),
  },
];
