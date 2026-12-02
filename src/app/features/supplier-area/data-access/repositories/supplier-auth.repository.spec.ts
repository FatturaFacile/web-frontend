import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SUPPLIER_TEST_BASE, useTestApiBase } from '../../testing/supplier-area-fixtures';
import { SupplierAuthRepository } from './supplier-auth.repository';

const USER_DTO = {
  id: 'u-1',
  name: 'Giulia',
  email: 'g@x.test',
  org_role: 'OWNER',
  status: 'ACTIVE',
  locale: 'it',
  two_factor_enabled: false,
  two_factor_method: null,
  last_login_at: null,
  invited_at: null,
};

describe('SupplierAuthRepository', () => {
  let repository: SupplierAuthRepository;
  let controller: HttpTestingController;
  let restore: () => void;

  beforeEach(() => {
    restore = useTestApiBase();
    TestBed.configureTestingModule({
      providers: [SupplierAuthRepository, provideHttpClient(), provideHttpClientTesting()],
    });
    repository = TestBed.inject(SupplierAuthRepository);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    controller.verify();
    restore();
  });

  it('requests a login code with the trimmed e-mail and the optional company', () => {
    repository.requestLogin(' a@b.test ', 't-1').subscribe((receipt) => expect(receipt.expiresInSeconds).toBe(600));
    const req = controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/login-request`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'a@b.test', tenant_id: 't-1' });
    req.flush({ data: { expires_in_seconds: 600 } });
  });

  it('omits the company when there is none', () => {
    repository.requestLogin('a@b.test').subscribe();
    const req = controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/login-request`);
    expect(req.request.body).toEqual({ email: 'a@b.test' });
    req.flush({ data: { expires_in_seconds: 600 } });
  });

  it('verifies a code and a magic link on the same endpoint', () => {
    repository.verifyCode('a@b.test', '123456').subscribe();
    const byCode = controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/verify`);
    expect(byCode.request.body).toEqual({ email: 'a@b.test', code: '123456' });
    byCode.flush({ data: { status: 'SECOND_FACTOR_REQUIRED', second_factor_token: 's', method: 'totp', expires_in_seconds: 300 } });

    repository.verifyLink('f'.repeat(64)).subscribe((outcome) => expect(outcome.status).toBe('SECOND_FACTOR_REQUIRED'));
    const byLink = controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/verify`);
    expect(byLink.request.body).toEqual({ token: 'f'.repeat(64) });
    byLink.flush({ data: { status: 'SECOND_FACTOR_REQUIRED', second_factor_token: 's', method: 'email', expires_in_seconds: 300 } });
  });

  it('sends the second factor code with its challenge token', () => {
    repository.secondFactor('sf', '654321').subscribe();
    const req = controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/second-factor`);
    expect(req.request.body).toEqual({ second_factor_token: 'sf', code: '654321' });
    req.flush({
      data: { status: 'AUTHENTICATED', token: 'tok', expires_at: '2099-01-01T00:00:00Z', user: USER_DTO },
    });
  });

  it('maps the colleagues of the organisation', () => {
    repository.users().subscribe((users) => {
      expect(users[0].orgRole).toBe('OWNER');
      expect(users[0].twoFactorEnabled).toBe(false);
    });
    controller.expectOne(`${SUPPLIER_TEST_BASE}/org/users`).flush({ data: [USER_DTO] });
  });

  it('calls the management endpoints of a colleague', () => {
    repository.suspendUser('u-2').subscribe();
    controller.expectOne(`${SUPPLIER_TEST_BASE}/org/users/u-2/suspend`).flush({ data: USER_DTO });
    repository.reactivateUser('u-2').subscribe();
    controller.expectOne(`${SUPPLIER_TEST_BASE}/org/users/u-2/reactivate`).flush({ data: USER_DTO });
    repository.updateUser('u-2', { orgRole: 'QUALITY' }).subscribe();
    const update = controller.expectOne(`${SUPPLIER_TEST_BASE}/org/users/u-2`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toMatchObject({ org_role: 'QUALITY' });
    update.flush({ data: USER_DTO });
  });

  it('uses the second factor endpoints', () => {
    repository.setupTwoFactor('totp').subscribe();
    controller
      .expectOne(`${SUPPLIER_TEST_BASE}/auth/2fa/setup`)
      .flush({ data: { method: 'totp', secret: 'S', otpauth_uri: 'otpauth://x', sent: false, expires_in_seconds: null } });
    repository.enableTwoFactor('totp', '123456').subscribe();
    const enable = controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/2fa/enable`);
    expect(enable.request.body).toEqual({ method: 'totp', code: '123456' });
    enable.flush({ data: USER_DTO });
    repository.sendDisableCode().subscribe();
    controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/2fa/send-code`).flush({});
    repository.disableTwoFactor('123456').subscribe();
    const disable = controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/2fa/disable`);
    expect(disable.request.body).toEqual({ code: '123456' });
    disable.flush({ data: USER_DTO });
  });

  it('reads the session and logs out', () => {
    repository.logout().subscribe();
    controller.expectOne(`${SUPPLIER_TEST_BASE}/auth/logout`).flush({});
  });
});
