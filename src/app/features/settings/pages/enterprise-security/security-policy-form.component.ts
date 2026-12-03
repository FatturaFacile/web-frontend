import { Component, effect, ElementRef, inject, input, OnInit, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { AllowedMfaMethod, EnterpriseAuthApiService, I18nService, PostureSetting, SecurityPolicy, TranslateService, TwoFactorRequirement, UpdateSecurityPolicyPayload } from '@core';
import { TranslatePipe } from '@shared';
import { invalidCidrs } from './cidr.util';
import { countryOptions, CountryOption } from './countries.util';
import { enterpriseErrorText } from './enterprise-security.util';

/** Roles of the "administrators and finance" preset of the second factor requirement. */
export const ADMIN_FINANCE_ROLES: readonly string[] = ['owner', 'admin', 'accountant'];

/** Milliseconds a jumped-to setting stays highlighted. */
const HIGHLIGHT_MS = 2500;

/** Client side twin of the server rule: every address or network of the list must be valid. */
export function cidrListValidator(control: AbstractControl): ValidationErrors | null {
  const bad = invalidCidrs((control.value ?? []) as string[]);
  return bad.length > 0 ? { cidr: bad } : null;
}

/** Mirrors the API rule `max_minutes >= minutes`: the progressive lock never ends before the base lock. */
export function maxNotBelowBase(group: AbstractControl): ValidationErrors | null {
  const backoff = group.get('backoff')?.value === true;
  const minutes = Number(group.get('minutes')?.value ?? 0);
  const max = Number(group.get('max_minutes')?.value ?? 0);
  return backoff && max < minutes ? { maxBelowBase: true } : null;
}

/** The per-tenant security policy: password rules, lockout, sessions, second factor requirement and SSO-only mode. */
@Component({
  selector: 'app-security-policy-form',
  imports: [ReactiveFormsModule, NzAlertModule, NzButtonModule, NzCardModule, NzCheckboxModule, NzFormModule, NzInputNumberModule, NzSelectModule, NzSwitchModule, TranslatePipe],
  template: `
    <form [formGroup]="form" nz-form nzLayout="vertical" (ngSubmit)="save()">
      @if (errorText(); as text) {
        <nz-alert nzType="error" [nzMessage]="text" nzShowIcon class="block"></nz-alert>
      }

      <nz-card [nzTitle]="'ENT_AUTH.POLICY_PASSWORD' | translate" [nzLoading]="loading()" class="block" data-setting="password">
        <div formGroupName="password">
          <nz-form-item>
            <nz-form-label nzFor="pw-min-length">{{ 'ENT_AUTH.POLICY_MIN_LENGTH' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-input-number id="pw-min-length" formControlName="min_length" [nzMin]="8" [nzMax]="128"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-control>
              <label for="security-policy-form-require-mixed-case" class="switch-row"><nz-switch nzId="security-policy-form-require-mixed-case" formControlName="require_mixed_case"></nz-switch> {{ 'ENT_AUTH.POLICY_MIXED_CASE' | translate }}</label>
              <label for="security-policy-form-require-numbers" class="switch-row"><nz-switch nzId="security-policy-form-require-numbers" formControlName="require_numbers"></nz-switch> {{ 'ENT_AUTH.POLICY_NUMBERS' | translate }}</label>
              <label for="security-policy-form-require-symbols" class="switch-row"><nz-switch nzId="security-policy-form-require-symbols" formControlName="require_symbols"></nz-switch> {{ 'ENT_AUTH.POLICY_SYMBOLS' | translate }}</label>
              <label for="security-policy-form-check-breached" class="switch-row" data-setting="password.check_breached"><nz-switch nzId="security-policy-form-check-breached" formControlName="check_breached"></nz-switch> {{ 'security.password.breached.enabled' | translate }}</label>
              <p class="muted" data-testid="breached-help">{{ 'security.password.breached.help' | translate }}</p>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="pw-history">{{ 'ENT_AUTH.POLICY_HISTORY' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'ENT_AUTH.POLICY_HISTORY_HINT' | translate">
              <nz-input-number id="pw-history" formControlName="history_count" [nzMin]="0" [nzMax]="24"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="pw-max-age">{{ 'ENT_AUTH.POLICY_MAX_AGE' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'ENT_AUTH.POLICY_MAX_AGE_HINT' | translate">
              <nz-input-number id="pw-max-age" formControlName="max_age_days" [nzMin]="1" [nzMax]="730"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
        </div>
      </nz-card>

      <nz-card [nzTitle]="'ENT_AUTH.POLICY_LOCKOUT' | translate" [nzLoading]="loading()" class="block">
        <div formGroupName="lockout">
          <nz-form-item>
            <nz-form-label nzFor="lockout-attempts">{{ 'ENT_AUTH.POLICY_LOCKOUT_ATTEMPTS' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'ENT_AUTH.POLICY_LOCKOUT_ATTEMPTS_HINT' | translate">
              <nz-input-number id="lockout-attempts" formControlName="max_attempts" [nzMin]="0" [nzMax]="20"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="lockout-minutes">{{ 'ENT_AUTH.POLICY_LOCKOUT_MINUTES' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-input-number id="lockout-minutes" formControlName="minutes" [nzMin]="1" [nzMax]="1440"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-control [nzExtra]="'security.lockout.backoff.help' | translate">
              <label for="security-policy-form-lockout-backoff" class="switch-row"><nz-switch nzId="security-policy-form-lockout-backoff" formControlName="backoff"></nz-switch> {{ 'security.lockout.backoff.enabled' | translate }}</label>
            </nz-form-control>
          </nz-form-item>
          @if (form.controls.lockout.controls.backoff.value) {
            <nz-form-item>
              <nz-form-label nzFor="lockout-max-minutes">{{ 'security.lockout.backoff.max_minutes' | translate }}</nz-form-label>
              <nz-form-control
                [nzValidateStatus]="form.controls.lockout.hasError('maxBelowBase') ? 'error' : ''"
                [nzErrorTip]="'security.lockout.backoff.max_minutes_help' | translate"
                [nzExtra]="'security.lockout.backoff.max_minutes_help' | translate"
              >
                <nz-input-number id="lockout-max-minutes" formControlName="max_minutes" [nzMin]="1" [nzMax]="10080"></nz-input-number>
              </nz-form-control>
            </nz-form-item>
          }
        </div>
      </nz-card>

      <nz-card [nzTitle]="'ENT_AUTH.POLICY_SESSION' | translate" [nzLoading]="loading()" class="block" data-setting="session">
        <div formGroupName="session">
          <nz-form-item>
            <nz-form-label nzFor="session-idle">{{ 'ENT_AUTH.POLICY_IDLE_TIMEOUT' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'ENT_AUTH.POLICY_IDLE_TIMEOUT_HINT' | translate">
              <nz-input-number id="session-idle" formControlName="idle_timeout_minutes" [nzMin]="5" [nzMax]="1440"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="session-max">{{ 'ENT_AUTH.POLICY_MAX_SESSIONS' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'ENT_AUTH.POLICY_MAX_SESSIONS_HINT' | translate">
              <nz-input-number id="session-max" formControlName="max_concurrent_sessions" [nzMin]="1" [nzMax]="50"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="session-absolute">{{ 'security.configurator.absolute_timeout' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'security.configurator.absolute_timeout_hint' | translate">
              <nz-input-number id="session-absolute" formControlName="absolute_timeout_hours" [nzMin]="1" [nzMax]="720"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
        </div>
      </nz-card>

      <nz-card [nzTitle]="'ENT_AUTH.POLICY_TWO_FACTOR' | translate" [nzLoading]="loading()" class="block" data-setting="two_factor.require_for">
        <div formGroupName="two_factor">
          <nz-form-item>
            <nz-form-label nzFor="tf-require">{{ 'ENT_AUTH.POLICY_TWO_FACTOR_REQUIRE' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select id="tf-require" formControlName="require_for" style="width: 280px">
                @for (mode of twoFactorModes; track mode) {
                  <nz-option [nzValue]="mode" [nzLabel]="'security.configurator.mode.' + mode | translate"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          @if (form.controls.two_factor.controls.require_for.value === 'roles') {
            <nz-form-item>
              <nz-form-label nzFor="tf-roles">{{ 'ENT_AUTH.POLICY_TWO_FACTOR_ROLE_LIST' | translate }}</nz-form-label>
              <nz-form-control [nzExtra]="'ENT_AUTH.POLICY_TWO_FACTOR_ROLE_LIST_HINT' | translate">
                <nz-select id="tf-roles" formControlName="roles" nzMode="tags" [nzTokenSeparators]="[',']" style="width: 100%"></nz-select>
              </nz-form-control>
              <button nz-button nzSize="small" type="button" data-testid="apply-admin-finance-preset" (click)="applyAdminFinancePreset()">
                {{ 'security.configurator.preset_admin_finance' | translate }}
              </button>
            </nz-form-item>
          }
          <nz-form-item data-setting="two_factor.allowed_methods">
            <nz-form-label>{{ 'security.configurator.allowed_methods' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'security.configurator.allowed_methods_hint' | translate">
              @for (method of mfaMethods; track method) {
                <label [attr.for]="'allowed-method-' + method" [nzId]="'allowed-method-' + method" nz-checkbox class="switch-row" [attr.data-testid]="'allowed-method-' + method" [nzChecked]="methodAllowed(method)" (nzCheckedChange)="toggleMethod(method, $event)">
                  {{ 'security.configurator.method.' + method | translate }}
                </label>
              }
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="tf-grace">{{ 'security.configurator.grace_hours' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'security.configurator.grace_hours_hint' | translate">
              <nz-input-number id="tf-grace" formControlName="grace_period_hours" [nzMin]="0" [nzMax]="720"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
        </div>
      </nz-card>

      <nz-card [nzTitle]="'security.configurator.conditional_access' | translate" [nzLoading]="loading()" class="block" data-setting="conditional_access">
        <p class="muted">{{ 'security.configurator.conditional_access_help' | translate }}</p>
        <div formGroupName="conditional_access">
          <nz-form-item>
            <nz-form-label nzFor="ca-countries">{{ 'security.configurator.countries' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'security.configurator.countries_hint' | translate">
              <nz-select id="ca-countries" formControlName="allowed_countries" nzMode="multiple" nzShowSearch nzAllowClear style="width: 100%" data-testid="allowed-countries">
                @for (country of countries(); track country.code) {
                  <nz-option [nzValue]="country.code" [nzLabel]="country.label"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="ca-ips">{{ 'security.configurator.ips' | translate }}</nz-form-label>
            <nz-form-control
              [nzValidateStatus]="form.controls.conditional_access.controls.allowed_ips.invalid ? 'error' : ''"
              [nzErrorTip]="cidrErrorText()"
              [nzExtra]="'security.configurator.ips_hint' | translate"
            >
              <nz-select id="ca-ips" formControlName="allowed_ips" nzMode="tags" [nzTokenSeparators]="[',', ' ']" style="width: 100%" data-testid="allowed-ips"></nz-select>
            </nz-form-control>
          </nz-form-item>
        </div>
      </nz-card>

      <nz-card [nzTitle]="'ENT_AUTH.POLICY_SSO_ONLY' | translate" [nzLoading]="loading()" class="block">
        <label for="security-policy-form-sso-only" class="switch-row"><nz-switch nzId="security-policy-form-sso-only" formControlName="sso_only"></nz-switch> {{ 'ENT_AUTH.POLICY_SSO_ONLY_LABEL' | translate }}</label>
        <p class="muted">{{ 'ENT_AUTH.POLICY_SSO_ONLY_HINT' | translate }}</p>
        @if (!ssoReady()) {
          <nz-alert nzType="info" [nzMessage]="'ENT_AUTH.POLICY_SSO_NOT_READY' | translate" nzShowIcon></nz-alert>
        }
      </nz-card>

      <button nz-button nzType="primary" type="submit" [nzLoading]="saving()">{{ 'COMMON.SAVE' | translate }}</button>
    </form>
  `,
  styles: `
    .block { margin-bottom: 16px; display: block; }
    .highlighted { outline: 2px solid var(--primary-color, #1677ff); outline-offset: 4px; border-radius: 6px; transition: outline-color 0.3s; }
    .switch-row { display: flex; gap: 8px; align-items: center; margin-bottom: 8px; }
    .muted { color: var(--ff-color-text-secondary); }
  `,
})
export class SecurityPolicyFormComponent implements OnInit {
  private readonly api = inject(EnterpriseAuthApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(FormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly i18n = inject(I18nService);

  /** A policy setting to scroll to and highlight (chosen from a posture recommendation). */
  readonly highlight = input<PostureSetting | null>(null);

  readonly twoFactorModes: TwoFactorRequirement[] = ['none', 'roles', 'all'];
  readonly mfaMethods: AllowedMfaMethod[] = ['totp', 'webauthn', 'email', 'sms', 'push'];
  readonly countries = signal<CountryOption[]>(countryOptions('en'));
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly ssoReady = signal(false);
  readonly errorText = signal<string | null>(null);

  readonly form = this.fb.group({
    password: this.fb.group({
      min_length: this.fb.control<number | null>(12),
      require_mixed_case: this.fb.nonNullable.control(false),
      require_numbers: this.fb.nonNullable.control(false),
      require_symbols: this.fb.nonNullable.control(false),
      check_breached: this.fb.nonNullable.control(false),
      history_count: this.fb.control<number | null>(0),
      max_age_days: this.fb.control<number | null>(null),
    }),
    lockout: this.fb.group(
      {
        max_attempts: this.fb.control<number | null>(0),
        minutes: this.fb.control<number | null>(15),
        backoff: this.fb.nonNullable.control(false),
        max_minutes: this.fb.control<number | null>(1440),
      },
      { validators: maxNotBelowBase },
    ),
    session: this.fb.group({
      idle_timeout_minutes: this.fb.control<number | null>(null),
      max_concurrent_sessions: this.fb.control<number | null>(null),
      absolute_timeout_hours: this.fb.control<number | null>(null),
    }),
    two_factor: this.fb.group({
      require_for: this.fb.nonNullable.control<TwoFactorRequirement>('none'),
      roles: this.fb.nonNullable.control<string[]>([]),
      allowed_methods: this.fb.nonNullable.control<AllowedMfaMethod[]>([]),
      grace_period_hours: this.fb.control<number | null>(0),
    }),
    conditional_access: this.fb.group({
      allowed_countries: this.fb.nonNullable.control<string[]>([]),
      allowed_ips: this.fb.nonNullable.control<string[]>([], { validators: cidrListValidator }),
    }),
    sso_only: this.fb.nonNullable.control(false),
  });

  constructor() {
    effect(() => {
      const setting = this.highlight();
      if (setting !== null) {
        this.jumpTo(setting);
      }
    });
  }

  ngOnInit(): void {
    this.countries.set(countryOptions(this.i18n.currentLanguage()));
    this.load();
  }

  protected methodAllowed(method: AllowedMfaMethod): boolean {
    const allowed = this.form.controls.two_factor.controls.allowed_methods.value;
    return allowed.length === 0 || allowed.includes(method);
  }

  /** An empty list means "every method": unticking one starts from the full list, ticking all again empties it. */
  protected toggleMethod(method: AllowedMfaMethod, checked: boolean): void {
    const control = this.form.controls.two_factor.controls.allowed_methods;
    const current = control.value.length === 0 ? [...this.mfaMethods] : [...control.value];
    const next = checked ? [...new Set([...current, method])] : current.filter((item) => item !== method);
    control.setValue(next.length === this.mfaMethods.length ? [] : next);
    control.markAsDirty();
  }

  protected applyAdminFinancePreset(): void {
    this.form.controls.two_factor.controls.roles.setValue([...ADMIN_FINANCE_ROLES]);
  }

  protected cidrErrorText(): string {
    const bad = (this.form.controls.conditional_access.controls.allowed_ips.errors?.['cidr'] ?? []) as string[];
    return this.i18n.translate('security.configurator.ips_invalid', { values: bad.join(', ') });
  }

  /** Scrolls to the setting and outlines it for a moment. */
  private jumpTo(setting: PostureSetting): void {
    const target = this.host.nativeElement.querySelector<HTMLElement>(`[data-setting="${setting}"]`);
    if (target === null) {
      return;
    }
    target.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    target.classList.add('highlighted');
    setTimeout(() => target.classList.remove('highlighted'), HIGHLIGHT_MS);
  }
  load(): void {
    this.loading.set(true);
    this.api.getPolicy().subscribe({
      next: (response) => {
        this.apply(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorText.set(enterpriseErrorText(error) ?? this.translate.instant('ENT_AUTH.ACTION_ERROR'));
      },
    });
  }

  save(): void {
    if (this.form.controls.lockout.hasError('maxBelowBase') || this.form.controls.conditional_access.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.errorText.set(null);
    this.api.updatePolicy(this.payload()).subscribe({
      next: (response) => {
        this.apply(response.data);
        this.saving.set(false);
        this.message.success(this.translate.instant('ENT_AUTH.SAVED'));
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.errorText.set(enterpriseErrorText(error) ?? this.translate.instant('ENT_AUTH.ACTION_ERROR'));
      },
    });
  }

  payload(): UpdateSecurityPolicyPayload {
    const value = this.form.getRawValue();
    const twoFactor = value.two_factor;

    return {
      password: {
        min_length: value.password.min_length ?? undefined,
        require_mixed_case: value.password.require_mixed_case,
        require_numbers: value.password.require_numbers,
        require_symbols: value.password.require_symbols,
        check_breached: value.password.check_breached,
        history_count: value.password.history_count ?? undefined,
        max_age_days: value.password.max_age_days,
      },
      lockout: {
        max_attempts: value.lockout.max_attempts ?? undefined,
        minutes: value.lockout.minutes ?? undefined,
        backoff: value.lockout.backoff,
        max_minutes: value.lockout.max_minutes ?? undefined,
      },
      session: value.session,
      two_factor: {
        require_for: twoFactor.require_for,
        roles: twoFactor.require_for === 'roles' ? twoFactor.roles : [],
        allowed_methods: twoFactor.allowed_methods,
        grace_period_hours: twoFactor.grace_period_hours ?? 0,
      },
      conditional_access: value.conditional_access,
      sso_only: value.sso_only,
    };
  }

  private apply(policy: SecurityPolicy): void {
    this.form.patchValue(policy);
    this.ssoReady.set(policy.sso_ready);
  }
}
