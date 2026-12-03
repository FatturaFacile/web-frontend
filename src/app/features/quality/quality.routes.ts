import { Routes } from '@angular/router';
import { QUALITY_INSPECTION_ROUTES } from '../quality-inspection/quality-inspection.routes';
import { QUALITY_AUDITS_PAGE } from './qms.pages';

export const QUALITY_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'kpis' },
  {
    path: 'area10',
    data: { breadcrumb: 'NAV.QUALITY_AREA10', title: 'PAGE_TITLE.QUALITY_AREA10' },
    loadComponent: () => import('./area10-dashboard.component').then((m) => m.Area10DashboardComponent),
  },
  {
    path: 'kpis',
    data: { breadcrumb: 'NAV.QUALITY_KPIS', title: 'PAGE_TITLE.QUALITY_KPIS' },
    loadComponent: () => import('./quality-kpis.component').then((m) => m.QualityKpisComponent),
  },
  {
    path: 'spc',
    data: { breadcrumb: 'NAV.QUALITY_SPC', title: 'PAGE_TITLE.QUALITY_SPC' },
    loadComponent: () => import('./quality-spc.component').then((m) => m.QualitySpcComponent),
  },
  {
    path: 'instruments',
    data: { breadcrumb: 'NAV.QUALITY_INSTRUMENTS', title: 'PAGE_TITLE.QUALITY_INSTRUMENTS' },
    loadComponent: () => import('./quality-instruments.component').then((m) => m.QualityInstrumentsComponent),
  },
  {
    path: 'complaints',
    data: { breadcrumb: 'NAV.QUALITY_COMPLAINTS', title: 'PAGE_TITLE.QUALITY_COMPLAINTS' },
    loadComponent: () => import('./quality-complaints.component').then((m) => m.QualityComplaintsComponent),
  },
  {
    path: 'nonconformities',
    data: { breadcrumb: 'RES.PAGE.QUALITY_NONCONFORMITIES', title: 'RES.PAGE.QUALITY_NONCONFORMITIES' },
    loadComponent: () => import('./ncr/ncr-list.component').then((m) => m.NcrListComponent),
  },
  {
    path: 'nonconformities/:id',
    data: { breadcrumb: 'QUALITY_NCR.DETAIL_TITLE', title: 'QUALITY_NCR.DETAIL_TITLE' },
    loadComponent: () => import('./ncr/ncr-detail.component').then((m) => m.NcrDetailComponent),
  },
  {
    path: 'capa',
    data: { breadcrumb: 'RES.PAGE.QUALITY_CAPA', title: 'RES.PAGE.QUALITY_CAPA' },
    loadComponent: () => import('./ncr/capa-register.component').then((m) => m.CapaRegisterComponent),
  },
  {
    path: 'audits',
    data: { breadcrumb: 'RES.PAGE.QUALITY_AUDITS', title: 'RES.PAGE.QUALITY_AUDITS', page: QUALITY_AUDITS_PAGE },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  // Quality inspection, NCR and 8D / CAPA (Mod 066).
  ...QUALITY_INSPECTION_ROUTES,
];
