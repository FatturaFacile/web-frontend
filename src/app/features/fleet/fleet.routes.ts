import { Routes } from '@angular/router';

export const FLEET_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.FLEET_DASHBOARD', title: 'PAGE_TITLE.FLEET_DASHBOARD' },
    loadComponent: () => import('./fleet-dashboard.component').then((m) => m.FleetDashboardComponent),
  },
  {
    path: 'vehicles',
    pathMatch: 'full',
    data: { breadcrumb: 'NAV.FLEET_VEHICLES', title: 'PAGE_TITLE.FLEET_VEHICLES' },
    loadComponent: () => import('./fleet-vehicles.component').then((m) => m.FleetVehiclesComponent),
  },
  {
    path: 'vehicles/:id',
    data: { breadcrumb: 'NAV.FLEET_VEHICLE', title: 'PAGE_TITLE.FLEET_VEHICLE' },
    loadComponent: () => import('./fleet-vehicle-detail.component').then((m) => m.FleetVehicleDetailComponent),
  },
  {
    path: 'assignments',
    data: { breadcrumb: 'NAV.FLEET_ASSIGNMENTS', title: 'PAGE_TITLE.FLEET_ASSIGNMENTS' },
    loadComponent: () => import('./fleet-assignments.component').then((m) => m.FleetAssignmentsComponent),
  },
  {
    path: 'fuel',
    data: { breadcrumb: 'NAV.FLEET_FUEL', title: 'PAGE_TITLE.FLEET_FUEL' },
    loadComponent: () => import('./fleet-fuel.component').then((m) => m.FleetFuelComponent),
  },
  {
    path: 'services',
    data: { breadcrumb: 'NAV.FLEET_SERVICES', title: 'PAGE_TITLE.FLEET_SERVICES' },
    loadComponent: () => import('./fleet-services.component').then((m) => m.FleetServicesComponent),
  },
  {
    path: 'deadlines',
    data: { breadcrumb: 'NAV.FLEET_DEADLINES', title: 'PAGE_TITLE.FLEET_DEADLINES' },
    loadComponent: () => import('./fleet-deadlines.component').then((m) => m.FleetDeadlinesComponent),
  },
  {
    path: 'fines',
    data: { breadcrumb: 'NAV.FLEET_FINES', title: 'PAGE_TITLE.FLEET_FINES' },
    loadComponent: () => import('./fleet-fines.component').then((m) => m.FleetFinesComponent),
  },
  {
    path: 'registry',
    data: { breadcrumb: 'NAV.FLEET_FISCAL_REGISTRY', title: 'PAGE_TITLE.FLEET_FISCAL_REGISTRY' },
    loadComponent: () => import('./fleet-registry.component').then((m) => m.FleetRegistryComponent),
  },
  {
    path: 'compliance',
    data: { breadcrumb: 'NAV.FLEET_FISCAL_COMPLIANCE', title: 'PAGE_TITLE.FLEET_FISCAL_COMPLIANCE' },
    loadComponent: () => import('./fleet-compliance.component').then((m) => m.FleetComplianceComponent),
  },
  {
    path: 'expenses',
    data: { breadcrumb: 'NAV.FLEET_FISCAL_EXPENSES', title: 'PAGE_TITLE.FLEET_FISCAL_EXPENSES' },
    loadComponent: () => import('./fleet-expense-log.component').then((m) => m.FleetExpenseLogComponent),
  },
  {
    path: 'fringe-benefit',
    data: { breadcrumb: 'NAV.FLEET_FISCAL_FRINGE', title: 'PAGE_TITLE.FLEET_FISCAL_FRINGE' },
    loadComponent: () => import('./fleet-fringe-benefit.component').then((m) => m.FleetFringeBenefitComponent),
  },
  {
    path: 'pool',
    data: { breadcrumb: 'NAV.FLEET_FISCAL_POOL', title: 'PAGE_TITLE.FLEET_FISCAL_POOL' },
    loadComponent: () => import('./fleet-pool.component').then((m) => m.FleetPoolComponent),
  },
];
