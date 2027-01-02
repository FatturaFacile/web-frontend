import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { magicLandingPath, MagicExchange } from '../../domain/portal-extras.model';
import { SupplierSessionService } from '../../core/supplier-session.service';
import { httpError, i18nStub } from '../../testing/supplier-area-fixtures';
import { magicSessionUser, SupplierMagicLinkPageComponent } from './supplier-magic-link.page';

const EXCHANGE: MagicExchange = {
  token: 'session-token',
  expires_at: '2099-01-01T00:00:00Z',
  purpose: 'purchase_order',
  subject_type: 'purchase_order',
  subject_id: 'po-1',
  supplier: { id: 's1', company_name: 'ACME Spa' },
};

describe('magic link landing', () => {
  it('lands on the record the link was sent for', () => {
    expect(magicLandingPath(EXCHANGE)).toBe('orders/po-1');
    expect(magicLandingPath({ purpose: 'rfq', subject_id: 'r1' })).toBe('rfqs/r1');
    expect(magicLandingPath({ purpose: 'login', subject_id: null })).toBe('onboarding');
  });

  it('gives the session the supplier company as its identity', () => {
    expect(magicSessionUser(EXCHANGE).name).toBe('ACME Spa');
  });
});

describe('SupplierMagicLinkPageComponent', () => {
  const repository = { exchange: vi.fn() };
  const router = { navigate: vi.fn(), navigateByUrl: vi.fn() };

  function setup(token: string | null) {
    TestBed.configureTestingModule({
      imports: [SupplierMagicLinkPageComponent],
      providers: [
        { provide: SupplierPortalExtrasRepository, useValue: repository },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(token === null ? {} : { magic: token }) } } },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
    const fixture = TestBed.createComponent(SupplierMagicLinkPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    repository.exchange.mockReset();
    router.navigate.mockReset();
    router.navigateByUrl.mockReset();
    sessionStorage.clear();
  });

  it('exchanges the link, starts the session and opens the order', () => {
    repository.exchange.mockReturnValue(of(EXCHANGE));
    setup('a'.repeat(64));
    expect(TestBed.inject(SupplierSessionService).token()).toBe('session-token');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/supplier-area/orders/po-1', { replaceUrl: true });
  });

  it('hands a link of a user with a second factor to the login page', () => {
    repository.exchange.mockReturnValue(
      of({ status: 'SECOND_FACTOR_REQUIRED', second_factor_token: 'pending-token', method: 'totp', purpose: 'rfq', subject_id: 'r1' }),
    );
    setup('c'.repeat(64));
    expect(TestBed.inject(SupplierSessionService).token()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/supplier-area/login'], {
      replaceUrl: true,
      queryParams: { returnUrl: '/supplier-area/rfqs/r1' },
      state: { secondFactor: { token: 'pending-token', method: 'totp' } },
    });
  });

  it('goes to the login page without a link', () => {
    setup(null);
    expect(repository.exchange).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalled();
  });

  it('shows why a link that was used or expired fails', () => {
    repository.exchange.mockReturnValue(throwError(() => httpError(410, { detail: 'This portal access link has expired or was already used.' })));
    const fixture = setup('b'.repeat(64));
    expect(fixture.nativeElement.textContent).toContain('expired');
    expect(TestBed.inject(SupplierSessionService).token()).toBeNull();
  });
});
