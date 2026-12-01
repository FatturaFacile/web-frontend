import { describe, expect, it } from 'vitest';
import {
  toLoginOutcome,
  toLoginReceipt,
  toNewOrgUserDto,
  toOrgUserChangesDto,
  toPortalUser,
  toSessionInfo,
  toTwoFactorSetup,
} from './auth.mapper';

const USER = {
  id: 'u1',
  name: 'Giulia',
  email: 'g@x.test',
  org_role: 'admin',
  status: 'active',
  locale: null,
  two_factor_enabled: true,
  two_factor_method: 'totp',
  last_login_at: '2030-01-01T00:00:00Z',
  invited_at: null,
};

describe('auth mapper', () => {
  it('maps a portal user and falls back for roles and statuses it does not know', () => {
    const user = toPortalUser(USER as never);
    expect(user).toMatchObject({ orgRole: 'ADMIN', status: 'ACTIVE', twoFactorEnabled: true, twoFactorMethod: 'totp' });
    const unknown = toPortalUser({ ...USER, org_role: 'god', status: 'weird', two_factor_method: 'sms' } as never);
    expect(unknown).toMatchObject({ orgRole: 'QUALITY', status: 'INVITED', twoFactorMethod: null });
  });

  it('maps the two outcomes of a login', () => {
    expect(
      toLoginOutcome({ status: 'SECOND_FACTOR_REQUIRED', second_factor_token: 'sf', method: 'email', expires_in_seconds: 300 } as never),
    ).toEqual({ status: 'SECOND_FACTOR_REQUIRED', secondFactorToken: 'sf', method: 'email', expiresInSeconds: 300 });
    const done = toLoginOutcome({ status: 'AUTHENTICATED', token: 't', expires_at: '2099-01-01T00:00:00Z', user: USER } as never);
    expect(done.status).toBe('AUTHENTICATED');
  });

  it('gives a default lifetime to a receipt without one', () => {
    expect(toLoginReceipt(null).expiresInSeconds).toBe(600);
    expect(toLoginReceipt({ status: 'SENT', expires_in_seconds: 120 }).expiresInSeconds).toBe(120);
  });

  it('maps the session information', () => {
    const info = toSessionInfo({
      auth_method: 'session',
      user: USER,
      supplier: { id: 's1', company_name: 'Acme', tenant_id: 't1' },
      session: { expires_at: '2099-01-01T00:00:00Z', two_factor_verified: true },
    } as never);
    expect(info).toMatchObject({ authMethod: 'session', expiresAt: '2099-01-01T00:00:00Z', twoFactorVerified: true });
    expect(info.supplier.companyName).toBe('Acme');
  });

  it('maps a second factor setup', () => {
    expect(toTwoFactorSetup({ method: 'totp', secret: 'S', otpauth_uri: 'otpauth://x' } as never)).toEqual({
      method: 'totp',
      secret: 'S',
      otpauthUri: 'otpauth://x',
      sent: false,
      expiresInSeconds: null,
    });
  });

  it('writes the invitation and the changes of a colleague', () => {
    expect(toNewOrgUserDto({ name: ' A ', email: ' a@x.test ', orgRole: 'QUALITY', locale: null })).toEqual({
      name: 'A',
      email: 'a@x.test',
      org_role: 'QUALITY',
    });
    expect(toOrgUserChangesDto({ orgRole: 'ADMIN' })).toEqual({ org_role: 'ADMIN' });
    expect(toOrgUserChangesDto({})).toEqual({});
  });
});
