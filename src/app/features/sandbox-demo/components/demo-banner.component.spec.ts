import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthStore } from '@core/auth/auth.store';
import { I18nService } from '@core/i18n/i18n.service';
import { SandboxDemoApi } from '../data-access/sandbox-demo-api.service';
import { SandboxStatus } from '../models/sandbox-demo.models';
import { SandboxDemoStore } from '../store/sandbox-demo.store';
import { DemoBannerComponent } from './demo-banner.component';

describe('DemoBannerComponent', () => {
  const current = signal<SandboxStatus | null>(null);
  const collapsed = signal(false);
  const demo = {
    current,
    collapsed,
    busy: signal(null),
    expired: signal(false),
    sinkholeActive: signal(true),
    sinkholeCount: signal(2),
    remainingSeconds: signal(3600),
    personas: () => current()?.personas ?? [],
    t: (key: string) => `[${key}]`,
    refreshCurrent: vi.fn().mockResolvedValue(undefined),
    clearCurrent: vi.fn(),
    switchPersona: vi.fn().mockResolvedValue(true),
    reset: vi.fn().mockResolvedValue(true),
    toggleCollapsed: vi.fn(() => collapsed.update((v) => !v)),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    current.set(null);
    collapsed.set(false);
    TestBed.configureTestingModule({
      imports: [DemoBannerComponent, NoopAnimationsModule],
      providers: [
        { provide: SandboxDemoStore, useValue: demo },
        { provide: AuthStore, useValue: { isAuthenticated: signal(true), activeTenantId: signal('t1') } },
        { provide: I18nService, useValue: { currentLanguage: signal('it') } },
        { provide: SandboxDemoApi, useValue: { getCurrentSinkholeLogs: () => of({ data: [], meta: {} }) } },
      ],
    });
  });

  const sandbox = (): SandboxStatus =>
    ({
      badge_code: 'DEMO_CH',
      badge_label: 'DEMO CH',
      banner_message: 'fictitious',
      expires_at: '2099-01-01T00:00:00Z',
      can_reset: true,
      active_persona: 'CEO',
      personas: [
        { code: 'CEO', label: 'Chief' },
        { code: 'CFO', label: 'Fin' },
      ],
    }) as unknown as SandboxStatus;

  it('renders nothing for a production tenant and asks the API on start', () => {
    const fixture = TestBed.createComponent(DemoBannerComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="demo-banner"]')).toBeNull();
    expect(demo.refreshCurrent).toHaveBeenCalled();
  });

  it('shows badge, message and countdown from the API payload', () => {
    current.set(sandbox());
    const fixture = TestBed.createComponent(DemoBannerComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="demo-banner-badge"]')?.textContent).toContain('DEMO CH');
    expect(el.querySelector('[data-testid="demo-banner-message"]')?.textContent).toContain('fictitious');
    expect(el.querySelector('[data-testid="demo-banner-ttl"]')?.textContent).toContain('01:00:00');
    expect(el.querySelector('[data-testid="demo-banner-sinkhole-count"]')?.textContent).toContain('2');
  });

  it('collapses to the slim bar', () => {
    current.set(sandbox());
    collapsed.set(true);
    const fixture = TestBed.createComponent(DemoBannerComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="demo-banner-message"]')).toBeNull();
    fixture.nativeElement.querySelector('[data-testid="demo-banner-toggle"]').click();
    expect(demo.toggleCollapsed).toHaveBeenCalled();
  });
});
