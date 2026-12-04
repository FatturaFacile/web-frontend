import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzQRCodeComponent } from 'ng-zorro-antd/qr-code';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { SupplierFormErrors } from '../../core/supplier-form-errors';
import { SupplierSessionService } from '../../core/supplier-session.service';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import { isValidLoginCode, SecondFactorMethod } from '../../domain/auth.model';
import { SecurityStore } from '../../state/team-security.stores';

function codeValidator(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value : '';
  return value === '' || isValidLoginCode(value) ? null : { loginCode: true };
}

/**
 * `/supplier-area/security`: the second factor of the signed-in user. Enabling shows the authenticator secret (QR code) or
 * mails a code and asks for the first code; disabling asks for a code too.
 */
@Component({
  selector: 'app-supplier-security-page',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzRadioModule,
    NzQRCodeComponent,
    SupplierTranslatePipe,
  ],
  providers: [SecurityStore],
  template: `
    <h1>{{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.TITLE' | st }}</h1>

    <section class="panel">
      <p data-testid="two-factor-status">
        {{
          (user()?.twoFactorEnabled
            ? 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.ENABLED'
            : 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.DISABLED'
          ) | st
        }}
        @if (user()?.twoFactorEnabled && user()?.twoFactorMethod; as method) {
          ({{ methodKey(method) | st }})
        }
      </p>

      @if (errorMessage(); as message) {
        <nz-alert nzType="error" nzShowIcon role="alert" [nzMessage]="message" />
      }

      @switch (store.step()) {
        @case ('confirm-enable') {
          @if (store.setup(); as setup) {
            @if (setup.method === 'totp') {
              <p>{{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.SCAN' | st }}</p>
              @if (setup.otpauthUri) {
                <nz-qrcode [nzValue]="setup.otpauthUri" [nzSize]="200" />
              }
              @if (setup.secret) {
                <p>
                  {{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.SECRET' | st }}:
                  <code data-testid="two-factor-secret">{{ setup.secret }}</code>
                </p>
              }
            }
          }
          <form [formGroup]="codeForm" (ngSubmit)="confirmEnable()" novalidate>
            <label for="security-code">{{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.ENTER_CODE' | st }}</label>
            <input
              nz-input
              id="security-code"
              inputmode="numeric"
              autocomplete="one-time-code"
              formControlName="code"
            />
            @if (formErrors.of(codeForm.controls.code); as message) {
              <div class="field-error" role="alert">{{ message }}</div>
            }
            <div class="actions">
              <button nz-button nzType="primary" type="submit" [nzLoading]="store.busy()">
                {{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.ENABLE' | st }}
              </button>
              <button nz-button type="button" (click)="cancel()">
                {{ 'SUPPLIER_AREA.COMMON.CLOSE' | st }}
              </button>
            </div>
          </form>
        }
        @case ('confirm-disable') {
          <form [formGroup]="codeForm" (ngSubmit)="confirmDisable()" novalidate>
            <label for="security-code">{{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.ENTER_CODE' | st }}</label>
            <input
              nz-input
              id="security-code"
              inputmode="numeric"
              autocomplete="one-time-code"
              formControlName="code"
            />
            @if (formErrors.of(codeForm.controls.code); as message) {
              <div class="field-error" role="alert">{{ message }}</div>
            }
            <div class="actions">
              <button nz-button nzDanger nzType="primary" type="submit" [nzLoading]="store.busy()">
                {{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.DISABLE' | st }}
              </button>
              <button nz-button type="button" (click)="cancel()">
                {{ 'SUPPLIER_AREA.COMMON.CLOSE' | st }}
              </button>
            </div>
          </form>
        }
        @default {
          @if (user()?.twoFactorEnabled) {
            <button nz-button nzDanger type="button" [nzLoading]="store.busy()" (click)="beginDisable()">
              {{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.DISABLE' | st }}
            </button>
          } @else {
            <fieldset>
              <legend>{{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.METHOD' | st }}</legend>
              <nz-radio-group [ngModel]="method()" (ngModelChange)="method.set($event)" [ngModelOptions]="{ standalone: true }">
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-radio nzValue="totp">
                  {{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.METHOD_TOTP' | st }}
                </label>
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-radio nzValue="email">
                  {{ 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.METHOD_EMAIL' | st }}
                </label>
              </nz-radio-group>
            </fieldset>
            <button nz-button nzType="primary" type="button" [nzLoading]="store.busy()" (click)="begin()">
              {{
                (method() === 'email'
                  ? 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.SEND_CODE'
                  : 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.ENABLE'
                ) | st
              }}
            </button>
          }
        }
      }
    </section>
  `,
  styles: `
    h1 {
      margin-bottom: 16px;
      font-size: 22px;
    }
    .panel {
      padding: 16px;
      background: #fff;
      border-radius: 8px;
      display: grid;
      gap: 12px;
      max-width: 480px;
    }
    form {
      display: grid;
      gap: 8px;
    }
    fieldset {
      border: 0;
      padding: 0;
      margin: 0;
    }
    .actions {
      display: flex;
      gap: 8px;
    }
    .field-error {
      color: #cf1322;
      font-size: 13px;
    }
  `,
})
export class SupplierSecurityPageComponent {
  protected readonly store = inject(SecurityStore);
  protected readonly formErrors = inject(SupplierFormErrors);
  private readonly session = inject(SupplierSessionService);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);

  protected readonly user = this.session.user;
  protected readonly method = signal<SecondFactorMethod>('totp');
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly codeForm = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required, codeValidator] }),
  });

  protected methodKey(method: SecondFactorMethod): string {
    return method === 'email'
      ? 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.METHOD_EMAIL'
      : 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.METHOD_TOTP';
  }

  protected async begin(): Promise<void> {
    this.errorMessage.set(null);
    this.codeForm.reset({ code: '' });
    const outcome = await this.store.begin(this.method());
    if (!outcome.ok) {
      this.errorMessage.set(outcome.message);
    }
  }

  protected async beginDisable(): Promise<void> {
    this.errorMessage.set(null);
    this.codeForm.reset({ code: '' });
    const outcome = await this.store.beginDisable();
    if (!outcome.ok) {
      this.errorMessage.set(outcome.message);
    }
  }

  protected async confirmEnable(): Promise<void> {
    if (!this.validCode()) {
      return;
    }
    const outcome = await this.store.confirmEnable(this.codeForm.getRawValue().code);
    if (outcome.ok) {
      this.codeForm.reset({ code: '' });
      this.message.success(this.translator.t('SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.ENABLED'));
    } else {
      this.errorMessage.set(outcome.message);
    }
  }

  protected async confirmDisable(): Promise<void> {
    if (!this.validCode()) {
      return;
    }
    const outcome = await this.store.confirmDisable(this.codeForm.getRawValue().code);
    if (outcome.ok) {
      this.codeForm.reset({ code: '' });
      this.message.success(this.translator.t('SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.DISABLED'));
    } else {
      this.errorMessage.set(outcome.message);
    }
  }

  protected cancel(): void {
    this.errorMessage.set(null);
    this.codeForm.reset({ code: '' });
    this.store.cancel();
  }

  private validCode(): boolean {
    this.errorMessage.set(null);
    this.codeForm.markAllAsTouched();
    return this.codeForm.valid;
  }
}
