import { Routes } from '@angular/router';
import { FinancialPlanningStore } from './financial-planning.store';

/** Strategic financial planning (Mod 228). The parent route guards the module (see `app.routes.ts`). */
export const FINANCIAL_PLANNING_ROUTES: Routes = [
  {
    path: '',
    providers: [FinancialPlanningStore],
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: {
          breadcrumb: 'NAV.STRATEGIC_FINANCIAL_PLANNING',
          title: 'PAGE_TITLE.STRATEGIC_FINANCIAL_PLANNING',
        },
        loadComponent: () => import('./financial-planning.component').then((m) => m.FinancialPlanningComponent),
      },
    ],
  },
];
