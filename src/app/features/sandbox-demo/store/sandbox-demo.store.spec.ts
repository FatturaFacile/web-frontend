import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiService } from '@core/api/auth-api.service';
import { AuthStore } from '@core/auth/auth.store';
import { I18nService } from '@core/i18n/i18n.service';
import { SandboxDemoApi } from '../data-access/sandbox-demo-api.service';
import { SandboxStatus } from '../models/sandbox-demo.models';
import { DEMO_POLL_INTERVAL_MS, SandboxDemoStore } from './sandbox-demo.store';

function status(overrides: Partial<SandboxStatus> = {}): SandboxStatus {
  return {
    id: 'e1',
    is_sandbox: true,
    status: 'ready',
    progress_percent: 100,
    progress_step: 'ready',
    progress_label: null,
    failure_reason: null,
    environment_type: 'public_evaluator_demo_ch',
    badge_code: 'DEMO_CH',
    badge_label: 'B',
    banner_message: 'M',
    seed_profile_code: 'ch-ticino-precision',
    mask_pii_on_clone: false,
    created_at: '2026-01-01T00:00:00Z',
    expires_at: null,
    seconds_remaining: null,
    can_reset: true,
    provisioning_duration_ms: null,
    sandbox_tenant_id: 't1',
    linked_tenants: [],
    sinkhole: { active: true, intercepted_count: 3, last_intercepted_at: null },
    active_persona: 'CEO',
    personas: [
      { code: 'CEO', role: 'owner', icon: 'crown', label: 'Chief', description: '' },
      { code: 'CFO', role: 'admin', icon: 'coins', label: 'Fin', description: '' },
    ],
    texts: { 'banner.persona_switched': 'now {persona}' },
    locale: 'it',
    ...overrides,
  };
}

describe('SandboxDemoStore', () => {
  const api = {
    getCatalog: vi.fn(),
    createEnvironment: vi.fn(),
    getEnvironment: vi.fn(),
    startSession: vi.fn(),
    getCurrent: vi.fn(),
    switchPersona: vi.fn(),
    resetCurrent: vi.fn(),
  };
  const authStore = { login: vi.fn(), updateProfile: vi.fn(), setTwoFactorSetupRequired: vi.fn() };
  const router = { url: '/sales', navigateByUrl: vi.fn().mockResolvedValue(true) };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: SandboxDemoApi, useValue: api },
        { provide: AuthApiService, useValue: { me: () => of({ data: { id: 'u' } }) } },
        { provide: AuthStore, useValue: authStore },
        { provide: I18nService, useValue: { currentLanguage: () => 'it' } },
        { provide: Router, useValue: router },
        { provide: NzMessageService, useValue: message },
        { provide: DEMO_POLL_INTERVAL_MS, useValue: 0 },
      ],
    });
  });

  it('t() interpolates placeholders and returns empty text when unknown', () => {
    const store = TestBed.inject(SandboxDemoStore);
    expect(store.t('nothing')).toBe('');
    store.addTexts({ 'a.b': 'hi {name}' });
    expect(store.t('a.b', { name: 'X' })).toBe('hi X');
    expect(store.hasTexts()).toBe(true);
  });

  it('loads the catalog once', async () => {
    api.getCatalog.mockReturnValue(of({ locale: 'it', ttl_hours: 24, blueprints: [], texts: { 'launcher.title': 'T' } }));
    const store = TestBed.inject(SandboxDemoStore);
    await store.loadCatalog();
    await store.loadCatalog();
    expect(api.getCatalog).toHaveBeenCalledTimes(1);
    expect(store.t('launcher.title')).toBe('T');
  });

  it('launches: create, poll until ready, open the session and enter the app', async () => {
    api.createEnvironment.mockReturnValue(of({ ...status({ status: 'provisioning', progress_percent: 10 }), access_token: 'tok' }));
    api.getEnvironment.mockReturnValue(of(status()));
    api.startSession.mockReturnValue(
      of({ user: { id: 'u' }, active_tenant: { id: 't1', name: 'n', country: 'CH', role: 'owner' }, sandbox: status() }),
    );
    const store = TestBed.inject(SandboxDemoStore);
    await store.startLaunch('ch-ticino-precision', 'CEO');

    expect(api.getEnvironment).toHaveBeenCalledWith('e1', 'tok', 'it');
    expect(api.startSession).toHaveBeenCalledWith('e1', 'tok', 'CEO');
    expect(authStore.login).toHaveBeenCalledWith('t1', { id: 'u' });
    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
    expect(store.isSandbox()).toBe(true);
    expect(store.launch().phase).toBe('idle');
    expect(store.hasAccessToken()).toBe(false);
  });

  it('a failed provisioning ends in the failed phase with the API reason', async () => {
    api.createEnvironment.mockReturnValue(of({ ...status({ status: 'provisioning' }), access_token: 'tok' }));
    api.getEnvironment.mockReturnValue(of(status({ status: 'failed', failure_reason: 'boom' })));
    const store = TestBed.inject(SandboxDemoStore);
    await store.startLaunch('holding-ch-it');
    expect(store.launch().phase).toBe('failed');
    expect(store.launch().error).toBe('boom');
    expect(api.startSession).not.toHaveBeenCalled();
  });

  it('refreshCurrent keeps a sandbox and clears a production tenant', async () => {
    const store = TestBed.inject(SandboxDemoStore);
    api.getCurrent.mockReturnValue(of(status({ expires_at: '2099-01-01T00:00:00Z' })));
    await store.refreshCurrent();
    expect(store.isSandbox()).toBe(true);
    expect(store.remainingSeconds()).toBeGreaterThan(0);
    expect(store.sinkholeCount()).toBe(3);
    expect(store.activePersona()?.code).toBe('CEO');
    api.getCurrent.mockReturnValue(of({ is_sandbox: false }));
    await store.refreshCurrent();
    expect(store.isSandbox()).toBe(false);
    store.stopTimers();
  });

  it('switches persona without logout and reloads the route', async () => {
    const store = TestBed.inject(SandboxDemoStore);
    api.getCurrent.mockReturnValue(of(status()));
    await store.refreshCurrent();
    api.switchPersona.mockReturnValue(of({ user: { id: 'u2' }, active_tenant: { id: 't1' }, sandbox: status({ active_persona: 'CFO' }) }));
    const done = await store.switchPersona('CFO');
    expect(done).toBe(true);
    expect(authStore.login).toHaveBeenCalledWith('t1', { id: 'u2' });
    expect(authStore.updateProfile).toHaveBeenCalled();
    expect(store.current()?.active_persona).toBe('CFO');
    expect(message.success).toHaveBeenCalledWith('now Fin');
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/sales');
    expect(store.dataVersion()).toBe(1);
  });

  it('reset restores and reloads the route', async () => {
    const store = TestBed.inject(SandboxDemoStore);
    api.resetCurrent.mockReturnValue(of(status()));
    expect(await store.reset()).toBe(true);
    expect(router.navigateByUrl).toHaveBeenLastCalledWith('/sales');
  });
});
