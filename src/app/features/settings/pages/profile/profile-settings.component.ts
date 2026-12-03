import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { AiOptOutToggleComponent } from '../../../ai-governance/ai-opt-out-toggle.component';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import {
  applyServerErrors,
  AUTH_PROBLEM,
  AuthApiService,
  authProblemOf,
  AuthStore,
  ChangePasswordPayload,
  isValidationError,
} from '@core';
import { IconActionDirective, PageHeaderComponent, TranslatePipe } from '@shared';
import { passwordsMatch } from '../../../auth/password-rules';
import { PasswordStrengthComponent } from '../../../auth/components/password-strength/password-strength.component';


type PasswordField = 'current' | 'password' | 'confirmation';

/**
 * Profile of the signed-in user. For now it holds the password change: with two factors active the server also asks
 * a code, and on success it closes every session, this one included, so the page signs the user out.
 */
@Component({
  selector: 'app-profile-settings',
  styleUrl: './profile-settings.component.scss',
  imports: [
    AiOptOutToggleComponent,
    IconActionDirective,
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    PageHeaderComponent,
    PasswordStrengthComponent,
    TranslatePipe,
  ],
  templateUrl: './profile-settings.component.html',
})
export class ProfileSettingsComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly authApi = inject(AuthApiService);
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);

  protected readonly twoFactorEnabled = signal(false);
  protected readonly useRecoveryCode = signal(false);
  protected readonly useEmailCode = signal(false);
  protected readonly useSmsCode = signal(false);
  protected readonly smsFactorEnabled = signal(false);
  protected readonly isSendingSmsCode = signal(false);
  protected readonly smsCodeSent = signal(false);
  protected readonly emailFactorEnabled = signal(false);
  protected readonly authenticatorEnabled = signal(true);
  protected readonly isSendingEmailCode = signal(false);
  protected readonly emailCodeSent = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly isLocked = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  private readonly visible = signal<Record<PasswordField, boolean>>({
    current: false,
    password: false,
    confirmation: false,
  });

  protected readonly form = this.fb.group(
    {
      current_password: this.fb.control('', [Validators.required, Validators.maxLength(255)]),
      password: this.fb.control('', [Validators.required]),
      password_confirmation: this.fb.control('', [Validators.required]),
      code: this.fb.control(''),
      recovery_code: this.fb.control(''),
      email_code: this.fb.control(''),
      sms_code: this.fb.control(''),
    },
    { validators: passwordsMatch },
  );

  protected readonly password = toSignal(this.form.controls.password.valueChanges, {
    initialValue: '',
  });

  protected readonly userEmail = computed(() => this.authStore.user()?.email ?? null);
  protected readonly tenantId = computed(() => this.authStore.activeTenantId() || null);

  ngOnInit(): void {
    this.authApi.getTwoFactorStatus().subscribe({
      next: (res) => {
        this.twoFactorEnabled.set(res.data?.enabled ?? false);
        this.emailFactorEnabled.set(res.data?.email_enabled ?? false);
        this.smsFactorEnabled.set(res.data?.sms_enabled ?? false);
        this.authenticatorEnabled.set(
          res.data?.totp_enabled ?? !(this.emailFactorEnabled() || this.smsFactorEnabled()),
        );
        // Without an authenticator there is no app code to ask for: the first available code factor is asked.
        if (!this.authenticatorEnabled()) {
          this.useEmailCode.set(this.emailFactorEnabled());
          this.useSmsCode.set(!this.emailFactorEnabled() && this.smsFactorEnabled());
        }
        this.syncSecondFactorValidators();
      },
      // Without the status the form still works: the server asks the code if it is needed.
      error: () => undefined,
    });
  }

  protected isVisible(field: PasswordField): boolean {
    return this.visible()[field];
  }

  protected toggleVisible(field: PasswordField): void {
    this.visible.update((current) => ({ ...current, [field]: !current[field] }));
  }

  protected toggleRecoveryCode(): void {
    this.useRecoveryCode.set(!this.useRecoveryCode());
    this.useEmailCode.set(false);
    this.useSmsCode.set(false);
    this.form.controls.code.reset('');
    this.form.controls.sms_code.reset('');
    this.form.controls.recovery_code.reset('');
    this.form.controls.email_code.reset('');
    this.syncSecondFactorValidators();
  }

  /** Switches between the authenticator code and the code emailed to the user. */
  protected toggleEmailCode(): void {
    this.useEmailCode.set(!this.useEmailCode());
    this.useRecoveryCode.set(false);
    this.useSmsCode.set(false);
    this.form.controls.sms_code.reset('');
    this.form.controls.code.reset('');
    this.form.controls.recovery_code.reset('');
    this.form.controls.email_code.reset('');
    this.syncSecondFactorValidators();
  }

  /** Switches between the authenticator code and the code sent by SMS. */
  protected toggleSmsCode(): void {
    this.useSmsCode.set(!this.useSmsCode());
    this.useEmailCode.set(false);
    this.useRecoveryCode.set(false);
    this.form.controls.code.reset('');
    this.form.controls.recovery_code.reset('');
    this.form.controls.email_code.reset('');
    this.form.controls.sms_code.reset('');
    this.syncSecondFactorValidators();
  }

  /** Sends the SMS code that proves the user for the password change. */
  protected sendSmsCode(): void {
    this.isSendingSmsCode.set(true);
    this.authApi.sendSmsVerificationCode().subscribe({
      next: () => {
        this.isSendingSmsCode.set(false);
        this.smsCodeSent.set(true);
      },
      error: () => this.isSendingSmsCode.set(false),
    });
  }

  /** Emails the code that proves the user for the password change. */
  protected sendEmailCode(): void {
    this.isSendingEmailCode.set(true);
    this.authApi.sendEmailVerificationCode().subscribe({
      next: () => {
        this.isSendingEmailCode.set(false);
        this.emailCodeSent.set(true);
      },
      error: () => this.isSendingEmailCode.set(false),
    });
  }

  protected onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      Object.values(this.form.controls).forEach((control) =>
        control.updateValueAndValidity({ onlySelf: true }),
      );
      // The controls have just dropped the mismatch error, which only the group validator can set.
      this.form.updateValueAndValidity();
      return;
    }

    this.errorMessage.set(null);
    this.isLocked.set(false);
    this.isSubmitting.set(true);
    this.authApi.changePassword(this.payload()).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        // Every session is gone on the server, this one included.
        this.authStore.logout();
        void this.router.navigate(['/password-updated'], { replaceUrl: true });
      },
      error: (err: unknown) => {
        this.isSubmitting.set(false);
        if (isValidationError(err)) {
          this.revealSecondFactorIfAsked(err);
          this.errorMessage.set(applyServerErrors(this.form, err)[0] ?? null);
          return;
        }
        if (
          authProblemOf(err) === AUTH_PROBLEM.PasswordChangeLocked ||
          (err instanceof HttpErrorResponse && err.status === 429)
        ) {
          this.isLocked.set(true);
        }
      },
    });
  }

  private payload(): ChangePasswordPayload {
    const { current_password, password, password_confirmation, code, recovery_code, email_code, sms_code } =
      this.form.getRawValue();
    const payload: ChangePasswordPayload = { current_password, password, password_confirmation };

    if (this.twoFactorEnabled()) {
      if (this.useSmsCode()) {
        payload.sms_code = sms_code.trim();
      } else if (this.useEmailCode()) {
        payload.email_code = email_code.trim();
      } else if (this.useRecoveryCode()) {
        payload.recovery_code = recovery_code.trim();
      } else {
        payload.code = code.trim();
      }
    }
    return payload;
  }

  private syncSecondFactorValidators(): void {
    const { code, recovery_code, email_code, sms_code } = this.form.controls;
    const required = [Validators.required];
    const enabled = this.twoFactorEnabled();
    const emailMode = this.useEmailCode();
    const smsMode = this.useSmsCode();
    code.setValidators(enabled && !emailMode && !smsMode && !this.useRecoveryCode() ? [...required, Validators.maxLength(16)] : []);
    recovery_code.setValidators(enabled && !emailMode && !smsMode && this.useRecoveryCode() ? [...required, Validators.maxLength(32)] : []);
    email_code.setValidators(enabled && emailMode ? [...required, Validators.maxLength(16)] : []);
    code.updateValueAndValidity();
    recovery_code.updateValueAndValidity();
    sms_code.setValidators(enabled && smsMode ? [...required, Validators.maxLength(16)] : []);
    email_code.updateValueAndValidity();
    sms_code.updateValueAndValidity();
  }

  /** The status may be stale: if the server asks a second factor, the field appears. */
  private revealSecondFactorIfAsked(err: unknown): void {
    const errors = (err as HttpErrorResponse).error?.errors ?? {};
    if (!this.twoFactorEnabled() && ('code' in errors || 'recovery_code' in errors || 'email_code' in errors || 'sms_code' in errors)) {
      this.twoFactorEnabled.set(true);
      this.syncSecondFactorValidators();
    }
  }
}
