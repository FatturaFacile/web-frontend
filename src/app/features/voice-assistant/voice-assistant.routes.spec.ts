import { describe, expect, it } from 'vitest';
import { VOICE_ASSISTANT_ROUTES } from './voice-assistant.routes';

describe('VOICE_ASSISTANT_ROUTES', () => {
  it('redirects the root to the console and guards every page', () => {
    expect(VOICE_ASSISTANT_ROUTES[0]).toMatchObject({ path: '', redirectTo: 'console' });
    for (const route of VOICE_ASSISTANT_ROUTES.slice(1)) {
      expect(route.canActivate?.length, String(route.path)).toBe(1);
      expect(route.loadComponent, String(route.path)).toBeTypeOf('function');
    }
  });

  it('serves the console and the pick mode from the same component with a tab flag', () => {
    const tabs = Object.fromEntries(VOICE_ASSISTANT_ROUTES.filter((route) => route.data?.['tab']).map((route) => [route.path, route.data?.['tab']]));
    expect(tabs).toEqual({ console: 'console', pick: 'pick' });
  });

  it('exposes logs, settings and the OAuth consent page', () => {
    expect(VOICE_ASSISTANT_ROUTES.map((route) => route.path)).toEqual(['', 'console', 'pick', 'logs', 'settings', 'link']);
  });
});
