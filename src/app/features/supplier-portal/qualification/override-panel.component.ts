import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { I18nService } from '@core';
import { OVERRIDE_SCOPES, OverrideScope } from '@domain/supplier-portal/qualification.models';
import { DateFormatPipe, ModalActionsDirective, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { SpTranslatePipe } from '../shared/sp-i18n';
import { overrideScopeKey } from '../shared/sp-labels';
import { QualificationStore } from './qualification.store';

const MIN_REASON_LENGTH = 5;

/** The expiry of an override must lie in the future (the API also caps it at `override_max_days`). */
function futureDateTime(control: AbstractControl<string>): ValidationErrors | null {
  if (!control.value) {
    return null;
  }
  const time = new Date(control.value).getTime();
  return Number.isNaN(time) || time <= Date.now() ? { pastDate: true } : null;
}

function reasonLength(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim().length >= MIN_REASON_LENGTH ? null : { required: true };
}

/** Emergency compliance overrides of a supplier: the list with its use counter, grant (reason and expiry required) and revoke. */
@Component({
  selector: 'app-override-panel',
  imports: [
    DateFormatPipe,
    ModalActionsDirective,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    ProblemAlertComponent,
    ReactiveFormsModule,
    SpTranslatePipe,
    TranslatePipe,
  ],
  template: `
    @if (!grantVisible()) {
      <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_QUALIFICATION.ERROR." />
    }
    <div class="toolbar">
      <button nz-button nzType="primary" type="button" (click)="openGrant()" data-testid="grant-button">
        {{ 'SUPPLIER_QUALIFICATION.OVERRIDE.GRANT' | translate }}
      </button>
    </div>

    <nz-alert nzType="warning" nzShowIcon class="warning" [nzMessage]="'SUPPLIER_QUALIFICATION.OVERRIDE.WARNING' | translate" />

    <nz-table #table nzSize="small" [nzData]="store.overrides()" [nzShowPagination]="false">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.SCOPE_LABEL' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.REASON' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.EXPIRES_AT' | translate }}</th>
          <th>{{ 'COMMON.STATUS' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.USES' | translate }}</th>
          <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
        </tr>
      </thead>
      <tbody>
        @for (override of table.data; track override.id) {
          <tr data-testid="override-row">
            <td>{{ scopeKey(override.scope) | translate }}</td>
            <td>
              {{ override.reason }}
              @if (override.revokeReason) {
                <small class="muted">{{ override.revokeReason }}</small>
              }
            </td>
            <td>{{ override.expiresAt | appDate: 'dateTime' }}</td>
            <td>
              @if (override.isActive) {
                <nz-tag nzColor="gold">{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.ACTIVE' | translate }}</nz-tag>
              } @else {
                <nz-tag>{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.INACTIVE' | translate }}</nz-tag>
              }
            </td>
            <td>{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.USED_TIMES' | spTranslate: { count: override.useCount } }}</td>
            <td>
              @if (override.isActive) {
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'SUPPLIER_QUALIFICATION.OVERRIDE.CONFIRM_REVOKE' | translate"
                  (nzOnConfirm)="revoke(override.id)"
                  data-testid="revoke-button"
                >
                  {{ 'SUPPLIER_QUALIFICATION.OVERRIDE.REVOKE' | translate }}
                </button>
              }
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="6" class="empty">{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.EMPTY' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="grantVisible()"
      [nzTitle]="'SUPPLIER_QUALIFICATION.OVERRIDE.GRANT' | translate"
      [nzOkDisabled]="form.invalid || store.saving()"
      (nzOnCancel)="grantVisible.set(false)"
      (nzOnOk)="grant()"
    >
      <ng-container *nzModalContent>
        <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_QUALIFICATION.ERROR." />
        <form [formGroup]="form" class="form">
          <label for="override-scope">{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.SCOPE_LABEL' | translate }}</label>
          <nz-select nzId="override-scope" formControlName="scope">
            @for (scope of scopes; track scope) {
              <nz-option [nzValue]="scope" [nzLabel]="scopeKey(scope) | translate" />
            }
          </nz-select>

          <label for="override-reason">{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.REASON' | translate }}</label>
          <textarea nz-input id="override-reason" rows="3" maxlength="2000" formControlName="reason" data-testid="override-reason"></textarea>
          @if (form.controls.reason.touched && form.controls.reason.invalid) {
            <small class="error">{{ 'SUPPLIER_QUALIFICATION.ERROR.override_reason_required' | translate }}</small>
          }

          <label for="override-expires">{{ 'SUPPLIER_QUALIFICATION.OVERRIDE.EXPIRES_AT' | translate }}</label>
          <input nz-input id="override-expires" type="datetime-local" formControlName="expiresAt" data-testid="override-expires" />
          @if (form.controls.expiresAt.touched && form.controls.expiresAt.invalid) {
            <small class="error">{{ 'SUPPLIER_QUALIFICATION.ERROR.override_expiry_in_past' | translate }}</small>
          }
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 12px;
    }
    .warning {
      margin-bottom: 12px;
    }
    .form label {
      display: block;
      margin: 12px 0 4px;
      font-weight: 600;
    }
    .error {
      display: block;
      color: var(--ant-color-error, #cf1322);
    }
    .muted {
      display: block;
      color: var(--ant-color-text-secondary, #595959);
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class OverridePanelComponent {
  readonly supplierId = input.required<string>();

  protected readonly store = inject(QualificationStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly scopes = OVERRIDE_SCOPES;
  protected readonly scopeKey = overrideScopeKey;
  readonly grantVisible = signal(false);

  readonly form = this.fb.group({
    scope: this.fb.control<OverrideScope>('BOTH', Validators.required),
    reason: ['', [Validators.required, reasonLength, Validators.maxLength(2000)]],
    expiresAt: ['', [Validators.required, futureDateTime]],
  });

  openGrant(): void {
    this.store.clearError();
    this.form.reset({ scope: 'BOTH', reason: '', expiresAt: '' });
    this.grantVisible.set(true);
  }

  grant(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.store
      .grantOverride({
        supplierId: this.supplierId(),
        scope: value.scope,
        reason: value.reason,
        expiresAt: new Date(value.expiresAt).toISOString(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.grantVisible.set(false);
          this.message.success(this.i18n.translate('SUPPLIER_QUALIFICATION.OVERRIDE.GRANTED_OK'));
        }
      });
  }

  revoke(overrideId: string): void {
    this.store
      .revokeOverride(overrideId, null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.message.success(this.i18n.translate('SUPPLIER_QUALIFICATION.OVERRIDE.REVOKED_OK'));
        }
      });
  }
}
