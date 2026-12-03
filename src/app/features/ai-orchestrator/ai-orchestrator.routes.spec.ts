import { describe, expect, it } from 'vitest';
import { SETTINGS_ROUTES } from '../settings/settings.routes';
import { AI_ORCHESTRATOR_ROUTES } from './ai-orchestrator.routes';

describe('AI orchestrator routes', () => {
  it('lazy loads the control plane at the root', () => {
    expect(AI_ORCHESTRATOR_ROUTES.map((route) => route.path)).toEqual(['']);
    expect(AI_ORCHESTRATOR_ROUTES[0].loadComponent).toBeTypeOf('function');
    expect(AI_ORCHESTRATOR_ROUTES[0].data?.['title']).toBe('AI_ORCH.TITLE');
  });

  it('is mounted under /settings/ai-orchestrator behind the module guard', () => {
    const mounted = SETTINGS_ROUTES.find((route) => route.path === 'ai-orchestrator');

    expect(mounted?.loadChildren).toBeTypeOf('function');
    expect(mounted?.canActivate?.length).toBe(1);
    expect(mounted?.data?.['breadcrumb']).toBe('AI_ORCH.NAV');
  });
});
