import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot, UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiService } from '@core/api/auth-api.service';
import { authGuard } from '@core/auth/auth.guard';
import { AuthStore } from '@core/auth/auth.store';
import { I18nService } from '@core/i18n';

/**
 * The server sets `two_factor_setup_required` only once the grace period of the member is over, so a member who is
 * still in the grace period is never sent to the enrolment page, and one whose grace period ended is.
 */
describe('authGuard and the second factor grace period', () => {
  let store: InstanceType<typeof AuthStore>;
  const route = {} as ActivatedRouteSnapshot;
  const state = { url: '/sales/invoices' } as RouterStateSnapshot;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [AuthStore, I18nService, provideHttpClient(), provideHttpClientTesting(), { provide: AuthApiService, useValue: { me: vi.fn() } }],
    });
    store = TestBed.inject(AuthStore);
    store.login();
  });

  it('lets a member in the grace period through, without the enrolment redirect', () => {
    store.setTwoFactorSetupRequired(false);

    expect(TestBed.runInInjectionContext(() => authGuard(route, state))).toBe(true);
  });

  it('sends a member whose grace period is over to the enrolment page, keeping the return URL', () => {
    store.setTwoFactorSetupRequired(true);

    const result = TestBed.runInInjectionContext(() => authGuard(route, state));

    expect(result).toBeInstanceOf(UrlTree);
    expect((result as UrlTree).toString()).toBe('/two-factor-setup?returnUrl=%2Fsales%2Finvoices');
  });
});
