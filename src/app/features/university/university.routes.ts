import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { UNIVERSITY_MODULE } from './university.util';

/**
 * University and higher education student information system (Mod 400). The parent route guards the module and the student endpoints
 * (see `app.routes.ts`); the pages of the registrar office and the teachers add the staff module guard.
 */
export const UNIVERSITY_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.UNIVERSITY_HOME', title: 'PAGE_TITLE.UNIVERSITY_HOME' },
    loadComponent: () => import('./university-home.component').then((m) => m.UniHomeComponent),
  },
  {
    path: 'programs',
    canActivate: [moduleGuard(UNIVERSITY_MODULE)],
    data: { breadcrumb: 'NAV.UNIVERSITY_PROGRAMS', title: 'PAGE_TITLE.UNIVERSITY_PROGRAMS' },
    loadComponent: () =>
      import('./university-programs.component').then((m) => m.UniProgramsComponent),
  },
  {
    path: 'careers',
    canActivate: [moduleGuard(UNIVERSITY_MODULE)],
    data: { breadcrumb: 'NAV.UNIVERSITY_CAREERS', title: 'PAGE_TITLE.UNIVERSITY_CAREERS' },
    loadComponent: () =>
      import('./university-careers.component').then((m) => m.UniCareersComponent),
  },
  {
    path: 'careers/:id',
    canActivate: [moduleGuard(UNIVERSITY_MODULE)],
    data: { breadcrumb: 'NAV.UNIVERSITY_CAREER', title: 'PAGE_TITLE.UNIVERSITY_CAREER' },
    loadComponent: () =>
      import('./university-career-detail.component').then((m) => m.UniCareerDetailComponent),
  },
  {
    path: 'tuition',
    canActivate: [moduleGuard(UNIVERSITY_MODULE)],
    data: { breadcrumb: 'NAV.UNIVERSITY_TUITION', title: 'PAGE_TITLE.UNIVERSITY_TUITION' },
    loadComponent: () =>
      import('./university-tuition.component').then((m) => m.UniTuitionComponent),
  },
  {
    path: 'study-plans',
    data: { breadcrumb: 'NAV.UNIVERSITY_STUDY_PLANS', title: 'PAGE_TITLE.UNIVERSITY_STUDY_PLANS' },
    loadComponent: () =>
      import('./university-study-plans.component').then((m) => m.UniStudyPlansComponent),
  },
  {
    path: 'exams',
    canActivate: [moduleGuard(UNIVERSITY_MODULE)],
    data: { breadcrumb: 'NAV.UNIVERSITY_EXAMS', title: 'PAGE_TITLE.UNIVERSITY_EXAMS' },
    loadComponent: () => import('./university-exams.component').then((m) => m.UniExamsComponent),
  },
  {
    path: 'booklet',
    data: { breadcrumb: 'NAV.UNIVERSITY_BOOKLET', title: 'PAGE_TITLE.UNIVERSITY_BOOKLET' },
    loadComponent: () =>
      import('./university-booklet.component').then((m) => m.UniBookletComponent),
  },
  {
    path: 'mobility',
    data: { breadcrumb: 'NAV.UNIVERSITY_MOBILITY', title: 'PAGE_TITLE.UNIVERSITY_MOBILITY' },
    loadComponent: () =>
      import('./university-mobility.component').then((m) => m.UniMobilityComponent),
  },
  {
    path: 'graduation',
    data: { breadcrumb: 'NAV.UNIVERSITY_GRADUATION', title: 'PAGE_TITLE.UNIVERSITY_GRADUATION' },
    loadComponent: () =>
      import('./university-graduation.component').then((m) => m.UniGraduationComponent),
  },
];
