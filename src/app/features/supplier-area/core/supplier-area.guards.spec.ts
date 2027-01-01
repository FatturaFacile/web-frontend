import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, convertToParamMap, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { FUTURE_EXPIRY, portalUser } from '../testing/supplier-area-fixtures';
import { supplierAreaAuthGuard, supplierAreaGuestGuard, supplierAreaRoleGuard } from './supplier-area.guards';
import { SupplierSessionService } from './supplier-session.service';

function run<T>(fn: () => T): T {
  return TestBed.runInInjectionContext(fn);
}

function state(url: string): RouterStateSnapshot {
  return { url } as RouterStateSnapshot;
}

function route(query: Record<string, string> = {}): ActivatedRouteSnapshot {
  return { queryParamMap: convertToParamMap(query) } as ActivatedRouteSnapshot;
}

describe('supplier area guards', () => {
  let session: SupplierSessionService;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({});
    session = TestBed.inject(SupplierSessionService);
    router = TestBed.inject(Router);
  });

  describe('supplierAreaAuthGuard', () => {
    it('lets a signed-in supplier through', () => {
      session.start('tok', FUTURE_EXPIRY, portalUser());
      expect(run(() => supplierAreaAuthGuard(route(), state('/supplier-area/orders')))).toBe(true);
    });

    it('redirects an anonymous visitor to the supplier login with the page to return to', () => {
      const result = run(() => supplierAreaAuthGuard(route(), state('/supplier-area/orders/42'))) as UrlTree;
      expect(router.serializeUrl(result)).toBe('/supplier-area/login?returnUrl=%2Fsupplier-area%2Forders%2F42');
    });

    it('never redirects back to another site', () => {
      const result = run(() => supplierAreaAuthGuard(route(), state('//evil.test/x'))) as UrlTree;
      expect(router.serializeUrl(result)).toBe('/supplier-area/login');
    });

    it('marks a stale session as expired', () => {
      session.start('tok', '2000-01-01T00:00:00Z', portalUser());
      const result = run(() => supplierAreaAuthGuard(route(), state('/supplier-area/dossier')));
      expect(result).toBeInstanceOf(UrlTree);
      expect(session.expired()).toBe(true);
    });
  });

  describe('supplierAreaGuestGuard', () => {
    it('shows the login to an anonymous visitor', () => {
      expect(run(() => supplierAreaGuestGuard(route(), state('/supplier-area/login')))).toBe(true);
    });

    it('sends a signed-in supplier to the onboarding', () => {
      session.start('tok', FUTURE_EXPIRY, portalUser());
      const result = run(() => supplierAreaGuestGuard(route(), state('/supplier-area/login'))) as UrlTree;
      expect(router.serializeUrl(result)).toBe('/supplier-area/onboarding');
    });

    it('lets a magic link replace the current session', () => {
      session.start('tok', FUTURE_EXPIRY, portalUser());
      expect(run(() => supplierAreaGuestGuard(route({ token: 'a'.repeat(64) }), state('/supplier-area/login')))).toBe(true);
    });
  });

  describe('supplierAreaRoleGuard', () => {
    const guard = supplierAreaRoleGuard('OWNER', 'ADMIN');

    it('lets an allowed role through', () => {
      session.start('tok', FUTURE_EXPIRY, portalUser({ orgRole: 'ADMIN' }));
      expect(run(() => guard(route(), state('/supplier-area/team')))).toBe(true);
    });

    it('sends other roles to the onboarding', () => {
      session.start('tok', FUTURE_EXPIRY, portalUser({ orgRole: 'QUALITY' }));
      const result = run(() => guard(route(), state('/supplier-area/team'))) as UrlTree;
      expect(router.serializeUrl(result)).toBe('/supplier-area/onboarding');
    });

    it('sends a session without a known user to the onboarding', () => {
      const result = run(() => guard(route(), state('/supplier-area/team'))) as UrlTree;
      expect(router.serializeUrl(result)).toBe('/supplier-area/onboarding');
    });
  });
});
