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
import { SandboxAdminStore } from './sandbox-admin.store';
import { DEMO_POLL_INTERVAL_MS, SandboxDemoStore } from './sandbox-demo.store';

const item = (over: Partial<SandboxStatus> = {}): SandboxStatus =>
  ({
    id: 's1',
    is_sandbox: true,
    status: 'ready',
    sandbox_tenant_id: 'tenant-s1',
    texts: { 'admin.cloned_success': 'ok' },
    ...over,
  }) as SandboxStatus;

describe('SandboxAdminStore', () => {
  const api = {
    listEnvironments: vi.fn(),
    cloneEnvironment: vi.fn(),
    getAdminEnvironment: vi.fn(),
    resetEnvironment: vi.fn(),
    purgeEnvironment: vi.fn(),
  };
  const authApi = { switchTenant: vi.fn(), me: vi.fn() };
  const authStore = { updateProfile: vi.fn(), switchTenant: vi.fn() };
  const router = { navigateByUrl: vi.fn().mockResolvedValue(true) };
  const demo = { addTexts: vi.fn(), t: (key: string) => key, refreshCurrent: vi.fn().mockResolvedValue(undefined) };

  beforeEach(() => {
    vi.clearAllMocks();
    authApi.switchTenant.mockReturnValue(of({}));
    authApi.me.mockReturnValue(of({ data: { id: 'u' } }));
    TestBed.configureTestingModule({
      providers: [
        { provide: SandboxDemoApi, useValue: api },
        { provide: AuthApiService, useValue: authApi },
        { provide: AuthStore, useValue: authStore },
        { provide: SandboxDemoStore, useValue: demo },
        { provide: I18nService, useValue: { currentLanguage: () => 'de' } },
        { provide: Router, useValue: router },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: DEMO_POLL_INTERVAL_MS, useValue: 0 },
      ],
    });
  });

  it('loads the list', async () => {
    api.listEnvironments.mockReturnValue(of([item()]));
    const store = TestBed.inject(SandboxAdminStore);
    await store.load();
    expect(api.listEnvironments).toHaveBeenCalledWith('de');
    expect(store.items()).toHaveLength(1);
  });

  it('clone adds the sandbox and follows its provisioning', async () => {
    api.cloneEnvironment.mockReturnValue(of(item({ status: 'provisioning' })));
    api.getAdminEnvironment.mockReturnValue(of(item()));
    const store = TestBed.inject(SandboxAdminStore);
    expect(await store.clone({ mask_pii_on_clone: true, ttl_hours: 72 })).toBe(true);
    expect(store.hasProvisioning()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(store.items()[0].status).toBe('ready');
    store.stopPolling();
  });

  it('purge removes the sandbox', async () => {
    api.listEnvironments.mockReturnValue(of([item()]));
    api.purgeEnvironment.mockReturnValue(of(undefined));
    const store = TestBed.inject(SandboxAdminStore);
    await store.load();
    await store.purge('s1');
    expect(store.items()).toHaveLength(0);
  });

  it('open switches the tenant to the sandbox tenant', async () => {
    const store = TestBed.inject(SandboxAdminStore);
    expect(await store.open(item())).toBe(true);
    expect(authApi.switchTenant).toHaveBeenCalledWith({ tenant_id: 'tenant-s1' });
    expect(authStore.switchTenant).toHaveBeenCalledWith('tenant-s1');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });
});
