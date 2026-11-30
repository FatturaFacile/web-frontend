import { describe, expect, it } from 'vitest';
import { SURGERY_CLINIC_ROUTES } from './surgery-clinic.routes';

describe('surgery clinic routes', () => {
  it('declares every page with a breadcrumb, a title key and a lazy component', () => {
    expect(SURGERY_CLINIC_ROUTES.map((route) => route.path)).toEqual([
      '',
      'board',
      'procedures/:id',
      'procedures/:id/billing',
      'fees',
      'master-data',
      'doctor-portal',
    ]);

    for (const route of SURGERY_CLINIC_ROUTES) {
      expect(route.data?.['breadcrumb'], route.path).toMatch(/^NAV\.SURGERY_/);
      expect(route.data?.['title'], route.path).toMatch(/^PAGE_TITLE\.SURGERY_/);
      expect(route.loadComponent, route.path).toBeTypeOf('function');
      expect(route.canActivate, route.path).toHaveLength(1);
    }
  });

  it('opens the dashboard on the module root', () => {
    expect(SURGERY_CLINIC_ROUTES[0].pathMatch).toBe('full');
  });

  it('guards the clinic pages and the doctor portal with their own module', () => {
    const clinic = SURGERY_CLINIC_ROUTES.filter((route) => route.path !== 'doctor-portal');
    const portal = SURGERY_CLINIC_ROUTES.filter((route) => route.path === 'doctor-portal');

    expect(clinic).toHaveLength(6);
    expect(portal).toHaveLength(1);
    expect(new Set(clinic.map((route) => route.canActivate?.[0])).size).toBe(1);
    expect(clinic[0].canActivate?.[0]).not.toBe(portal[0].canActivate?.[0]);
  });
});
