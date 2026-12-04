import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierSessionService } from '../core/supplier-session.service';
import { SupplierAuthRepository } from '../data-access/repositories/supplier-auth.repository';
import { TwoFactorSetup } from '../domain/auth.model';
import { FUTURE_EXPIRY, httpError, i18nStub, portalUser } from '../testing/supplier-area-fixtures';
import { SecurityStore, TeamStore } from './team-security.stores';

function repositoryStub() {
  return {
    users: vi.fn(),
    inviteUser: vi.fn(),
    updateUser: vi.fn(),
    suspendUser: vi.fn(),
    reactivateUser: vi.fn(),
    setupTwoFactor: vi.fn(),
    enableTwoFactor: vi.fn(),
    sendDisableCode: vi.fn(),
    disableTwoFactor: vi.fn(),
  };
}

describe('team and security stores', () => {
  let repository: ReturnType<typeof repositoryStub>;

  beforeEach(() => {
    sessionStorage.clear();
    repository = repositoryStub();
    TestBed.configureTestingModule({
      providers: [
        TeamStore,
        SecurityStore,
        { provide: SupplierAuthRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub({ 'SUPPLIER_AREA.ERROR.GENERIC': 'Generic' }) },
      ],
    });
  });

  describe('TeamStore', () => {
    it('loads the colleagues', async () => {
      repository.users.mockReturnValue(of([portalUser(), portalUser({ id: 'u-2' })]));
      const store = TestBed.inject(TeamStore);
      await store.load();
      expect(store.users()).toHaveLength(2);
      expect(store.loading()).toBe(false);
      expect(store.error()).toBeNull();
    });

    it('shows a readable error when the list cannot be loaded', async () => {
      repository.users.mockReturnValue(throwError(() => httpError(500)));
      const store = TestBed.inject(TeamStore);
      await store.load();
      expect(store.error()).toBe('Generic');
      expect(store.users()).toEqual([]);
    });

    it('appends an invited colleague and clears the busy marker', async () => {
      repository.inviteUser.mockReturnValue(of(portalUser({ id: 'u-9', status: 'INVITED' })));
      const store = TestBed.inject(TeamStore);
      const outcome = await store.invite({ name: 'A', email: 'a@x.test', orgRole: 'QUALITY', locale: 'en' });
      expect(outcome.ok).toBe(true);
      expect(store.users().map((user) => user.id)).toEqual(['u-9']);
      expect(store.busy()).toBeNull();
    });

    it('reports a refused invitation without touching the list', async () => {
      repository.inviteUser.mockReturnValue(throwError(() => httpError(422, { errors: { email: ['Taken'] } })));
      const store = TestBed.inject(TeamStore);
      const outcome = await store.invite({ name: 'A', email: 'a@x.test', orgRole: 'QUALITY', locale: null });
      expect(outcome).toMatchObject({ ok: false, message: 'Taken' });
      expect(store.users()).toEqual([]);
      expect(store.busy()).toBeNull();
    });

    it('replaces a colleague after a role change, a suspension and a reactivation', async () => {
      repository.users.mockReturnValue(of([portalUser({ id: 'u-2', orgRole: 'LOGISTICS' })]));
      const store = TestBed.inject(TeamStore);
      await store.load();

      repository.updateUser.mockReturnValue(of(portalUser({ id: 'u-2', orgRole: 'QUALITY' })));
      await store.update('u-2', { orgRole: 'QUALITY' });
      expect(store.users()[0].orgRole).toBe('QUALITY');

      repository.suspendUser.mockReturnValue(of(portalUser({ id: 'u-2', status: 'SUSPENDED' })));
      await store.suspend('u-2');
      expect(store.users()[0].status).toBe('SUSPENDED');

      repository.reactivateUser.mockReturnValue(of(portalUser({ id: 'u-2', status: 'ACTIVE' })));
      await store.reactivate('u-2');
      expect(store.users()[0].status).toBe('ACTIVE');
    });
  });

  describe('SecurityStore', () => {
    const totp: TwoFactorSetup = {
      method: 'totp',
      secret: 'ABCDEF',
      otpauthUri: 'otpauth://totp/x',
      sent: false,
      expiresInSeconds: null,
    };

    it('shows the authenticator secret, then enables the factor with the first code', async () => {
      const session = TestBed.inject(SupplierSessionService);
      session.start('tok', FUTURE_EXPIRY, portalUser());
      repository.setupTwoFactor.mockReturnValue(of(totp));
      repository.enableTwoFactor.mockReturnValue(of(portalUser({ twoFactorEnabled: true, twoFactorMethod: 'totp' })));
      const store = TestBed.inject(SecurityStore);

      await store.begin('totp');
      expect(store.step()).toBe('confirm-enable');
      expect(store.setup()?.secret).toBe('ABCDEF');

      const outcome = await store.confirmEnable('123456');
      expect(outcome.ok).toBe(true);
      expect(repository.enableTwoFactor).toHaveBeenCalledWith('totp', '123456');
      expect(store.step()).toBe('idle');
      expect(store.setup()).toBeNull();
      expect(session.user()?.twoFactorEnabled).toBe(true);
    });

    it('stays on the confirmation step when the code is refused', async () => {
      repository.setupTwoFactor.mockReturnValue(of(totp));
      repository.enableTwoFactor.mockReturnValue(throwError(() => httpError(422, { detail: 'Wrong code' })));
      const store = TestBed.inject(SecurityStore);
      await store.begin('totp');
      const outcome = await store.confirmEnable('000000');
      expect(outcome).toMatchObject({ ok: false, message: 'Wrong code' });
      expect(store.step()).toBe('confirm-enable');
      expect(store.busy()).toBe(false);
    });

    it('mails a code to switch off the e-mail factor, an authenticator app needs no mail', async () => {
      const session = TestBed.inject(SupplierSessionService);
      const store = TestBed.inject(SecurityStore);

      session.start('tok', FUTURE_EXPIRY, portalUser({ twoFactorEnabled: true, twoFactorMethod: 'totp' }));
      await store.beginDisable();
      expect(repository.sendDisableCode).not.toHaveBeenCalled();
      expect(store.step()).toBe('confirm-disable');

      store.cancel();
      session.setUser(portalUser({ twoFactorEnabled: true, twoFactorMethod: 'email' }));
      repository.sendDisableCode.mockReturnValue(of(undefined));
      await store.beginDisable();
      expect(repository.sendDisableCode).toHaveBeenCalledTimes(1);
    });

    it('switches the factor off with a code and updates the session user', async () => {
      const session = TestBed.inject(SupplierSessionService);
      session.start('tok', FUTURE_EXPIRY, portalUser({ twoFactorEnabled: true, twoFactorMethod: 'totp' }));
      repository.disableTwoFactor.mockReturnValue(of(portalUser({ twoFactorEnabled: false })));
      const store = TestBed.inject(SecurityStore);
      await store.beginDisable();
      const outcome = await store.confirmDisable('123456');
      expect(outcome.ok).toBe(true);
      expect(store.step()).toBe('idle');
      expect(session.user()?.twoFactorEnabled).toBe(false);
    });
  });
});
