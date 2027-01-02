import { Location } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { I18nService } from '@core/i18n/i18n.service';
import type { SupportedLanguage } from '@core/i18n/i18n.types';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SupplierFormErrors } from '../../core/supplier-form-errors';
import { safeReturnUrl, SUPPLIER_AREA_HOME_PATH } from '../../core/supplier-area.config';
import { SupplierSessionService } from '../../core/supplier-session.service';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import { SupplierAuthRepository } from '../../data-access/repositories/supplier-auth.repository';
import {
  AuthenticatedLogin,
  isMagicLinkToken,
  isValidLoginCode,
  LoginOutcome,
  normalizeLoginCode,
  SecondFactorMethod,
} from '../../domain/auth.model';
import { SupplierLanguageSelectorComponent } from '../../ui/supplier-ui.components';

export type LoginStep = 'verifying' | 'email' | 'code' | 'second-factor';

function loginCodeValidator(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value : '';
  return value === '' || isValidLoginCode(value) ? null : { loginCode: true };
}

/**
 * `/supplier-area/login`: passwordless sign-in of the supplier. The e-mail address asks for a code and a magic link (the
 * answer never tells whether the address is known); the 6-digit code or the link (`?token=`) signs in; an account with a
 * second factor asks for its code before the session starts.
 */
@Component({
  selector: 'app-supplier-login-page',
  imports: [
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzSpinModule,
    SupplierTranslatePipe,
    SupplierLanguageSelectorComponent,
  ],
  template: `
    <div class="login-page">
      <div class="language"><app-supplier-language-selector /></div>
      <section class="login-card" aria-live="polite">
        @switch (step()) {
          @case ('verifying') {
            <div class="center" role="status">
              <nz-spin nzSimple />
              <p>{{ 'SUPPLIER_AREA.LOGIN.VERIFYING' | st }}</p>
            </div>
          }
          @case ('email') {
            <h1>{{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.TITLE' | st }}</h1>
            <p>{{ 'SUPPLIER_AREA.LOGIN.INTRO' | st }}</p>
            @if (session.expired()) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.SESSION_EXPIRED' | st"
              />
            }
            @if (error(); as message) {
              <nz-alert nzType="error" nzShowIcon [nzMessage]="message" role="alert" />
            }
            <form [formGroup]="emailForm" (ngSubmit)="requestCode()" novalidate>
              <label for="supplier-login-email">{{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.EMAIL' | st }}</label>
              <input
                nz-input
                id="supplier-login-email"
                type="email"
                autocomplete="email"
                inputmode="email"
                formControlName="email"
              />
              @if (formErrors.of(emailForm.controls.email); as message) {
                <div class="field-error" role="alert">{{ message }}</div>
              }
              <button nz-button nzType="primary" nzBlock type="submit" [nzLoading]="busy()">
                {{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.SEND_CODE' | st }}
              </button>
            </form>
          }
          @case ('code') {
            <h1>{{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.TITLE' | st }}</h1>
            <nz-alert
              nzType="success"
              nzShowIcon
              [nzMessage]="'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.CODE_SENT' | st"
            />
            @if (error(); as message) {
              <nz-alert nzType="error" nzShowIcon [nzMessage]="message" role="alert" />
            }
            <form [formGroup]="codeForm" (ngSubmit)="verifyCode()" novalidate>
              <label for="supplier-login-code">{{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.CODE' | st }}</label>
              <input
                nz-input
                id="supplier-login-code"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="7"
                formControlName="code"
              />
              @if (formErrors.of(codeForm.controls.code); as message) {
                <div class="field-error" role="alert">{{ message }}</div>
              }
              <button nz-button nzType="primary" nzBlock type="submit" [nzLoading]="busy()">
                {{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.VERIFY' | st }}
              </button>
            </form>
            <button nz-button nzType="link" type="button" (click)="resend()" [disabled]="busy()">
              {{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.RESEND' | st }}
            </button>
          }
          @case ('second-factor') {
            <h1>{{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.SECOND_FACTOR_TITLE' | st }}</h1>
            <p>
              {{
                (method() === 'email'
                  ? 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.SECOND_FACTOR_EMAIL'
                  : 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.SECOND_FACTOR_TOTP'
                ) | st
              }}
            </p>
            @if (error(); as message) {
              <nz-alert nzType="error" nzShowIcon [nzMessage]="message" role="alert" />
            }
            <form [formGroup]="secondFactorForm" (ngSubmit)="verifySecondFactor()" novalidate>
              <label for="supplier-login-second-factor">{{
                'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.CODE' | st
              }}</label>
              <input
                nz-input
                id="supplier-login-second-factor"
                inputmode="numeric"
                autocomplete="one-time-code"
                maxlength="7"
                formControlName="code"
              />
              @if (formErrors.of(secondFactorForm.controls.code); as message) {
                <div class="field-error" role="alert">{{ message }}</div>
              }
              <button nz-button nzType="primary" nzBlock type="submit" [nzLoading]="busy()">
                {{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.VERIFY' | st }}
              </button>
            </form>
          }
        }
        @if (step() === 'code' || step() === 'second-factor') {
          <button nz-button nzType="link" type="button" (click)="backToEmail()">
            {{ 'SUPPLIER_AREA.LOGIN.CHANGE_EMAIL' | st }}
          </button>
        }
      </section>
    </div>
  `,
  styles: `
    .login-page {
      display: grid;
      justify-items: center;
      align-content: center;
      gap: 12px;
      min-height: 100vh;
      padding: 16px;
      background: #f5f6f8;
    }
    .language {
      justify-self: end;
      width: 100%;
      max-width: 420px;
      display: flex;
      justify-content: flex-end;
    }
    .login-card {
      width: 100%;
      max-width: 420px;
      background: #fff;
      padding: 24px;
      border-radius: 8px;
      display: grid;
      gap: 12px;
    }
    .center {
      display: grid;
      place-items: center;
      gap: 8px;
    }
    form {
      display: grid;
      gap: 12px;
    }
    h1 {
      margin: 0;
      font-size: 20px;
    }
    .field-error {
      color: #cf1322;
      font-size: 13px;
    }
  `,
})
export class SupplierLoginPageComponent implements OnInit {
  protected readonly session = inject(SupplierSessionService);
  protected readonly formErrors = inject(SupplierFormErrors);
  private readonly repository = inject(SupplierAuthRepository);
  private readonly errors = inject(SupplierErrorFormatter);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly i18n = inject(I18nService);
  private readonly translator = inject(SupplierTranslator);

  protected readonly step = signal<LoginStep>('email');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly method = signal<SecondFactorMethod>('totp');

  protected readonly emailForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
  });
  protected readonly codeForm = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, loginCodeValidator],
    }),
  });
  protected readonly secondFactorForm = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, loginCodeValidator],
    }),
  });

  private secondFactorToken = '';
  /** Company of the account when the same address works for several (`?tenant=` of the invitation link). */
  private tenantId: string | null = null;

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    this.tenantId = query.get('tenant');
    if (this.resumeSecondFactor()) {
      return;
    }
    const token = query.get('token');
    if (token === null) {
      return;
    }
    if (!isMagicLinkToken(token)) {
      // A malformed link gets the same text as a refused one, without calling the API.
      this.error.set(this.translator.t('SUPPLIER_QUALIFICATION.ERROR.invalid_code'));
      return;
    }
    this.step.set('verifying');
    this.repository.verifyLink(token).subscribe({
      next: (outcome) => this.handle(outcome),
      error: (error: unknown) => {
        this.step.set('email');
        this.fail(error);
      },
    });
  }

  /** Continues a sign-in that a magic link started and that still needs the second factor. */
  private resumeSecondFactor(): boolean {
    const pending = (this.location.getState() as { secondFactor?: { token?: unknown; method?: unknown } } | null)?.secondFactor;
    if (typeof pending?.token !== 'string') {
      return false;
    }
    this.secondFactorToken = pending.token;
    this.method.set(pending.method === 'email' ? 'email' : 'totp');
    this.step.set('second-factor');
    return true;
  }

  protected requestCode(): void {
    this.error.set(null);
    this.emailForm.markAllAsTouched();
    if (this.emailForm.invalid || this.busy()) {
      return;
    }
    this.send(() => this.step.set('code'));
  }

  protected resend(): void {
    this.error.set(null);
    this.send(() => this.codeForm.reset());
  }

  protected verifyCode(): void {
    this.error.set(null);
    this.codeForm.markAllAsTouched();
    if (this.codeForm.invalid || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.repository
      .verifyCode(this.emailForm.controls.email.value, normalizeLoginCode(this.codeForm.controls.code.value))
      .subscribe({
        next: (outcome) => this.handle(outcome),
        error: (error: unknown) => this.fail(error),
      });
  }

  protected verifySecondFactor(): void {
    this.error.set(null);
    this.secondFactorForm.markAllAsTouched();
    if (this.secondFactorForm.invalid || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.repository
      .secondFactor(this.secondFactorToken, normalizeLoginCode(this.secondFactorForm.controls.code.value))
      .subscribe({
        next: (outcome) => this.handle(outcome),
        error: (error: unknown) => this.fail(error),
      });
  }

  protected backToEmail(): void {
    this.error.set(null);
    this.secondFactorToken = '';
    this.codeForm.reset();
    this.secondFactorForm.reset();
    this.step.set('email');
  }

  private send(onSent: () => void): void {
    this.busy.set(true);
    this.repository.requestLogin(this.emailForm.controls.email.value, this.tenantId).subscribe({
      // The same answer for every address: the page never says whether it belongs to a user.
      next: () => {
        this.busy.set(false);
        onSent();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  private handle(outcome: LoginOutcome): void {
    this.busy.set(false);
    if (outcome.status === 'SECOND_FACTOR_REQUIRED') {
      this.secondFactorToken = outcome.secondFactorToken;
      this.method.set(outcome.method);
      this.secondFactorForm.reset();
      this.step.set('second-factor');
      return;
    }
    this.start(outcome);
  }

  private start(login: AuthenticatedLogin): void {
    this.session.start(login.token, login.expiresAt, login.user);
    const preferred = this.i18n.languages.find((language) => language.code === login.user.locale);
    if (preferred) {
      void this.i18n.setLanguage(preferred.code as SupportedLanguage);
    }
    const returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
    void this.router.navigateByUrl(returnUrl ?? SUPPLIER_AREA_HOME_PATH, { replaceUrl: true });
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.error.set(this.errors.message(error));
  }
}
