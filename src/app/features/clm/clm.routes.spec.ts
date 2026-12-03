import { describe, expect, it } from 'vitest';
import { CLM_ROUTES } from './clm.routes';

describe('CLM_ROUTES', () => {
  it('declares repository, detail, and clause-library routes with translation keys', () => {
    expect(CLM_ROUTES.map((r) => r.path)).toEqual(['', 'contracts/:id', 'clause-library']);

    for (const route of CLM_ROUTES) {
      expect(route.data?.['breadcrumb']).toMatch(/^NAV\.CLM/);
      expect(route.data?.['title']).toMatch(/^PAGE_TITLE\.CLM/);
      expect(route.loadComponent).toBeTypeOf('function');
    }
  });
});
