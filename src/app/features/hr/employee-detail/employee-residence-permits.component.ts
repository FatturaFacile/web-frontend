import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EmployeeResidencePermit, EmployeeSwissPermit, ResidencePermitType } from '@core';
import { IconActionDirective, ModalActionsDirective, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { RESIDENCE_PERMIT_TYPES, ResidencePermitPayload } from './employee-360.models';
import { permitGroupValidator, permitTypeKey } from './employee-360.utils';
import { ExpiryTagComponent } from './expiry-tag.component';

export interface PermitSave {
  payload: ResidencePermitPayload;
  id: string | null;
}

/** Residence permits (non-EU employees) with expiry tags, and the Swiss permit read through from the payroll profile. */
@Component({
  selector: 'app-employee-residence-permits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ExpiryTagComponent,
    IconActionDirective,
    ModalActionsDirective,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDescriptionsModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    @if (swissPermit(); as swiss) {
      <h4 class="mb-2">{{ 'HCM360.SWISS_PERMIT' | translate }}</h4>
      <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 3 }" class="mb-3" data-testid="swiss-permit">
        <nz-descriptions-item [nzTitle]="'HCM360.PERMIT_TYPE' | translate">{{ swiss.type }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM360.PERMIT_NUMBER' | translate">{{ swiss.number }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM360.VALID_UNTIL' | translate">
          {{ swiss.valid_until | date: 'mediumDate' }}
          <app-expiry-tag [date]="swiss.valid_until" />
        </nz-descriptions-item>
      </nz-descriptions>
    }

    <div class="flex justify-between items-center mb-2">
      <h4 class="m-0">{{ 'HCM_MD.RESIDENCE_PERMITS' | translate }}</h4>
      @if (canWrite() && !isEuCitizen()) {
        <button nz-button nzType="primary" nzSize="small" type="button" data-testid="add-permit" (click)="openForm(null)">
          {{ 'HCM360.ADD_PERMIT' | translate }}
        </button>
      }
    </div>
    @if (isEuCitizen()) {
      <nz-alert nzType="info" nzShowIcon class="mb-2" data-testid="eu-no-permit" [nzMessage]="'HCM360.PERMIT_NOT_REQUIRED' | translate" />
    }
    <nz-table #table [nzData]="permits()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
      <thead>
        <tr>
          <th>{{ 'HCM360.PERMIT_TYPE' | translate }}</th>
          <th>{{ 'HCM360.PERMIT_NUMBER' | translate }}</th>
          <th>{{ 'hrmEmp.issueDate' | translate }}</th>
          <th>{{ 'hrmEmp.expiryDate' | translate }}</th>
          @if (canWrite()) {
            <th>{{ 'hrmCommon.actions' | translate }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (permit of table.data; track permit.id) {
          <tr data-testid="permit-row">
            <td>{{ typeKey(permit.permit_type) | translate }}</td>
            <td>{{ permit.permit_number }}</td>
            <td>{{ permit.issued_on | date: 'mediumDate' }}</td>
            <td>
              {{ permit.expires_on | date: 'mediumDate' }}
              <app-expiry-tag [date]="permit.expires_on" />
              @if (permit.renewal_requested) {
                <nz-tag nzColor="blue" data-testid="renewal-tag">{{ 'HCM_MD.PERMIT_RENEWAL_REQUESTED' | translate }}</nz-tag>
              }
            </td>
            @if (canWrite()) {
              <td>
                <button nz-button nzSize="small" type="button" appIconAction="edit" data-testid="edit-permit" (click)="openForm(permit)"></button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  appIconAction="delete"
                  data-testid="delete-permit"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'hrmShared.confirmDelete' | translate"
                  (nzOnConfirm)="remove.emit(permit.id)"
                ></button>
              </td>
            }
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="formOpen()"
      [nzTitle]="(editing() ? 'HCM360.EDIT_PERMIT' : 'HCM360.ADD_PERMIT') | translate"
      [nzOkLoading]="saving()"
      [nzOkDisabled]="form.invalid"
      (nzOnOk)="submit()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="rp-type">{{ 'HCM360.PERMIT_TYPE' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select nzId="rp-type" formControlName="permit_type">
                @for (type of types; track type) {
                  <nz-option [nzValue]="type" [nzLabel]="typeKey(type) | translate" />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="rp-number">{{ 'HCM360.PERMIT_NUMBER' | translate }}</nz-form-label>
            <nz-form-control>
              <input nz-input id="rp-number" maxlength="60" formControlName="permit_number" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label [nzRequired]="datesRequired()" nzFor="rp-issued">{{ 'hrmEmp.issueDate' | translate }}</nz-form-label>
            <nz-form-control [nzValidateStatus]="form.hasError('issuedRequired') && touched() ? 'error' : ''" [nzErrorTip]="'hrmCommon.required' | translate">
              <input nz-input id="rp-issued" type="date" formControlName="issued_on" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label [nzRequired]="datesRequired()" nzFor="rp-expires">{{ 'hrmEmp.expiryDate' | translate }}</nz-form-label>
            <nz-form-control
              [nzValidateStatus]="(form.hasError('expiresRequired') || form.hasError('datesInverted')) && touched() ? 'error' : ''"
              [nzErrorTip]="(form.hasError('datesInverted') ? 'HCM360.DATES_INVERTED' : 'hrmCommon.required') | translate"
            >
              <input nz-input id="rp-expires" type="date" formControlName="expires_on" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-control>
              <label nz-checkbox formControlName="renewal_requested" nzId="rp-renewal">{{ 'HCM_MD.PERMIT_RENEWAL_REQUESTED' | translate }}</label>
            </nz-form-control>
          </nz-form-item>
          @if (form.controls.renewal_requested.value) {
            <nz-form-item>
              <nz-form-label nzRequired nzFor="rp-renewal-on">{{ 'HCM360.RENEWAL_REQUESTED_ON' | translate }}</nz-form-label>
              <nz-form-control
                [nzValidateStatus]="form.hasError('renewalDateRequired') && touched() ? 'error' : ''"
                [nzErrorTip]="'hrmCommon.required' | translate"
              >
                <input nz-input id="rp-renewal-on" type="date" formControlName="renewal_requested_on" />
              </nz-form-control>
            </nz-form-item>
          }
          <nz-form-item>
            <nz-form-label nzFor="rp-notes">{{ 'hrmCommon.notes' | translate }}</nz-form-label>
            <nz-form-control>
              <textarea nz-input id="rp-notes" rows="2" maxlength="500" formControlName="notes"></textarea>
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class EmployeeResidencePermitsComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly permits = input<EmployeeResidencePermit[]>([]);
  readonly swissPermit = input<EmployeeSwissPermit | null>(null);
  /** EU/EEA/Swiss citizens need no residence permit (the API refuses one). */
  readonly isEuCitizen = input<boolean | null>(null);
  readonly canWrite = input(false);
  readonly saving = input(false);
  readonly save = output<PermitSave>();
  readonly remove = output<string>();

  protected readonly types = RESIDENCE_PERMIT_TYPES;
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<EmployeeResidencePermit | null>(null);
  /** Errors show only after the user tried to save. */
  protected readonly touched = signal(false);

  protected readonly form = this.fb.group(
    {
      permit_type: ['employment' as ResidencePermitType, Validators.required],
      permit_number: ['', Validators.maxLength(60)],
      issued_on: [''],
      expires_on: [''],
      renewal_requested: [false],
      renewal_requested_on: [''],
      notes: ['', Validators.maxLength(500)],
    },
    { validators: [permitGroupValidator] },
  );

  private readonly typeValue = toSignal(this.form.controls.permit_type.valueChanges, {
    initialValue: this.form.controls.permit_type.value,
  });
  protected readonly datesRequired = computed(() => this.typeValue() !== 'eu_long_term');

  protected typeKey(type: string): string {
    return permitTypeKey(type);
  }

  protected openForm(permit: EmployeeResidencePermit | null): void {
    this.editing.set(permit);
    this.touched.set(false);
    this.form.reset({
      permit_type: permit?.permit_type ?? 'employment',
      permit_number: permit?.permit_number ?? '',
      issued_on: permit?.issued_on ?? '',
      expires_on: permit?.expires_on ?? '',
      renewal_requested: permit?.renewal_requested ?? false,
      renewal_requested_on: permit?.renewal_requested_on ?? '',
      notes: permit?.notes ?? '',
    });
    this.formOpen.set(true);
  }

  /** Closes the form; the parent calls it once the save went through. */
  close(): void {
    this.formOpen.set(false);
  }

  protected submit(): void {
    this.touched.set(true);

    if (this.form.invalid) {
      this.form.markAllAsTouched();

      return;
    }

    const value = this.form.getRawValue();

    this.save.emit({
      id: this.editing()?.id ?? null,
      payload: {
        permit_type: value.permit_type,
        permit_number: value.permit_number.trim() || null,
        issued_on: value.issued_on || null,
        expires_on: value.expires_on || null,
        renewal_requested: value.renewal_requested,
        renewal_requested_on: value.renewal_requested ? value.renewal_requested_on || null : null,
        notes: value.notes.trim() || null,
      },
    });
  }
}
