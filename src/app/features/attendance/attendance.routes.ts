import { Routes } from '@angular/router';

/**
 * The modules of the menu entries guard the pages (menuEnabledGuard on the parent route): `attendance_self` for every
 * employee, `attendance` for the personnel office.
 */
export const ATTENDANCE_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'clock' },
  {
    path: 'clock',
    data: { breadcrumb: 'NAV.ATTENDANCE_CLOCK', title: 'PAGE_TITLE.ATTENDANCE_CLOCK' },
    loadComponent: () =>
      import('./attendance-clock.component').then((m) => m.AttendanceClockComponent),
  },
  {
    path: 'timesheet',
    data: { breadcrumb: 'NAV.ATTENDANCE_TIMESHEET', title: 'PAGE_TITLE.ATTENDANCE_TIMESHEET' },
    loadComponent: () =>
      import('./attendance-timesheet.component').then((m) => m.AttendanceTimesheetComponent),
  },
  {
    path: 'hours-bank',
    data: { breadcrumb: 'TIMBRATURE.HOURS_BANK.TITLE', title: 'TIMBRATURE.HOURS_BANK.TITLE' },
    loadComponent: () =>
      import('./attendance-hours-bank.component').then((m) => m.AttendanceHoursBankComponent),
  },
  {
    path: 'presence',
    data: { breadcrumb: 'TIMBRATURE.PRESENCE.TITLE', title: 'TIMBRATURE.PRESENCE.TITLE' },
    loadComponent: () =>
      import('./attendance-presence.component').then((m) => m.AttendancePresenceComponent),
  },
  {
    path: 'approvals',
    data: { breadcrumb: 'NAV.ATTENDANCE_APPROVALS', title: 'PAGE_TITLE.ATTENDANCE_APPROVALS' },
    loadComponent: () =>
      import('./attendance-approvals.component').then((m) => m.AttendanceApprovalsComponent),
  },
  {
    path: 'settings',
    data: { breadcrumb: 'NAV.ATTENDANCE_SETTINGS', title: 'PAGE_TITLE.ATTENDANCE_SETTINGS' },
    loadComponent: () =>
      import('./attendance-settings.component').then((m) => m.AttendanceSettingsComponent),
  },
  {
    path: 'audit-export',
    data: { breadcrumb: 'NAV.ATTENDANCE_AUDIT', title: 'PAGE_TITLE.ATTENDANCE_AUDIT' },
    loadComponent: () =>
      import('./attendance-audit-export.component').then((m) => m.AttendanceAuditExportComponent),
  },
];
