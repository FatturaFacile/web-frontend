import { Routes } from '@angular/router';

/** `/settings/ai-orchestrator`: the AI control plane and model router (Mod 119). The breadcrumb is set where the routes are mounted. */
export const AI_ORCHESTRATOR_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: { title: 'AI_ORCH.TITLE' },
    loadComponent: () =>
      import('./ai-control-plane.component').then((m) => m.AiControlPlaneComponent),
  },
];
