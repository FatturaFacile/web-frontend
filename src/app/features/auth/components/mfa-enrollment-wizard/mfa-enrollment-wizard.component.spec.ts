import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthApiService, AuthStore, IamApiService, PasskeyUnavailableError, WebAuthnService } from '@core';
import { icons } from '../../../../icons-provider';
import { MfaEnrollmentWizardComponent } from './mfa-enrollment-wizard.component';

const envelope = <T>(data: T) => ({ success: true, message: '', data });

describe('MfaEnrollmentWizardComponent', () => {
  const authApi = { enableTwoFactor: vi.fn(), confirmTwoFactor: vi.fn() };
  const iam = { beginPasskeyRegistration: vi.fn(), finishPasskeyRegistration: vi.fn() };
  const webauthn = { isSupported: vi.fn(), create: vi.fn() };
  const store = { setTwoFactorSetupRequired: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    webauthn.isSupported.mockReturnValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: AuthApiService, useValue: authApi },
        { provide: IamApiService, useValue: iam },
        { provide: WebAuthnService, useValue: webauthn },
        { provide: AuthStore, useValue: store },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  function create() {
    const fixture = TestBed.createComponent(MfaEnrollmentWizardComponent);
    fixture.detectChanges();
    const completed = vi.fn();
    fixture.componentInstance.completed.subscribe(completed);
    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement, completed };
  }

  const click = (el: HTMLElement, testId: string) => (el.querySelector(`[data-testid="${testId}"]`) as HTMLButtonElement).click();

  it('offers a passkey or an authenticator app, and no skip unless allowed', () => {
    const { el } = create();

    expect(el.querySelector('[data-testid="choose-passkey"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="choose-totp"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="wizard-skip"]')).toBeNull();
  });

  it('lets a member in the grace period skip', () => {
    const fixture = TestBed.createComponent(MfaEnrollmentWizardComponent);
    fixture.componentRef.setInput('allowSkip', true);
    fixture.detectChanges();
    const skipped = vi.fn();
    fixture.componentInstance.skipped.subscribe(skipped);

    click(fixture.nativeElement as HTMLElement, 'wizard-skip');

    expect(skipped).toHaveBeenCalled();
  });

  it('disables the passkey choice where the browser has no WebAuthn', () => {
    webauthn.isSupported.mockReturnValue(false);
    const { el } = create();

    expect((el.querySelector('[data-testid="choose-passkey"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('registers a passkey, shows its attachment and goes on to the recovery codes', async () => {
    iam.beginPasskeyRegistration.mockReturnValue(of(envelope({ ceremony_id: 'c1', options: {} })));
    webauthn.create.mockResolvedValue({ id: 'cred', authenticatorAttachment: 'platform' });
    iam.finishPasskeyRegistration.mockReturnValue(of(envelope({ id: 'p1', name: 'MacBook', recovery_codes: ['aaaa-bbbb', 'cccc-dddd'] })));
    const { fixture, component, el } = create();

    component['choose']('passkey');
    component['deviceName'].set('MacBook');
    await component['registerPasskey']();
    fixture.detectChanges();

    expect(iam.finishPasskeyRegistration).toHaveBeenCalledWith('c1', 'MacBook', { id: 'cred', authenticatorAttachment: 'platform' });
    expect(component['attachment']()).toBe('platform');
    expect(el.querySelector('[data-testid="recovery-codes"]')).not.toBeNull();
  });

  it('finishes straight away when the user already had recovery codes', async () => {
    iam.beginPasskeyRegistration.mockReturnValue(of(envelope({ ceremony_id: 'c1', options: {} })));
    webauthn.create.mockResolvedValue({ id: 'cred' });
    iam.finishPasskeyRegistration.mockReturnValue(of(envelope({ id: 'p1', name: 'Key', recovery_codes: null })));
    const { component, completed } = create();

    component['choose']('passkey');
    component['deviceName'].set('Key');
    await component['registerPasskey']();

    expect(store.setTwoFactorSetupRequired).toHaveBeenCalledWith(false);
    expect(completed).toHaveBeenCalled();
  });

  it('explains a cancelled passkey ceremony and stays on the step', async () => {
    iam.beginPasskeyRegistration.mockReturnValue(of(envelope({ ceremony_id: 'c1', options: {} })));
    webauthn.create.mockRejectedValue(new PasskeyUnavailableError('cancelled'));
    const { fixture, component, el } = create();

    component['choose']('passkey');
    component['deviceName'].set('Key');
    await component['registerPasskey']();
    fixture.detectChanges();

    expect(component['step']()).toBe(1);
    expect(el.querySelector('[data-testid="wizard-error"]')).not.toBeNull();
  });

  it('enrols an authenticator app: password, QR code, six-digit code', () => {
    authApi.enableTwoFactor.mockReturnValue(of(envelope({ secret: 'JBSWY3DP', otpauth_uri: 'otpauth://totp/x?secret=JBSWY3DP' })));
    authApi.confirmTwoFactor.mockReturnValue(of(envelope({ recovery_codes: ['aaaa-bbbb'] })));
    const { fixture, component, el } = create();

    component['choose']('totp');
    component['password'].set('correct horse');
    component['startTotp']();
    fixture.detectChanges();

    expect(authApi.enableTwoFactor).toHaveBeenCalledWith({ current_password: 'correct horse' });
    expect(component['password']()).toBe('');
    expect(el.querySelector('[data-testid="wizard-secret"]')?.textContent).toContain('JBSWY3DP');

    component['code'].set('12345');
    expect(component['codeComplete']()).toBe(false);
    component['code'].set('123456');
    expect(component['codeComplete']()).toBe(true);

    component['confirmTotp']();
    expect(authApi.confirmTwoFactor).toHaveBeenCalledWith({ code: '123456' });
    expect(component['step']()).toBe(2);
  });

  it('cannot finish before the recovery codes are acknowledged', () => {
    const { component, completed } = create();
    component['recoveryCodes'].set(['aaaa-bbbb']);
    component['step'].set(2);

    component['finish']();
    expect(completed).not.toHaveBeenCalled();

    component['acknowledged'].set(true);
    component['finish']();
    expect(store.setTwoFactorSetupRequired).toHaveBeenCalledWith(false);
    expect(completed).toHaveBeenCalled();
  });

  it('shows the server reason when the app code is wrong', () => {
    authApi.confirmTwoFactor.mockReturnValue(throwError(() => ({ error: { detail: 'Wrong code' } })));
    const { component } = create();

    component['code'].set('123456');
    component['confirmTotp']();

    expect(component['errorText']()).not.toBeNull();
  });
});
