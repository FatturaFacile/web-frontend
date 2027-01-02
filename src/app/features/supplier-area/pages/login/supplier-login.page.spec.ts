import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierSessionService } from '../../core/supplier-session.service';
import { SupplierAuthRepository } from '../../data-access/repositories/supplier-auth.repository';
import { LoginOutcome } from '../../domain/auth.model';
import { FUTURE_EXPIRY, httpError, i18nStub, portalUser } from '../../testing/supplier-area-fixtures';
import { SupplierLoginPageComponent } from './supplier-login.page';

const MAGIC_TOKEN = 'ab'.repeat(32);

const authenticated: LoginOutcome = {
  status: 'AUTHENTICATED',
  token: 'session-token',
  expiresAt: FUTURE_EXPIRY,
  user: portalUser({ locale: 'de' }),
};

describe('SupplierLoginPageComponent', () => {
  let repository: {
    requestLogin: ReturnType<typeof vi.fn>;
    verifyCode: ReturnType<typeof vi.fn>;
    verifyLink: ReturnType<typeof vi.fn>;
    secondFactor: ReturnType<typeof vi.fn>;
  };
  let navigateByUrl: ReturnType<typeof vi.fn>;
  let i18n: ReturnType<typeof i18nStub>;

  async function setup(query: Record<string, string> = {}): Promise<ComponentFixture<SupplierLoginPageComponent>> {
    TestBed.configureTestingModule({
      imports: [SupplierLoginPageComponent],
      providers: [
        { provide: SupplierAuthRepository, useValue: repository },
        { provide: I18nService, useValue: i18n },
        { provide: Router, useValue: { navigateByUrl } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
      ],
    });
    const fixture = TestBed.createComponent(SupplierLoginPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function type(fixture: ComponentFixture<SupplierLoginPageComponent>, selector: string, value: string): void {
    const input: HTMLInputElement = fixture.nativeElement.querySelector(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(fixture: ComponentFixture<SupplierLoginPageComponent>): void {
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  function step(fixture: ComponentFixture<SupplierLoginPageComponent>): string {
    return (fixture.componentInstance as unknown as { step: () => string }).step();
  }

  beforeEach(() => {
    sessionStorage.clear();
    navigateByUrl = vi.fn().mockResolvedValue(true);
    i18n = i18nStub();
    repository = {
      requestLogin: vi.fn().mockReturnValue(of({ expiresInSeconds: 600 })),
      verifyCode: vi.fn().mockReturnValue(of(authenticated)),
      verifyLink: vi.fn().mockReturnValue(of(authenticated)),
      secondFactor: vi.fn().mockReturnValue(of(authenticated)),
    };
  });

  it('starts on the e-mail step without calling the API', async () => {
    const fixture = await setup();
    expect(step(fixture)).toBe('email');
    expect(repository.requestLogin).not.toHaveBeenCalled();
  });

  it('does not send an invalid e-mail address and explains why', async () => {
    const fixture = await setup();
    type(fixture, '#supplier-login-email', 'not-an-email');
    submit(fixture);
    expect(repository.requestLogin).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.field-error').textContent).toContain('SUPPLIER_AREA.VALIDATION.EMAIL');
  });

  it('shows the same "code sent" message whatever the address (no enumeration)', async () => {
    const fixture = await setup();
    type(fixture, '#supplier-login-email', 'nobody@unknown.test');
    submit(fixture);
    expect(repository.requestLogin).toHaveBeenCalledWith('nobody@unknown.test', null);
    expect(step(fixture)).toBe('code');
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_QUALIFICATION.PORTAL.LOGIN.CODE_SENT');
  });

  it('passes the company of an invitation link (?tenant=) to the request', async () => {
    const fixture = await setup({ tenant: 'tenant-7' });
    type(fixture, '#supplier-login-email', 'a@b.test');
    submit(fixture);
    expect(repository.requestLogin).toHaveBeenCalledWith('a@b.test', 'tenant-7');
  });

  it('signs in with the code, applies the language of the user and goes to the onboarding', async () => {
    const fixture = await setup();
    type(fixture, '#supplier-login-email', 'giulia@fornitore.test');
    submit(fixture);
    type(fixture, '#supplier-login-code', '123 456');
    submit(fixture);
    expect(repository.verifyCode).toHaveBeenCalledWith('giulia@fornitore.test', '123456');
    expect(TestBed.inject(SupplierSessionService).token()).toBe('session-token');
    expect(i18n.currentLanguage()).toBe('de');
    expect(navigateByUrl).toHaveBeenCalledWith('/supplier-area/onboarding', { replaceUrl: true });
  });

  it('refuses a malformed code without calling the API', async () => {
    const fixture = await setup();
    type(fixture, '#supplier-login-email', 'a@b.test');
    submit(fixture);
    type(fixture, '#supplier-login-code', '12ab');
    submit(fixture);
    expect(repository.verifyCode).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.field-error').textContent).toContain('SUPPLIER_AREA.VALIDATION.CODE');
  });

  it('shows the server refusal of a wrong code and stays on the code step', async () => {
    repository.verifyCode.mockReturnValue(
      throwError(() => httpError(422, { invalid_params: [{ code: 'invalid_code' }] })),
    );
    i18n.translate = (key: string) => (key === 'SUPPLIER_QUALIFICATION.ERROR.invalid_code' ? 'Code refused' : key);
    const fixture = await setup();
    type(fixture, '#supplier-login-email', 'a@b.test');
    submit(fixture);
    type(fixture, '#supplier-login-code', '000000');
    submit(fixture);
    expect(step(fixture)).toBe('code');
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Code refused');
    expect(TestBed.inject(SupplierSessionService).isAuthenticated()).toBe(false);
  });

  it('verifies a magic link by itself and honours a safe return URL', async () => {
    const fixture = await setup({ token: MAGIC_TOKEN, returnUrl: '/supplier-area/orders/9' });
    expect(repository.verifyLink).toHaveBeenCalledWith(MAGIC_TOKEN);
    expect(navigateByUrl).toHaveBeenCalledWith('/supplier-area/orders/9', { replaceUrl: true });
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('ignores an open redirect in the return URL', async () => {
    await setup({ token: MAGIC_TOKEN, returnUrl: 'https://evil.test/' });
    expect(navigateByUrl).toHaveBeenCalledWith('/supplier-area/onboarding', { replaceUrl: true });
  });

  it('refuses a malformed link without calling the API', async () => {
    const fixture = await setup({ token: 'short' });
    expect(repository.verifyLink).not.toHaveBeenCalled();
    expect(step(fixture)).toBe('email');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('falls back to the e-mail step when the link is refused', async () => {
    repository.verifyLink.mockReturnValue(throwError(() => httpError(422, { invalid_params: [{ code: 'invalid_code' }] })));
    const fixture = await setup({ token: MAGIC_TOKEN });
    expect(step(fixture)).toBe('email');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('asks for the second factor before it starts the session', async () => {
    repository.verifyCode.mockReturnValue(
      of({ status: 'SECOND_FACTOR_REQUIRED', secondFactorToken: 'sf-1', method: 'email', expiresInSeconds: 300 }),
    );
    const fixture = await setup();
    type(fixture, '#supplier-login-email', 'a@b.test');
    submit(fixture);
    type(fixture, '#supplier-login-code', '123456');
    submit(fixture);
    expect(step(fixture)).toBe('second-factor');
    expect(TestBed.inject(SupplierSessionService).isAuthenticated()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_QUALIFICATION.PORTAL.LOGIN.SECOND_FACTOR_EMAIL');

    type(fixture, '#supplier-login-second-factor', '654321');
    submit(fixture);
    expect(repository.secondFactor).toHaveBeenCalledWith('sf-1', '654321');
    expect(TestBed.inject(SupplierSessionService).isAuthenticated()).toBe(true);
  });

  it('goes back to the e-mail step and forgets the second factor challenge', async () => {
    repository.verifyCode.mockReturnValue(
      of({ status: 'SECOND_FACTOR_REQUIRED', secondFactorToken: 'sf-1', method: 'totp', expiresInSeconds: 300 }),
    );
    const fixture = await setup();
    type(fixture, '#supplier-login-email', 'a@b.test');
    submit(fixture);
    type(fixture, '#supplier-login-code', '123456');
    submit(fixture);
    (fixture.nativeElement.querySelector('button[nzType="link"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(step(fixture)).toBe('email');
  });

  it('tells the supplier the session ended when it expired', async () => {
    const fixture = await setup();
    TestBed.inject(SupplierSessionService).expire();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('SUPPLIER_QUALIFICATION.PORTAL.LOGIN.SESSION_EXPIRED');
  });

  it('asks the second factor a magic link still needs', async () => {
    TestBed.overrideProvider(Location, { useValue: { getState: () => ({ secondFactor: { token: 'pending-token', method: 'email' } }) } });

    const fixture = await setup();

    expect(step(fixture)).toBe('second-factor');
    expect(repository.verifyLink).not.toHaveBeenCalled();
  });
});
