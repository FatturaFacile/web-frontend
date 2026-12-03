import { Routes } from '@angular/router';

/** Job cost allocation (Mod 204): pools and allocation keys, what-if simulation workbench and the three level job income statement. The parent route guards the module (see `app.routes.ts`). */
export const JOB_COST_ALLOCATION_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'pools' },
  {
    path: 'pools',
    data: { breadcrumb: 'NAV.JOBCOST_POOLS', title: 'PAGE_TITLE.JOBCOST_POOLS' },
    loadComponent: () => import('./job-cost-pools.component').then((m) => m.JobCostPoolsComponent),
  },
  {
    path: 'simulation',
    data: { breadcrumb: 'NAV.JOBCOST_SIMULATION', title: 'PAGE_TITLE.JOBCOST_SIMULATION' },
    loadComponent: () =>
      import('./job-cost-simulation.component').then((m) => m.JobCostSimulationComponent),
  },
  {
    path: 'statement',
    data: { breadcrumb: 'NAV.JOBCOST_STATEMENT', title: 'PAGE_TITLE.JOBCOST_STATEMENT' },
    loadComponent: () =>
      import('./job-cost-statement.component').then((m) => m.JobCostStatementComponent),
  },
];
