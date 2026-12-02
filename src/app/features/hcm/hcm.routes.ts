import { Routes } from '@angular/router';

export const HCM_ROUTES: Routes = [
  {
    path: 'alerts',
    loadComponent: () =>
      import('./components/compliance-alerts/compliance-alerts.component').then((m) => m.ComplianceAlertsComponent),
  },
  {
    path: 'employees',
    loadComponent: () =>
      import('./components/employee-directory/employee-directory.component').then((m) => m.EmployeeDirectoryComponent),
  },
  {
    path: 'employees/:id',
    loadComponent: () =>
      import('./components/employee-dossier/employee-dossier.component').then((m) => m.EmployeeDossierComponent),
  },
  {
    path: 'payslip-splitter',
    loadComponent: () =>
      import('./components/payslip-splitter/payslip-splitter.component').then((m) => m.PayslipSplitterComponent),
  },
  {
    path: 'my-dossier',
    loadComponent: () =>
      import('./components/my-dossier/my-dossier.component').then((m) => m.MyDossierComponent),
  },
];
