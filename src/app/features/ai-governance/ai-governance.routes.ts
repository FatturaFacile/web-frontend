import { Routes } from '@angular/router';

export const AI_GOVERNANCE_ROUTES: Routes = [
  {
    path: '',
    data: { breadcrumb: 'NAV.AI_GOVERNANCE_OVERVIEW', title: 'AI_GOV.TITLE' },
    loadComponent: () =>
      import('./ai-governance-overview.component').then((m) => m.AiGovernanceOverviewComponent),
  },
  {
    path: 'policy',
    data: { breadcrumb: 'NAV.AI_GOVERNANCE_POLICY', title: 'AI_GOV.POLICY_TITLE' },
    loadComponent: () =>
      import('./ai-governance-policy.component').then((m) => m.AiGovernancePolicyComponent),
  },
  {
    path: 'sandbox',
    data: { breadcrumb: 'NAV.AI_GOVERNANCE_SANDBOX', title: 'AI_GOV.SANDBOX_TITLE' },
    loadComponent: () =>
      import('./ai-governance-sandbox.component').then((m) => m.AiGovernanceSandboxComponent),
  },
  {
    path: 'routing',
    data: { breadcrumb: 'NAV.AI_GOVERNANCE_ROUTING', title: 'AI_GOV.ROUTING_TITLE' },
    loadComponent: () =>
      import('./ai-governance-routing.component').then((m) => m.AiGovernanceRoutingComponent),
  },
  {
    path: 'budgets',
    data: { breadcrumb: 'NAV.AI_GOVERNANCE_BUDGETS', title: 'AI_GOV.BUDGETS_TITLE' },
    loadComponent: () =>
      import('./ai-governance-budgets.component').then((m) => m.AiGovernanceBudgetsComponent),
  },
  {
    path: 'audit',
    data: { breadcrumb: 'NAV.AI_GOVERNANCE_AUDIT', title: 'AI_GOV.AUDIT_TITLE' },
    loadComponent: () =>
      import('./ai-governance-audit.component').then((m) => m.AiGovernanceAuditComponent),
  },
  {
    path: 'opt-outs',
    data: { breadcrumb: 'NAV.AI_GOVERNANCE_OPT_OUTS', title: 'AI_GOV.OPT_OUTS_TITLE' },
    loadComponent: () =>
      import('./ai-governance-opt-outs.component').then((m) => m.AiGovernanceOptOutsComponent),
  },
];
