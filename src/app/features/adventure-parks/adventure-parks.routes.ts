import { Routes } from '@angular/router';

/**
 * Adventure parks and educational farms (Mod 299). The parent route guards the module (see `app.routes.ts`); the public waiver
 * wizard (`/adventure-parks/waiver/:token`) is declared outside the application shell next to the other public pages.
 */
export const ADVENTURE_PARKS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.ADVENTURE_PARKS_DASHBOARD',
      title: 'PAGE_TITLE.ADVENTURE_PARKS_DASHBOARD',
    },
    loadComponent: () => import('./dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'dressing-desk',
    data: {
      breadcrumb: 'NAV.ADVENTURE_PARKS_DRESSING_DESK',
      title: 'PAGE_TITLE.ADVENTURE_PARKS_DRESSING_DESK',
    },
    loadComponent: () => import('./dressing-desk.component').then((m) => m.DressingDeskComponent),
  },
  {
    path: 'ppe',
    data: {
      breadcrumb: 'NAV.ADVENTURE_PARKS_PPE',
      title: 'PAGE_TITLE.ADVENTURE_PARKS_PPE',
    },
    loadComponent: () => import('./ppe-registry.component').then((m) => m.PpeRegistryComponent),
  },
  {
    path: 'school-trips',
    data: {
      breadcrumb: 'NAV.ADVENTURE_PARKS_SCHOOL_TRIPS',
      title: 'PAGE_TITLE.ADVENTURE_PARKS_SCHOOL_TRIPS',
    },
    loadComponent: () => import('./school-trips.component').then((m) => m.SchoolTripsComponent),
  },
];
