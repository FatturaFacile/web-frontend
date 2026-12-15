import { Route } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { routes } from './app.routes';

async function resolveRouteTree(routeList: Route[]): Promise<number> {
  let resolved = 0;
  for (const route of routeList) {
    if (route.loadChildren) {
      const children = await route.loadChildren();
      expect(children).toBeTruthy();
      resolved += 1;
      if (Array.isArray(children)) {
        resolved += await resolveRouteTree(children);
      }
    }
    if (route.children) {
      resolved += await resolveRouteTree(route.children);
    }
  }
  return resolved;
}

describe('app routes', () => {
  it('sends the old time-attendance screen to the HR time page', () => {
    const legacy = routes.find((route) => route.path === 'time-attendance');
    expect(legacy?.redirectTo).toBe('hr/time');
    expect(legacy?.pathMatch).toBe('full');
  });

  it('keeps the HR time page reachable', () => {
    expect(routes.some((route) => route.path === 'hr')).toBe(true);
  });

  it('lazy loads all child route trees', async () => {
    const count = await resolveRouteTree(routes);
    expect(count).toBeGreaterThan(30);
  }, 60_000);
});
