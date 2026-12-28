import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AuthApiService, LoginPayload } from '@core/api/auth-api.service';
import { LOCALLY_HANDLED_ERROR_STATUSES } from '@core/http/error-handling.context';
import { environment } from '@env';
import { TEST_API_ORIGIN, TEST_API_BASE_URL } from '../../../testing/api';
import { TEST_PASSWORD } from '../../../testing/credentials';

describe('AuthApiService (SPA Cookie Authentication)', () => {
  let service: AuthApiService;
  let httpTesting: HttpTestingController;
  const originalApiBaseUrl = environment.apiBaseUrl;

  beforeEach(() => {
    environment.apiBaseUrl = TEST_API_BASE_URL;

    TestBed.configureTestingModule({
      providers: [AuthApiService, provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(AuthApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    environment.apiBaseUrl = originalApiBaseUrl;
  });

  it('should fetch the CSRF cookie via getCsrfCookie()', () => {
    service.getCsrfCookie().subscribe();

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`);
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBe(true);
    req.flush('');
  });

  it('should execute getCsrfCookie before POST /auth/login?useCookies=true and load profile on success', () => {
    const payload: LoginPayload = {
      email: 'm.rossi@example.com',
      password: TEST_PASSWORD,
      remember: true,
    };

    let loginResult: unknown = null;
    service.login(payload).subscribe((res) => {
      loginResult = res;
    });

    // 1. First request must be to the CSRF cookie endpoint
    const csrfReq = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`);
    expect(csrfReq.request.method).toBe('GET');
    expect(csrfReq.request.withCredentials).toBe(true);
    csrfReq.flush('');

    // 2. Second request must be the Identity login mutation with useCookies=true
    const loginReq = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/login?useCookies=true`);
    expect(loginReq.request.method).toBe('POST');
    expect(loginReq.request.withCredentials).toBe(true);
    expect(loginReq.request.body).toEqual({
      email: 'm.rossi@example.com',
      password: TEST_PASSWORD,
    });
    loginReq.flush(null);

    // 3. Refresh CSRF cookie bound to authenticated user and fetch /auth/profile
    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');
    const profileReq = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/profile`);
    const mockUser = {
      id: 'usr-001',
      name: 'Marco Rossi',
      email: 'm.rossi@example.com',
      avatar: '',
      role: 'Admin',
      roles: ['ADMIN'],
      active_tenant: { id: 't-1', name: 'Rossi', country: 'IT', role: 'owner' },
    };
    profileReq.flush({ success: true, message: 'OK', data: mockUser });

    expect(loginResult).toEqual({
      success: true,
      message: 'OK',
      data: {
        user: mockUser,
        active_tenant: { id: 't-1', name: 'Rossi', country: 'IT', role: 'owner' },
        tenant_id: 't-1',
      },
    });
  });

  it('should return two-factor challenge directly when login requires 2FA', () => {
    let loginResult: unknown = null;
    service.login({ email: 'm.rossi@example.com', password: TEST_PASSWORD }).subscribe((res) => {
      loginResult = res;
    });

    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');
    const challengeEnvelope = {
      success: true,
      message: 'Two-factor authentication required.',
      data: {
        two_factor_required: true,
        challenge_token: 'chal-123',
        methods: ['totp'],
      },
    };
    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/login?useCookies=true`).flush(challengeEnvelope);

    expect(loginResult).toEqual(challengeEnvelope);
  });

  it('should call POST /auth/two-factor-challenge?useCookies=true with credentials on twoFactorChallenge()', () => {
    const payload = {
      challenge_token: 'a'.repeat(64),
      code: '123456',
    };

    let result: unknown = null;
    service.twoFactorChallenge(payload).subscribe((res) => {
      result = res;
    });

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor-challenge?useCookies=true`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual(payload);
    req.flush(
      { success: true, message: 'Authenticated successfully', data: { authenticated: true } },
      { headers: { 'X-Trusted-Device-Token': 'trusted-tok-999' } }
    );

    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');
    httpTesting
      .expectOne(`${TEST_API_BASE_URL}/auth/profile`)
      .flush({ success: true, message: 'OK', data: { id: 'u1', name: 'A', email: 'a@b.c' } });

    expect((result as { data: { trusted_device_token?: string } }).data.trusted_device_token).toBe('trusted-tok-999');
  });

  it('should call GET /auth/two-factor with credentials on getTwoFactorStatus()', () => {
    service.getTwoFactorStatus().subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/two-factor`);
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBe(true);
    req.flush({
      success: true,
      message: 'Operation successful',
      data: {
        enabled: true,
        pending_setup: false,
        confirmed_at: '2026-01-01T00:00:00Z',
        remaining_recovery_codes: 8,
        required_by_tenant: false,
      },
    });
  });

  it('should call POST /auth/two-factor/enable with credentials on enableTwoFactor()', () => {
    const payload = { current_password: TEST_PASSWORD };
    service.enableTwoFactor(payload).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/two-factor/enable`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual(payload);
    req.flush({
      success: true,
      message: 'Scan the QR code',
      data: { secret: 'SECRET123', otpauth_uri: 'otpauth://totp/...' },
    });
  });

  it('should call POST /auth/two-factor/confirm with credentials on confirmTwoFactor()', () => {
    const payload = { code: '654321' };
    service.confirmTwoFactor(payload).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/two-factor/confirm`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual(payload);
    req.flush({
      success: true,
      message: 'Enabled',
      data: { recovery_codes: ['code-1', 'code-2'] },
    });
  });

  it('should call POST /auth/two-factor/recovery-codes with credentials on getTwoFactorRecoveryCodes()', () => {
    const payload = { current_password: TEST_PASSWORD };
    service.getTwoFactorRecoveryCodes(payload).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/two-factor/recovery-codes`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual(payload);
    req.flush({
      success: true,
      message: 'New recovery codes generated',
      data: { recovery_codes: ['code-a', 'code-b'] },
    });
  });

  it('should call POST /auth/two-factor/disable with credentials on disableTwoFactor()', () => {
    const payload = { current_password: TEST_PASSWORD, code: '123456' };
    service.disableTwoFactor(payload).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/two-factor/disable`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual(payload);
    req.flush({
      success: true,
      message: 'Two-factor authentication disabled.',
      data: {
        enabled: false,
        pending_setup: false,
        confirmed_at: null,
        remaining_recovery_codes: 0,
        required_by_tenant: false,
      },
    });
  });

  it('should call GET /auth/sessions with credentials on getSessions()', () => {
    service.getSessions().subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/sessions`);
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBe(true);
    req.flush({
      success: true,
      message: 'Operation successful',
      data: [[], []],
    });
  });

  it('should call DELETE /auth/sessions/{kind}/{id} with credentials on revokeSession()', () => {
    service.revokeSession('session', 'sess-123').subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/sessions/session/sess-123`);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.withCredentials).toBe(true);
    req.flush({ success: true, message: 'Session revoked.', data: null });
  });

  it('should call POST /auth/sessions/revoke-others with credentials on revokeOtherSessions()', () => {
    const payload = { current_password: TEST_PASSWORD };
    service.revokeOtherSessions(payload).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/sessions/revoke-others`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual(payload);
    req.flush({
      success: true,
      message: 'All other sessions have been signed out.',
      data: { tokens: 1, sessions: 2 },
    });
  });

  it('ends only the impersonation on leaveImpersonation()', () => {
    service.leaveImpersonation().subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/logout?impersonation_only=true`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('should call POST /auth/logout with credentials on logout()', () => {
    service.logout().subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/logout`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    req.flush({ success: true, message: 'Logged out', data: null });
  });

  it('should call GET /auth/profile with credentials on me()', () => {
    service.me().subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/profile`);
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBe(true);
    req.flush({
      success: true,
      message: 'Profile retrieved',
      data: {
        id: 'usr-001',
        name: 'Marco Rossi',
        email: 'm.rossi@example.com',
        avatar: '',
        role: 'Admin',
        roles: ['ADMIN'],
      },
    });
  });

  it('should call POST /auth/switch-tenant with credentials on switchTenant()', () => {
    service.switchTenant({ tenant_id: 't-ch-02' }).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_ORIGIN}/api/v1/auth/switch-tenant`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual({ tenant_id: 't-ch-02' });
    req.flush({ success: true, message: 'Switched', data: null });
  });

  it('should request the CSRF cookie before POST /auth/register', () => {
    service.register({
      first_name: 'Giulia',
      last_name: 'Bianchi',
      email: 'giuliabianchitest@example.com',
      password: TEST_PASSWORD,
      password_confirmation: TEST_PASSWORD,
      company_name: 'Bianchi Srl',
      country: 'IT',
      tax_id: '12345678901',
      terms_accepted: true,
      privacy_accepted: true,
    }).subscribe();

    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/register`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.tax_id).toBe('12345678901');
    req.flush({ success: true });
  });

  it('should send the token of the link to GET /auth/verify-email', () => {
    service.verifyEmail('abc.def').subscribe();

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/verify-email?token=abc.def`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true });
  });

  it('should request the CSRF cookie before POST /auth/resend-verification-email', () => {
    service.resendVerificationEmail('giuliabianchitest@example.com').subscribe();

    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/resend-verification-email`);
    expect(req.request.body).toEqual({ email: 'giuliabianchitest@example.com' });
    req.flush({ success: true });
  });

  it.each([
    ['forgotPassword', 'forgot-password'],
    ['resendResetPasswordEmail', 'resend-reset-password-email'],
  ] as const)('should request the CSRF cookie before %s', (method, path) => {
    service[method]('giuliabianchitest@example.com').subscribe();

    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/${path}`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'giuliabianchitest@example.com' });
    req.flush({ success: true });
  });

  it('should validate a reset token with GET /auth/validate-reset-token', () => {
    service.validateResetToken('abc.def').subscribe();

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/validate-reset-token?token=abc.def`);
    expect(req.request.method).toBe('GET');
    req.flush({ success: true });
  });

  it('should request the CSRF cookie before POST /auth/reset-password', () => {
    const payload = { token: 'abc.def', password: TEST_PASSWORD, password_confirmation: TEST_PASSWORD };
    service.resetPassword(payload).subscribe();

    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/reset-password`);
    expect(req.request.body).toEqual(payload);
    req.flush({ success: true });
  });

  it('should call PUT /auth/password with credentials on changePassword()', () => {
    const payload = {
      current_password: TEST_PASSWORD,
      password: `${TEST_PASSWORD}N`,
      password_confirmation: `${TEST_PASSWORD}N`,
      code: '123456',
    };
    service.changePassword(payload).subscribe();

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/password`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual(payload);
    req.flush({ success: true });
  });

  it('starts an OpenID Connect sign-in and returns the authorization URL', () => {
    let url = '';
    service.startSso('oidc', 'tenant-1').subscribe((value) => (url = value));

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/sso/start`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ tenant_id: 'tenant-1' });
    req.flush({ data: { authorization_url: 'https://idp.example.com/authorize' } });
    expect(url).toBe('https://idp.example.com/authorize');
  });

  it('starts a SAML sign-in and returns the redirect URL', () => {
    let url = '';
    service.startSso('saml', 'tenant-1').subscribe((value) => (url = value));

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/saml/start`);
    req.flush({ data: { redirect_url: 'https://idp.example.com/saml' } });
    expect(url).toBe('https://idp.example.com/saml');
  });

  it('gets the CSRF cookie before exchanging the SSO code, with credentials', () => {
    service.exchangeSsoCode('c'.repeat(64)).subscribe();

    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/sso/exchange`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual({ code: 'c'.repeat(64) });
    req.flush({ data: {} });
  });

  it('discovers the SSO of an email address without a tenant', () => {
    let sso: unknown;
    service.discoverSso('anna@acme.example').subscribe((v) => (sso = v));

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/sso/discover`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'anna@acme.example' });
    req.flush({ data: { sso: { available: true, protocol: 'oidc', tenant_id: 'tenant-1' } } });
    expect(sso).toEqual({ available: true, protocol: 'oidc', tenant_id: 'tenant-1' });
  });

  it('treats a missing discovery answer as unavailable', () => {
    let sso: unknown;
    service.discoverSso('anna@acme.example').subscribe((v) => (sso = v));

    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/sso/discover`).flush({ data: {} });
    expect(sso).toEqual({ available: false, protocol: null, tenant_id: null });
  });

  it('posts the OpenID Connect code and state to the callback with credentials, after the CSRF cookie', () => {
    service.completeOidcSso('abc', 'xyz').subscribe();

    httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');

    const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/sso/callback`);
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual({ code: 'abc', state: 'xyz' });
    req.flush({ data: {} });
  });

  describe('second factor challenge', () => {
    it('answers the challenge with the proofs and the remember device flag, handling the refusals locally', () => {
      service
        .twoFactorChallenge({ challenge_token: 'tok', email_code: '123456', remember_device: true, device_name: 'Laptop' })
        .subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor-challenge?useCookies=true`);
      expect(req.request.method).toBe('POST');
      expect(req.request.withCredentials).toBe(true);
      expect(req.request.body).toEqual({ challenge_token: 'tok', email_code: '123456', remember_device: true, device_name: 'Laptop' });
      expect(req.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toEqual([401, 403, 422, 423, 429]);
      req.flush({ data: {} });
      httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');
      httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/profile`).flush({ success: true, message: 'OK', data: { id: 'u1', name: 'A', email: 'a@b.c' } });
    });

    it('sends the security key assertion with its ceremony', () => {
      service.twoFactorChallenge({ challenge_token: 'tok', webauthn: { ceremony_id: 'c1', credential: { id: 'x' } } }).subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor-challenge?useCookies=true`);
      expect(req.request.body.webauthn).toEqual({ ceremony_id: 'c1', credential: { id: 'x' } });
      req.flush({ data: {} });
      httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');
      httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/profile`).flush({ success: true, message: 'OK', data: { id: 'u1', name: 'A', email: 'a@b.c' } });
    });

    it('asks for an emailed sign-in code', () => {
      let dispatch: unknown;
      service.sendTwoFactorEmailCode('tok').subscribe((res) => (dispatch = res.data));

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/challenge/email`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ challenge_token: 'tok' });
      expect(req.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toContain(429);
      req.flush({ data: { expires_in: 600, resend_available_in: 60 } });
      expect(dispatch).toEqual({ expires_in: 600, resend_available_in: 60 });
    });

    it('asks for the WebAuthn options of the challenge', () => {
      service.twoFactorWebauthnOptions('tok').subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/challenge/webauthn/options`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ challenge_token: 'tok' });
      req.flush({ data: { ceremony_id: 'c1', options: {} } });
    });

    it('sends the remembered device token header with the login', () => {
      const payload: LoginPayload = { email: 'a@b.test', password: TEST_PASSWORD, trusted_device_token: 't'.repeat(64) };
      service.login(payload).subscribe();

      httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');
      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/login?useCookies=true`);
      expect(req.request.headers.get('X-Trusted-Device-Token')).toBe('t'.repeat(64));
      req.flush(null);
      httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');
      httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/profile`).flush({ success: true, message: 'OK', data: { id: 'u1', name: 'A', email: 'a@b.c' } });
    });
  });

  describe('email code factor', () => {
    it('starts the enrolment with the password and confirms it with the code', () => {
      service.enableEmailTwoFactor({ current_password: TEST_PASSWORD }).subscribe();
      const enable = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/email/enable`);
      expect(enable.request.method).toBe('POST');
      expect(enable.request.body).toEqual({ current_password: TEST_PASSWORD });
      enable.flush({ data: { expires_in: 600, resend_available_in: 60 } });

      service.confirmEmailTwoFactor({ code: '123456' }).subscribe();
      const confirm = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/email/confirm`);
      expect(confirm.request.body).toEqual({ code: '123456' });
      confirm.flush({ data: { recovery_codes: [], methods: ['email'] } });
    });

    it('emails a verification code for a sensitive change', () => {
      service.sendEmailVerificationCode().subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/email/send`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({});
      req.flush({ data: { expires_in: 600, resend_available_in: 60 } });
    });

    it('turns the factor off with the password in the body of a DELETE', () => {
      service.disableEmailTwoFactor({ current_password: TEST_PASSWORD }).subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/email`);
      expect(req.request.method).toBe('DELETE');
      expect(req.request.body).toEqual({ current_password: TEST_PASSWORD });
      req.flush({ data: { methods: ['totp'] } });
    });

    it('disables the authenticator with the emailed code as proof', () => {
      service.disableTwoFactor({ current_password: TEST_PASSWORD, email_code: '654321' }).subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/disable`);
      expect(req.request.body).toEqual({ current_password: TEST_PASSWORD, email_code: '654321' });
      req.flush({ data: {} });
    });

    it('changes the password with the emailed code as proof', () => {
      service
        .changePassword({ current_password: TEST_PASSWORD, password: 'n', password_confirmation: 'n', email_code: '111222' })
        .subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/password`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.email_code).toBe('111222');
      req.flush({ data: {} });
    });
  });

  describe('trusted devices', () => {
    it('lists the devices with the days and the switch of the feature', () => {
      let meta: unknown;
      service.getTrustedDevices().subscribe((res) => (meta = res.meta));

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/trusted-devices`);
      expect(req.request.method).toBe('GET');
      req.flush({ data: [], meta: { days: 30, enabled: true } });
      expect(meta).toEqual({ days: 30, enabled: true });
    });

    it('revokes one device and all of them', () => {
      service.revokeTrustedDevice('d1').subscribe();
      const one = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/trusted-devices/d1`);
      expect(one.request.method).toBe('DELETE');
      one.flush({ data: null });

      service.revokeAllTrustedDevices().subscribe();
      const all = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/trusted-devices`);
      expect(all.request.method).toBe('DELETE');
      all.flush({ data: { revoked: 2 } });
    });
  });

  describe('password policy', () => {
    it('checks a candidate password with the account and tenant', () => {
      service.checkPassword({ password: TEST_PASSWORD, email: 'a@b.test', tenant_id: 't1' }).subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/password-policy/check`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ password: TEST_PASSWORD, email: 'a@b.test', tenant_id: 't1' });
      req.flush({ data: { rules: [], acceptable: true, strength: 4 } });
    });

    it('reads the public rules of a tenant and the policy of the signed-in user', () => {
      service.getPasswordPolicyRules('t1').subscribe();
      const rules = httpTesting.expectOne((r) => r.url === `${TEST_API_BASE_URL}/auth/password-policy/rules`);
      expect(rules.request.params.get('tenant_id')).toBe('t1');
      rules.flush({ data: {} });

      service.getPasswordPolicyRules().subscribe();
      const anonymous = httpTesting.expectOne((r) => r.url === `${TEST_API_BASE_URL}/auth/password-policy/rules`);
      expect(anonymous.request.params.has('tenant_id')).toBe(false);
      anonymous.flush({ data: {} });

      service.getPasswordPolicy().subscribe();
      expect(httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/password-policy`).request.method).toBe('GET');
    });
  });

  describe('SMS factor', () => {
    it('asks for a sign-in code by SMS with the challenge token, handling the refusals locally', () => {
      service.sendTwoFactorSmsCode('tok').subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/challenge/sms`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ challenge_token: 'tok' });
      expect(req.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toContain(429);
      req.flush({ data: { expires_in: 600, resend_available_in: 60 } });
    });

    it('answers the challenge with the SMS code', () => {
      service.twoFactorChallenge({ challenge_token: 'tok', sms_code: '123456' }).subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor-challenge?useCookies=true`);
      expect(req.request.body).toEqual({ challenge_token: 'tok', sms_code: '123456' });
      req.flush({ data: {} });
      httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/csrf-cookie`).flush('');
      httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/profile`).flush({ success: true, message: 'OK', data: { id: 'u1', name: 'A', email: 'a@b.c' } });
    });

    it('starts the enrolment with the password and the phone, and confirms it with the code', () => {
      service.enableSmsTwoFactor({ current_password: TEST_PASSWORD, phone: '+41791234567' }).subscribe();
      const enable = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/sms/enable`);
      expect(enable.request.method).toBe('POST');
      expect(enable.request.body).toEqual({ current_password: TEST_PASSWORD, phone: '+41791234567' });
      enable.flush({ data: { phone: '+41*******67', expires_in: 600, resend_available_in: 60 } });

      service.confirmSmsTwoFactor({ code: '123456' }).subscribe();
      const confirm = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/sms/confirm`);
      expect(confirm.request.body).toEqual({ code: '123456' });
      confirm.flush({ data: { recovery_codes: [], methods: ['sms'] } });
    });

    it('sends a verification code by SMS for a sensitive change', () => {
      service.sendSmsVerificationCode().subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/sms/send`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({});
      req.flush({ data: { expires_in: 600, resend_available_in: 60 } });
    });

    it('turns the factor off with the password in the body of a DELETE', () => {
      service.disableSmsTwoFactor({ current_password: TEST_PASSWORD }).subscribe();

      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/sms`);
      expect(req.request.method).toBe('DELETE');
      expect(req.request.body).toEqual({ current_password: TEST_PASSWORD });
      req.flush({ data: { methods: [] } });
    });

    it('accepts the SMS code as proof to disable the authenticator and to change the password', () => {
      service.disableTwoFactor({ current_password: TEST_PASSWORD, sms_code: '111111' }).subscribe();
      const disable = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/two-factor/disable`);
      expect(disable.request.body.sms_code).toBe('111111');
      disable.flush({ data: {} });

      service.changePassword({ current_password: TEST_PASSWORD, password: 'n', password_confirmation: 'n', sms_code: '222222' }).subscribe();
      const change = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/password`);
      expect(change.request.body.sms_code).toBe('222222');
      change.flush({ data: {} });
    });
  });

  describe('session lifecycle helpers', () => {
    it('maps 204 No Content on logout() to a valid ApiResponse', () => {
      let result: unknown = null;
      service.logout().subscribe((res) => {
        result = res;
      });
      const req = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/logout`);
      expect(req.request.method).toBe('POST');
      expect(req.request.withCredentials).toBe(true);
      req.flush(null, { status: 204, statusText: 'No Content' });
      expect(result).toEqual({ success: true, message: '', data: null });
    });

    it('calls POST /auth/switch-tenant and GET /auth/profile via getProfile()', () => {
      service.switchTenant({ tenant_id: 't-ch-02' }).subscribe();
      const switchReq = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/switch-tenant`);
      expect(switchReq.request.method).toBe('POST');
      expect(switchReq.request.body).toEqual({ tenant_id: 't-ch-02' });
      switchReq.flush({ success: true, message: 'OK', data: {} });

      service.getProfile().subscribe();
      const profileReq = httpTesting.expectOne(`${TEST_API_BASE_URL}/auth/profile`);
      expect(profileReq.request.method).toBe('GET');
      profileReq.flush({ success: true, message: 'OK', data: { id: 'u1', name: 'A', email: 'a@b.c' } });
    });
  });
});
