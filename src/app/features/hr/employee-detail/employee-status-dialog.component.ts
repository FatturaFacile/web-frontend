import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { StatusAction, StatusPeriodPayload } from './employee-360.models';

const TITLE_KEYS: Readonly<Record<StatusAction, string>> = {
  suspend: 'HCM_MD.SUSPEND',
  reinstate: 'HCM_MD.REINSTATE',
  parental_start: 'HCM_MD.START_PARENTAL_LEAVE',
  parental_end: 'HCM_MD.END_PARENTAL_LEAVE',
};

export function todayIso(): string {
  const now = new Date();

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Modal of the lifecycle actions (suspend, reinstate, start and end parental leave): effective date, expected end date for
 * the actions that open a period, and a reason (mandatory for a suspension). Presentation only: it emits the payload.
 */
@Component({
  selector: 'app-employee-status-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ModalActionsDirective, NzFormModule, NzInputModule, NzModalModule, TranslatePipe],
  template: `
    <nz-modal
      appModalActions
      okAction="confirm"
      [nzVisible]="action() !== null"
      [nzTitle]="title() | translate"
      [nzOkLoading]="saving()"
      [nzOkDisabled]="form.invalid"
      (nzOnOk)="submit()"
      (nzOnCancel)="cancelled.emit()"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          <nz-form-item>
            <nz-form-label nzFor="sd-effective">{{ 'hrmEmp.effectiveDate' | translate }}</nz-form-label>
            <nz-form-control>
              <input nz-input id="sd-effective" type="date" formControlName="effective_date" />
            </nz-form-control>
          </nz-form-item>
          @if (opensPeriod()) {
            <nz-form-item>
              <nz-form-label nzFor="sd-ends">{{ 'HCM360.ENDS_ON' | translate }}</nz-form-label>
              <nz-form-control [nzValidateStatus]="form.hasError('datesInverted') ? 'error' : ''" [nzErrorTip]="'HCM360.DATES_INVERTED' | translate">
                <input nz-input id="sd-ends" type="date" formControlName="ends_on" />
              </nz-form-control>
            </nz-form-item>
          }
          <nz-form-item>
            <nz-form-label [nzRequired]="reasonRequired()" nzFor="sd-reason">{{ 'hrmCommon.reason' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'hrmCommon.required' | translate">
              <textarea nz-input id="sd-reason" rows="3" maxlength="500" formControlName="reason"></textarea>
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class EmployeeStatusDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  /** The action to confirm; `null` keeps the modal closed. */
  readonly action = input<StatusAction | null>(null);
  readonly saving = input(false);
  readonly confirmed = output<{ action: StatusAction; payload: StatusPeriodPayload }>();
  readonly cancelled = output<void>();

  protected readonly title = computed(() => TITLE_KEYS[this.action() ?? 'suspend']);
  protected readonly opensPeriod = computed(() => this.action() === 'suspend' || this.action() === 'parental_start');
  protected readonly reasonRequired = computed(() => this.action() === 'suspend');

  protected readonly form = this.fb.group(
    {
      effective_date: [todayIso()],
      ends_on: [''],
      reason: [''],
    },
    {
      validators: [
        (group) => {
          const { effective_date, ends_on } = group.value as { effective_date?: string; ends_on?: string };

          return effective_date && ends_on && ends_on < effective_date ? { datesInverted: true } : null;
        },
      ],
    },
  );

  constructor() {
    // Each opening starts from a clean form; a suspension cannot be confirmed without its reason.
    effect(() => {
      const action = this.action();

      if (action === null) {
        return;
      }

      this.form.reset({ effective_date: todayIso(), ends_on: '', reason: '' });
      this.form.controls.reason.setValidators(action === 'suspend' ? [Validators.required, Validators.maxLength(500)] : [Validators.maxLength(500)]);
      this.form.controls.reason.updateValueAndValidity();
    });
  }

  protected submit(): void {
    const action = this.action();

    if (action === null || this.form.invalid) {
      this.form.markAllAsTouched();

      return;
    }

    const value = this.form.getRawValue();

    this.confirmed.emit({
      action,
      payload: {
        effective_date: value.effective_date || null,
        ends_on: this.opensPeriod() ? value.ends_on || null : null,
        reason: value.reason.trim() || null,
      },
    });
  }
}
