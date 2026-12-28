import { Routes } from '@angular/router';
import { moduleGuard } from '@core/auth/auth.guard';
import { OcrInboxRealtimeService } from './ocr-inbox-realtime.service';
import { OCR_INTAKE_PAGE } from './ocr-intake.page';

export const OCR_INBOX_ROUTES: Routes = [
  {
    path: 'intake',
    data: {
      breadcrumb: 'NAV.OCR_INTAKE',
      title: 'PAGE_TITLE.OCR_INTAKE',
      page: OCR_INTAKE_PAGE,
    },
    loadComponent: () => import('@shared').then((m) => m.ResourcePageComponent),
  },
  {
    path: 'settings',
    canActivate: [moduleGuard('ocr_settings', 'read')],
    data: { breadcrumb: 'NAV.OCR_SETTINGS', title: 'PAGE_TITLE.OCR_SETTINGS' },
    loadComponent: () => import('./ocr-settings.component').then((m) => m.OcrSettingsComponent),
  },
  {
    path: '',
    providers: [OcrInboxRealtimeService],
    data: { breadcrumb: 'OCR_INBOX.TITLE', title: 'OCR_INBOX.TITLE' },
    loadComponent: () => import('./ocr-inbox-page.component').then((m) => m.OcrInboxPageComponent),
  },
];
