import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FUTURE_EXPIRY, portalUser } from '../testing/supplier-area-fixtures';
import { SupplierSessionService } from './supplier-session.service';

function create(): SupplierSessionService {
  TestBed.resetTestingModule();
  return TestBed.inject(SupplierSessionService);
}

describe('SupplierSessionService', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it('starts without a session', () => {
    const session = create();
    expect(session.isAuthenticated()).toBe(false);
    expect(session.token()).toBeNull();
    expect(session.expired()).toBe(false);
  });

  it('keeps the token in sessionStorage only, never in localStorage', () => {
    const session = create();
    session.start('tok', FUTURE_EXPIRY, portalUser());
    expect(session.isAuthenticated()).toBe(true);
    expect(sessionStorage.getItem('ff_supplier_area_token')).toBe('tok');
    expect(localStorage.getItem('ff_supplier_area_token')).toBeNull();
  });

  it('restores a stored session and its user', () => {
    create().start('tok', FUTURE_EXPIRY, portalUser({ name: 'Anna' }));
    const restored = create();
    expect(restored.isAuthenticated()).toBe(true);
    expect(restored.user()?.name).toBe('Anna');
  });

  it('expires by itself at the date the API gave', () => {
    const session = create();
    session.start('tok', new Date(Date.now() + 60_000).toISOString(), portalUser());
    vi.advanceTimersByTime(61_000);
    expect(session.isAuthenticated()).toBe(false);
    expect(session.token()).toBeNull();
    expect(session.expired()).toBe(true);
  });

  it('drops a stored session that already expired and says so', () => {
    sessionStorage.setItem('ff_supplier_area_token', 'old');
    sessionStorage.setItem('ff_supplier_area_expires_at', '2000-01-01T00:00:00Z');
    const session = create();
    expect(session.isAuthenticated()).toBe(false);
    expect(session.expired()).toBe(true);
    expect(sessionStorage.getItem('ff_supplier_area_token')).toBeNull();
  });

  it('clear() ends the session on purpose without the expired flag', () => {
    const session = create();
    session.start('tok', FUTURE_EXPIRY, portalUser());
    session.clear();
    expect(session.isAuthenticated()).toBe(false);
    expect(session.expired()).toBe(false);
    expect(sessionStorage.getItem('ff_supplier_area_user')).toBeNull();
  });

  it('acknowledgeExpired() resets the flag and start() too', () => {
    const session = create();
    session.expire();
    expect(session.expired()).toBe(true);
    session.acknowledgeExpired();
    expect(session.expired()).toBe(false);
    session.expire();
    session.start('tok', FUTURE_EXPIRY, portalUser());
    expect(session.expired()).toBe(false);
  });

  it('knows who may manage the colleagues', () => {
    const session = create();
    session.start('tok', FUTURE_EXPIRY, portalUser({ orgRole: 'LOGISTICS' }));
    expect(session.canManageUsers()).toBe(false);
    session.setUser(portalUser({ orgRole: 'ADMIN' }));
    expect(session.canManageUsers()).toBe(true);
  });

  it('stores the supplier identity', () => {
    const session = create();
    session.setSupplier({ id: 's1', companyName: 'Acme SA', tenantId: 't1' });
    expect(session.supplier()?.companyName).toBe('Acme SA');
    session.clear();
    expect(session.supplier()).toBeNull();
  });
});
