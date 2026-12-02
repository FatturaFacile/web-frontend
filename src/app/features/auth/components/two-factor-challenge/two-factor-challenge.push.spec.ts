import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiService, TwoFactorMethod, WebAuthnService } from '@core';
import { icons } from '../../../../icons-provider';
import { PUSH_POLL_INTERVAL_MS, TwoFactorChallengeComponent } from './two-factor-challenge.component';

describe('TwoFactorChallengeComponent push approval and lock countdown', () => {
  const twoFactorChallenge = vi.fn();
  const requestTwoFactorPush = vi.fn();
  const twoFactorPushStatus = vi.fn();

  function create(methods: TwoFactorMethod[] = ['push', 'totp', 'recovery_code'], defaultMethod: TwoFactorMethod | null = 'push') {
    TestBed.configureTestingModule({
      imports: [TwoFactorChallengeComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzIcons(icons),
        { provide: AuthApiService, useValue: { twoFactorChallenge, requestTwoFactorPush, twoFactorPushStatus } },
        { provide: WebAuthnService, useValue: { isSupported: () => true, get: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(TwoFactorChallengeComponent);
    fixture.componentRef.setInput('challengeToken', 'tok');
    fixture.componentRef.setInput('methods', methods);
    fixture.componentRef.setInput('defaultMethod', defaultMethod);
    const succeeded = vi.fn();
    const restart = vi.fn();
    fixture.componentInstance.succeeded.subscribe(succeeded);
    fixture.componentInstance.restart.subscribe(restart);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, succeeded, restart };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    [twoFactorChallenge, requestTwoFactorPush, twoFactorPushStatus].forEach((m) => m.mockReset());
    requestTwoFactorPush.mockReturnValue(of({ success: true, data: { request_id: 'req-1', number: 42, expires_in: 120 } }));
  });

  afterEach(() => vi.useRealTimers());

  it('opens the request, shows the number and polls until approved, then answers the challenge once', () => {
    twoFactorPushStatus
      .mockReturnValueOnce(of({ success: true, data: { status: 'pending' } }))
      .mockReturnValueOnce(of({ success: true, data: { status: 'approved' } }));
    twoFactorChallenge.mockReturnValue(of({ success: true, data: { user: { email: 'a@b.ch' } } }));
    const { fixture, succeeded } = create();

    expect(requestTwoFactorPush).toHaveBeenCalledWith('tok');
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="push-number"]')?.textContent).toContain('42');

    vi.advanceTimersByTime(PUSH_POLL_INTERVAL_MS);
    expect(twoFactorChallenge).not.toHaveBeenCalled();
    vi.advanceTimersByTime(PUSH_POLL_INTERVAL_MS);

    expect(twoFactorPushStatus).toHaveBeenCalledWith('tok', 'req-1');
    expect(twoFactorChallenge).toHaveBeenCalledTimes(1);
    expect(twoFactorChallenge.mock.calls[0][0]).toMatchObject({ challenge_token: 'tok', push: { request_id: 'req-1' } });
    expect(succeeded).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(PUSH_POLL_INTERVAL_MS * 3);
    expect(twoFactorPushStatus).toHaveBeenCalledTimes(2);
  });

  it('stops polling on denial and lets the user retry with a new request', () => {
    twoFactorPushStatus.mockReturnValue(of({ success: true, data: { status: 'denied' } }));
    const { fixture, component } = create();

    vi.advanceTimersByTime(PUSH_POLL_INTERVAL_MS);
    fixture.detectChanges();

    expect(component['pushState']()).toBe('denied');
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="push-retry"]')).not.toBeNull();
    vi.advanceTimersByTime(PUSH_POLL_INTERVAL_MS * 3);
    expect(twoFactorPushStatus).toHaveBeenCalledTimes(1);

    component['startPush']();
    expect(requestTwoFactorPush).toHaveBeenCalledTimes(2);
    expect(component['pushState']()).toBe('waiting');
  });

  it('cleans the polling timer when another method is chosen or the component is destroyed', () => {
    twoFactorPushStatus.mockReturnValue(of({ success: true, data: { status: 'pending' } }));
    const { fixture, component } = create();

    vi.advanceTimersByTime(PUSH_POLL_INTERVAL_MS);
    expect(twoFactorPushStatus).toHaveBeenCalledTimes(1);

    component['selectMethod']('totp');
    vi.advanceTimersByTime(PUSH_POLL_INTERVAL_MS * 3);
    expect(twoFactorPushStatus).toHaveBeenCalledTimes(1);

    component['selectMethod']('push');
    vi.advanceTimersByTime(PUSH_POLL_INTERVAL_MS);
    expect(twoFactorPushStatus).toHaveBeenCalledTimes(2);
    fixture.destroy();
    vi.advanceTimersByTime(PUSH_POLL_INTERVAL_MS * 3);
    expect(twoFactorPushStatus).toHaveBeenCalledTimes(2);
  });

  it('shows a failure when the request cannot be opened', () => {
    requestTwoFactorPush.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
    const { component } = create();

    expect(component['pushState']()).toBe('failed');
  });

  it('counts down an account lock on the challenge and blocks submitting until it ends', () => {
    twoFactorChallenge.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 423, error: { retry_after: 3, locked_until: '2030-01-01T00:00:00Z' } })),
    );
    const { fixture, component, restart } = create(['totp', 'recovery_code'], 'totp');
    component['form'].controls.code.setValue('123456');

    component['submit']();
    fixture.detectChanges();

    expect(restart).not.toHaveBeenCalled();
    expect(component['lockRemaining']()).toBe(3);
    expect(component['canSubmit']()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="challenge-locked"]')).not.toBeNull();

    vi.advanceTimersByTime(3000);
    expect(component['lockRemaining']()).toBe(0);
    expect(component['canSubmit']()).toBe(true);
  });

  it('goes back to the login when the lock has no known end', () => {
    twoFactorChallenge.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 423, error: null })));
    const { component, restart } = create(['totp', 'recovery_code'], 'totp');
    component['form'].controls.code.setValue('123456');

    component['submit']();

    expect(restart).toHaveBeenCalledTimes(1);
  });
});
