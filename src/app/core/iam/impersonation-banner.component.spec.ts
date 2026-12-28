import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiService } from '../api/auth-api.service';
import { I18nService } from '../i18n';
import { ImpersonationBannerComponent } from './impersonation-banner.component';
import { PermissionStore } from './permission.store';
import { SessionRestartService } from './session-restart.service';

describe('ImpersonationBannerComponent', () => {
  const impersonation = signal<{ active: boolean; actor_id: string | null; expires_at: string | null } | null>(null);
  const restart = vi.fn();
  const leaveImpersonation = vi.fn();

  beforeEach(() => vi.clearAllMocks());

  function render() {
    TestBed.configureTestingModule({
      providers: [
        { provide: PermissionStore, useValue: { impersonation } },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        { provide: AuthApiService, useValue: { leaveImpersonation } },
        { provide: SessionRestartService, useValue: { restart } },
      ],
    });
    const fixture = TestBed.createComponent(ImpersonationBannerComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('renders nothing for a normal session', () => {
    impersonation.set(null);
    expect(render().nativeElement.querySelector('[data-testid="impersonation-banner"]')).toBeNull();
  });

  it.each([
    ['ends it', () => of(undefined)],
    ['restarts even when it is over already', () => throwError(() => new Error('401'))],
  ])('shows the banner during an impersonation and leaving %s', (_case, answer) => {
    leaveImpersonation.mockImplementation(answer);
    impersonation.set({ active: true, actor_id: 'owner-1', expires_at: '2026-11-21T10:30:00Z' });
    const fixture = render();
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('[data-testid="impersonation-banner"]')?.textContent).toContain('IAM.IMPERSONATION_BANNER');

    el.querySelector<HTMLButtonElement>('button')?.click();
    expect(leaveImpersonation).toHaveBeenCalledTimes(1);
    expect(restart).toHaveBeenCalledTimes(1);
  });
});
