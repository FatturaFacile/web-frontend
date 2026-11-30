import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzQRCodeComponent } from 'ng-zorro-antd/qr-code';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AuthApiService, AuthStore, I18nService, IamApiService, PasskeyUnavailableError, WebAuthnService } from '@core';
import { TranslatePipe } from '@shared';
import { firstValueFrom } from 'rxjs';
import { RecoveryCodesPanelComponent } from '../recovery-codes-panel/recovery-codes-panel.component';

export type EnrollmentMethod = 'passkey' | 'totp';
export type AuthenticatorAttachment = 'platform' | 'cross-platform';

const STEP_METHOD = 0;
const STEP_SETUP = 1;
const STEP_CODES = 2;
const TOTP_CODE_LENGTH = 6;

/** The placeholder dash the API sends when a user has no recovery codes to show. */
function realCodes(codes: readonly string[] | null | undefined): string[] {
  return (codes ?? []).filter((code) => code !== '' && code !== '-');
}

/** First `detail` or `message` of an API problem, or null. */
function problemText(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { detail?: unknown; message?: unknown } | null;
  const text = typeof body?.detail === 'string' ? body.detail : body?.message;
  return typeof text === 'string' && text !== '' ? text : null;
}

/**
 * Guided enrolment of a second factor: choose a passkey (Face ID, Touch ID, Windows Hello, security key) or an
 * authenticator app (QR code), set it up, then save the emergency recovery codes. The codes step cannot be finished
 * before the user acknowledges having saved them. `allowSkip` adds a "later" exit for members still in their grace period.
 */
@Component({
  selector: 'app-mfa-enrollment-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzAlertModule, NzButtonModule, NzIconModule, NzInputModule, NzQRCodeComponent, NzStepsModule, NzTagModule, RecoveryCodesPanelComponent, TranslatePipe],
  template: `
    <nz-steps [nzCurrent]="step()" nzSize="small" class="steps" data-testid="wizard-steps">
      <nz-step [nzTitle]="'security.enroll.step_method' | translate"></nz-step>
      <nz-step [nzTitle]="'security.enroll.step_setup' | translate"></nz-step>
      <nz-step [nzTitle]="'security.enroll.step_codes' | translate"></nz-step>
    </nz-steps>

    @if (errorText(); as text) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="text" class="gap" data-testid="wizard-error"></nz-alert>
    }

    @switch (step()) {
      @case (0) {
        <div class="choices">
          <button nz-button nzType="primary" nzSize="large" nzBlock type="button" data-testid="choose-passkey" [disabled]="!passkeySupported" (click)="choose('passkey')">
            <nz-icon nzType="safety-certificate" /> {{ 'security.enroll.method_passkey' | translate }}
          </button>
          <p class="muted">{{ 'security.enroll.method_passkey_help' | translate }}</p>
          @if (!passkeySupported) {
            <nz-alert nzType="info" nzShowIcon [nzMessage]="'auth.mfa.error.webauthn_unsupported' | translate"></nz-alert>
          }
          <button nz-button nzSize="large" nzBlock type="button" data-testid="choose-totp" (click)="choose('totp')">
            <nz-icon nzType="mobile" /> {{ 'security.enroll.method_totp' | translate }}
          </button>
          <p class="muted">{{ 'security.enroll.method_totp_help' | translate }}</p>
          @if (allowSkip()) {
            <button nz-button nzType="link" nzBlock type="button" data-testid="wizard-skip" (click)="skipped.emit()">{{ 'security.enroll.skip' | translate }}</button>
          }
        </div>
      }
      @case (1) {
        @if (method() === 'passkey') {
          <div class="setup" data-testid="passkey-setup">
            <p>{{ 'security.enroll.passkey_help' | translate }}</p>
            <label for="wizard-device-name">{{ 'security.enroll.device_name' | translate }}</label>
            <input nz-input id="wizard-device-name" maxlength="255" [ngModel]="deviceName()" (ngModelChange)="deviceName.set($event)" data-testid="wizard-device-name" />
            @if (attachment(); as kind) {
              <nz-tag [nzColor]="kind === 'platform' ? 'green' : 'blue'" data-testid="wizard-attachment">
                {{ (kind === 'platform' ? 'security.enroll.attachment_platform' : 'security.enroll.attachment_cross_platform') | translate }}
              </nz-tag>
            }
            @if (busy()) {
              <p class="muted" role="status">{{ 'security.enroll.passkey_waiting' | translate }}</p>
            }
            <button nz-button nzType="primary" type="button" data-testid="wizard-register-passkey" [nzLoading]="busy()" [disabled]="deviceName().trim() === ''" (click)="registerPasskey()">
              {{ 'security.enroll.passkey_register' | translate }}
            </button>
          </div>
        } @else {
          <div class="setup" data-testid="totp-setup">
            @if (otpauthUri() === '') {
              <p>{{ 'security.enroll.totp_password_help' | translate }}</p>
              <input nz-input type="password" autocomplete="current-password" [ngModel]="password()" (ngModelChange)="password.set($event)" data-testid="wizard-password" [placeholder]="'security.enroll.password' | translate" />
              <button nz-button nzType="primary" type="button" data-testid="wizard-start-totp" [nzLoading]="busy()" [disabled]="password() === ''" (click)="startTotp()">
                {{ 'security.enroll.totp_start' | translate }}
              </button>
            } @else {
              <p>{{ 'security.enroll.totp_scan' | translate }}</p>
              <nz-qrcode [nzValue]="otpauthUri()" [nzSize]="180" nzColor="#000000" nzBgColor="#ffffff" data-testid="wizard-qr"></nz-qrcode>
              <p class="muted">{{ 'security.enroll.totp_manual' | translate }}</p>
              <code class="secret" data-testid="wizard-secret">{{ secret() }}</code>
              <button nz-button nzSize="small" type="button" data-testid="wizard-copy-secret" (click)="copySecret()">{{ 'security.enroll.totp_copy_secret' | translate }}</button>
              <label for="wizard-totp-code">{{ 'security.enroll.totp_code' | translate }}</label>
              <input nz-input id="wizard-totp-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" [ngModel]="code()" (ngModelChange)="code.set($event)" data-testid="wizard-code" />
              <button nz-button nzType="primary" type="button" data-testid="wizard-confirm-totp" [nzLoading]="busy()" [disabled]="!codeComplete()" (click)="confirmTotp()">
                {{ 'security.enroll.totp_confirm' | translate }}
              </button>
            }
          </div>
        }
        <button nz-button nzType="link" type="button" data-testid="wizard-back" [disabled]="busy()" (click)="back()">{{ 'security.enroll.back' | translate }}</button>
      }
      @case (2) {
        <app-recovery-codes-panel [codes]="recoveryCodes()" (acknowledgedChange)="acknowledged.set($event)" />
        <button nz-button nzType="primary" type="button" data-testid="wizard-finish" [disabled]="!acknowledged()" (click)="finish()">{{ 'security.enroll.finish' | translate }}</button>
      }
    }
  `,
  styles: `
    .steps { margin-bottom: 24px; }
    .gap { display: block; margin-bottom: 16px; }
    .choices, .setup { display: flex; flex-direction: column; gap: 12px; }
    .muted { color: var(--ff-color-text-secondary); margin: 0; }
    .secret { padding: 8px; border: 1px dashed var(--border-color); word-break: break-all; }
  `,
})
export class MfaEnrollmentWizardComponent {
  private readonly authApi = inject(AuthApiService);
  private readonly iam = inject(IamApiService);
  private readonly webauthn = inject(WebAuthnService);
  private readonly authStore = inject(AuthStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  /** Lets a member in the grace period leave the wizard to finish the setup later. */
  readonly allowSkip = input(false);
  readonly completed = output<void>();
  readonly skipped = output<void>();

  protected readonly passkeySupported = this.webauthn.isSupported();
  protected readonly step = signal(STEP_METHOD);
  protected readonly method = signal<EnrollmentMethod | null>(null);
  protected readonly busy = signal(false);
  protected readonly errorText = signal<string | null>(null);
  protected readonly deviceName = signal('');
  protected readonly attachment = signal<AuthenticatorAttachment | null>(null);
  protected readonly password = signal('');
  protected readonly otpauthUri = signal('');
  protected readonly secret = signal('');
  protected readonly code = signal('');
  protected readonly recoveryCodes = signal<string[]>([]);
  protected readonly acknowledged = signal(false);
  protected readonly codeComplete = computed(() => new RegExp(`^\\d{${TOTP_CODE_LENGTH}}$`).test(this.code().trim()));

  protected choose(method: EnrollmentMethod): void {
    this.method.set(method);
    this.errorText.set(null);
    this.step.set(STEP_SETUP);
  }

  protected back(): void {
    this.errorText.set(null);
    this.otpauthUri.set('');
    this.secret.set('');
    this.code.set('');
    this.step.set(STEP_METHOD);
  }

  protected async registerPasskey(): Promise<void> {
    this.busy.set(true);
    this.errorText.set(null);
    try {
      const begun = await firstValueFrom(this.iam.beginPasskeyRegistration());
      const credential = await this.webauthn.create(begun.data.options as never);
      const kind = (credential as { authenticatorAttachment?: string | null }).authenticatorAttachment;
      this.attachment.set(kind === 'platform' || kind === 'cross-platform' ? kind : null);
      const registered = await firstValueFrom(this.iam.finishPasskeyRegistration(begun.data.ceremony_id, this.deviceName().trim(), credential));
      this.showCodesOrFinish(realCodes(registered.data?.recovery_codes));
    } catch (error) {
      if (error instanceof PasskeyUnavailableError) {
        this.errorText.set(error.reason === 'cancelled' ? this.i18n.translate('security.enroll.passkey_cancelled') : this.i18n.translate('IAM.PASSKEY_UNAVAILABLE'));
      } else {
        this.errorText.set(problemText(error) ?? this.i18n.translate('security.enroll.failed'));
      }
    } finally {
      this.busy.set(false);
    }
  }

  protected startTotp(): void {
    this.busy.set(true);
    this.errorText.set(null);
    this.authApi.enableTwoFactor({ current_password: this.password() }).subscribe({
      next: (response) => {
        this.busy.set(false);
        this.password.set('');
        this.otpauthUri.set(response.data.otpauth_uri);
        this.secret.set(response.data.secret ?? '');
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorText.set(problemText(error) ?? this.i18n.translate('TWO_FACTOR.ENABLE_FAILED'));
      },
    });
  }

  protected confirmTotp(): void {
    this.busy.set(true);
    this.errorText.set(null);
    this.authApi.confirmTwoFactor({ code: this.code().trim() }).subscribe({
      next: (response) => {
        this.busy.set(false);
        this.showCodesOrFinish(realCodes(response.data.recovery_codes));
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorText.set(problemText(error) ?? this.i18n.translate('TWO_FACTOR.CONFIRM_FAILED'));
      },
    });
  }

  protected copySecret(): void {
    if (navigator?.clipboard) {
      void navigator.clipboard.writeText(this.secret()).then(() => this.message.success(this.i18n.translate('security.enroll.totp_secret_copied')));
    }
  }

  protected finish(): void {
    if (this.recoveryCodes().length > 0 && !this.acknowledged()) {
      return;
    }
    this.authStore.setTwoFactorSetupRequired(false);
    this.completed.emit();
  }

  /** The recovery codes come once, with the first factor of the user; a user who had one already goes straight on. */
  private showCodesOrFinish(codes: string[]): void {
    if (codes.length === 0) {
      this.finish();
      return;
    }
    this.recoveryCodes.set(codes);
    this.step.set(STEP_CODES);
  }
}
