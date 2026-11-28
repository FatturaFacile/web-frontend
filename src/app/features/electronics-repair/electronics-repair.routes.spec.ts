import { describe, expect, it } from 'vitest';
import { trackingStep } from './repair-public-tracking.component';
import { ELECTRONICS_REPAIR_ROUTES } from './electronics-repair.routes';

describe('electronics repair routes', () => {
  it('opens on the board and declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(ELECTRONICS_REPAIR_ROUTES.map((route) => route.path)).toEqual(['', 'intake', 'board', 'parts', 'network']);
    expect(ELECTRONICS_REPAIR_ROUTES[0].redirectTo).toBe('board');

    for (const route of ELECTRONICS_REPAIR_ROUTES.slice(1)) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.EREPAIR_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.EREPAIR_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
    }
  });

  it('maps every ticket status to a step of the public progress bar', () => {
    expect(trackingStep('intake')).toBe(0);
    for (const status of ['waiting_parts', 'in_progress', 'in_microsoldering', 'waiting_quote_approval']) {
      expect(trackingStep(status), status).toBe(1);
    }
    expect(trackingStep('ready_for_pickup')).toBe(2);
    expect(trackingStep('delivered')).toBe(3);
    expect(trackingStep('unexpected')).toBe(0);
  });
});
