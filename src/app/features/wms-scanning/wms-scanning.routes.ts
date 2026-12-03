import { Routes } from '@angular/router';

/** `/wms/mobile-scanner` (the handheld terminal) and `/wms/scanning-console` (the supervisor console). Mounted under `/wms`. */
export const WMS_SCANNING_ROUTES: Routes = [
  {
    path: 'mobile-scanner',
    data: { breadcrumb: 'NAV.WMS_SCAN_TERMINAL', title: 'PAGE_TITLE.WMS_SCAN_TERMINAL' },
    loadComponent: () => import('./mobile-scanner.component').then((m) => m.MobileScannerComponent),
  },
  {
    path: 'scanning-console',
    data: { breadcrumb: 'NAV.WMS_SCAN_CONSOLE', title: 'PAGE_TITLE.WMS_SCAN_CONSOLE' },
    loadComponent: () =>
      import('./scanning-console.component').then((m) => m.ScanningConsoleComponent),
  },
];
