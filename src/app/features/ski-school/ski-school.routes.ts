import { Routes } from '@angular/router';

/** Ski schools, alpine guides and outdoor centres (Mod 286). The parent route guards the module (see `app.routes.ts`). */
export const SKI_SCHOOL_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    data: { breadcrumb: 'NAV.SKI_SCHOOL_DASHBOARD', title: 'PAGE_TITLE.SKI_SCHOOL_DASHBOARD' },
    loadComponent: () =>
      import('./ski-school-dashboard.component').then((m) => m.SkiSchoolDashboardComponent),
  },
  {
    path: 'planning',
    data: { breadcrumb: 'NAV.SKI_SCHOOL_PLANNING', title: 'PAGE_TITLE.SKI_SCHOOL_PLANNING' },
    loadComponent: () =>
      import('./ski-school-planning.component').then((m) => m.SkiSchoolPlanningComponent),
  },
  {
    path: 'courses',
    data: { breadcrumb: 'NAV.SKI_SCHOOL_COURSES', title: 'PAGE_TITLE.SKI_SCHOOL_COURSES' },
    loadComponent: () =>
      import('./ski-school-courses.component').then((m) => m.SkiSchoolCoursesComponent),
  },
  {
    path: 'instructors',
    data: { breadcrumb: 'NAV.SKI_SCHOOL_INSTRUCTORS', title: 'PAGE_TITLE.SKI_SCHOOL_INSTRUCTORS' },
    loadComponent: () =>
      import('./ski-school-instructors.component').then((m) => m.SkiSchoolInstructorsComponent),
  },
  {
    path: 'payouts',
    data: { breadcrumb: 'NAV.SKI_SCHOOL_PAYOUTS', title: 'PAGE_TITLE.SKI_SCHOOL_PAYOUTS' },
    loadComponent: () =>
      import('./ski-school-payouts.component').then((m) => m.SkiSchoolPayoutsComponent),
  },
];
