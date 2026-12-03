import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import {
  applyServerErrors,
  I18nService,
  isValidationError,
  PayrollEmployeeProfilePayload,
  PayrollEmployeeProfileRecord,
  serverErrorMessage,
} from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { SliceError } from './employee-360.store';
import { compactIban, ibanShapeValidator, ibanWarningKey, maskIdentifier, qrIbanShapeValidator } from './employee-360.utils';

/**
 * Identifiers (AVS/AHV number, tax code, IBAN, QR-IBAN) of the payroll profile, masked until the user reveals them, and the
 * form of the bank details. A soft IBAN warning from the server is shown as a warning, never as a rejection.
 */
@Component({
  selector: 'app-employee-bank-details',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    ModalActionsDirective,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    TranslatePipe,
  ],
  template: `
    <div class="flex justify-between items-center mb-2">
      <h4 class="m-0">{{ 'HCM360.IDENTIFIERS_AND_BANK' | translate }}</h4>
      <span>
        @if (profile()) {
          <button nz-button nzSize="small" type="button" data-testid="toggle-reveal" (click)="revealed.set(!revealed())">
            {{ (revealed() ? 'HCM360.HIDE' : 'HCM360.REVEAL') | translate }}
          </button>
          @if (canWrite()) {
            <button nz-button nzSize="small" nzType="primary" type="button" class="ml-2" data-testid="edit-bank" (click)="openForm()">
              {{ 'HCM360.EDIT_BANK' | translate }}
            </button>
          }
        }
      </span>
    </div>
    @if (error(); as reason) {
      <nz-alert nzType="info" nzShowIcon data-testid="payroll-unavailable" [nzMessage]="(reason === 'forbidden' ? 'HCM360.NOT_AVAILABLE' : 'HCM360.PAYROLL_UNAVAILABLE') | translate" />
    } @else if (profile(); as p) {
      @for (code of p.iban_warnings ?? []; track code) {
        <nz-alert nzType="warning" nzShowIcon class="mb-2" data-testid="iban-warning" [nzMessage]="ibanWarningText(code) | translate" />
      }
      <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 2 }">
        <nz-descriptions-item [nzTitle]="'HCM360.SOCIAL_SECURITY_NUMBER' | translate"><span data-testid="ssn">{{ show(p.social_security_number) }}</span></nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM360.TAX_CODE' | translate"><span data-testid="tax-code">{{ show(p.italian_tax_code) }}</span></nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM360.IBAN' | translate"><span data-testid="iban">{{ show(p.iban) }}</span></nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM_MD.QR_IBAN' | translate"><span data-testid="qr-iban">{{ show(p.qr_iban ?? null) }}</span></nz-descriptions-item>
      </nz-descriptions>
    }

    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="formOpen()"
      [nzTitle]="'HCM360.EDIT_BANK' | translate"
      [nzOkLoading]="saving()"
      [nzOkDisabled]="form.invalid"
      (nzOnOk)="submit()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          <nz-form-item>
            <nz-form-label nzFor="bd-iban">{{ 'HCM360.IBAN' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="ibanError()">
              <input nz-input id="bd-iban" maxlength="42" formControlName="iban" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="bd-qr-iban">{{ 'HCM_MD.QR_IBAN' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="qrIbanError()">
              <input nz-input id="bd-qr-iban" maxlength="42" formControlName="qr_iban" />
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class EmployeeBankDetailsComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly profile = input<PayrollEmployeeProfileRecord | null>(null);
  readonly error = input<SliceError | null>(null);
  readonly canWrite = input(false);
  readonly saving = input(false);
  readonly save = output<PayrollEmployeeProfilePayload>();

  protected readonly revealed = signal(false);
  protected readonly formOpen = signal(false);
  private readonly i18n = inject(I18nService);

  protected readonly form = this.fb.group({
    iban: ['', ibanShapeValidator()],
    qr_iban: ['', qrIbanShapeValidator()],
  });

  /** The message of the API (checksum, IID range) wins over the generic shape message. */
  protected ibanError(): string {
    return serverErrorMessage(this.form, 'iban') ?? this.i18n.translate('HCM360.INVALID_IBAN_FORMAT');
  }

  protected qrIbanError(): string {
    return serverErrorMessage(this.form, 'qr_iban') ?? this.i18n.translate('HCM360.INVALID_QR_IBAN_FORMAT');
  }

  protected show(value: string | null): string {
    return this.revealed() ? (value ?? '') : maskIdentifier(value);
  }

  protected ibanWarningText(code: string): string {
    return ibanWarningKey(code);
  }

  protected openForm(): void {
    const profile = this.profile();

    this.form.reset({ iban: profile?.iban ?? '', qr_iban: profile?.qr_iban ?? '' });
    this.formOpen.set(true);
  }

  /** Closes the form; the parent calls it once the save went through. */
  close(): void {
    this.formOpen.set(false);
  }

  /** Puts the field errors of a 422 on the form; returns false when the error is not a validation error. */
  showServerErrors(err: unknown): boolean {
    if (!isValidationError(err)) {
      return false;
    }

    applyServerErrors(this.form, err);

    return true;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();

      return;
    }

    const value = this.form.getRawValue();

    this.save.emit({ iban: value.iban.trim() === '' ? null : compactIban(value.iban), qr_iban: value.qr_iban.trim() === '' ? null : compactIban(value.qr_iban) });
  }
}
