import { Component, effect, inject, input, model, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  ATTENDANCE_PUNCH_TYPES,
  ATTENDANCE_WORK_MODES,
  AttendanceManualEntryPayload,
  AttendancePunchType,
  AttendanceWorkMode,
} from '@core';
import { TranslatePipe } from '@shared';
import { enumKey } from './attendance.util';

/** The shortest reason the API accepts for a manual punch. */
export const MANUAL_ENTRY_MIN_REASON = 5;

/**
 * Enters a missed or wrong punch for an employee (personnel office). The reason is mandatory: it is written to the
 * immutable audit log together with the punch. The time is read in the time zone of the browser.
 */
@Component({
  selector: 'app-attendance-manual-entry-modal',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
  ],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'TIMBRATURE.MANUAL.TITLE' | translate"
      [nzOkText]="'TIMBRATURE.MANUAL.SAVE' | translate"
      [nzCancelText]="'ATTENDANCE.CANCEL' | translate"
      [nzOkDisabled]="form.invalid || saving()"
      [nzOkLoading]="saving()"
      (nzOnCancel)="open.set(false)"
      (nzOnOk)="submit()"
    >
      <ng-container *nzModalContent>
        <p data-test="manual-employee">
          {{ 'TIMBRATURE.MANUAL.EMPLOYEE' | translate }}: <strong>{{ employeeName() }}</strong>
        </p>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="manual-type">{{
              'ATTENDANCE.CORRECTION_PUNCH' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select nzId="manual-type" formControlName="eventType">
                @for (type of punchTypes; track type) {
                  <nz-option [nzValue]="type" [nzLabel]="eventKey(type) | translate"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="manual-when">{{
              'TIMBRATURE.MANUAL.WHEN' | translate
            }}</nz-form-label>
            <nz-form-control [nzExtra]="'TIMBRATURE.MANUAL.WHEN_HINT' | translate">
              <input nz-input id="manual-when" type="datetime-local" formControlName="when" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="manual-mode">{{
              'ATTENDANCE.WORK_MODE' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select nzId="manual-mode" formControlName="workMode">
                @for (mode of workModes; track mode) {
                  <nz-option [nzValue]="mode" [nzLabel]="modeKey(mode) | translate"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="manual-reason">{{
              'TIMBRATURE.MANUAL.REASON' | translate
            }}</nz-form-label>
            <nz-form-control [nzExtra]="'TIMBRATURE.MANUAL.REASON_HINT' | translate">
              <textarea
                nz-input
                id="manual-reason"
                rows="3"
                maxlength="1000"
                formControlName="reason"
              ></textarea>
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class AttendanceManualEntryModalComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly open = model(false);
  readonly employeeId = input.required<string>();
  readonly employeeName = input('');
  readonly saving = input(false);
  readonly submitted = output<AttendanceManualEntryPayload>();

  readonly punchTypes = ATTENDANCE_PUNCH_TYPES;
  readonly workModes = ATTENDANCE_WORK_MODES;

  readonly form = this.fb.group({
    eventType: this.fb.control<AttendancePunchType>('clock_in', Validators.required),
    when: this.fb.control('', Validators.required),
    workMode: this.fb.control<AttendanceWorkMode>('on_site_office', Validators.required),
    reason: this.fb.control('', [Validators.required, this.minTrimmed(MANUAL_ENTRY_MIN_REASON)]),
  });

  constructor() {
    // A fresh form every time the dialog opens, so one employee's text never leaks into the next.
    effect(() => {
      if (this.open()) {
        this.form.reset({
          eventType: 'clock_in',
          when: '',
          workMode: 'on_site_office',
          reason: '',
        });
      }
    });
  }

  eventKey(type: string): string {
    return enumKey('EVENT_TYPE', type);
  }

  modeKey(mode: string): string {
    return enumKey('WORK_MODE', mode);
  }

  /** The payload the form describes, or null while it is incomplete or the time is not a valid date. */
  payload(): AttendanceManualEntryPayload | null {
    const value = this.form.getRawValue();
    const reason = value.reason.trim();
    const instant = value.when === '' ? null : new Date(value.when);
    if (
      instant === null ||
      Number.isNaN(instant.getTime()) ||
      reason.length < MANUAL_ENTRY_MIN_REASON
    ) {
      return null;
    }
    return {
      employee_id: this.employeeId(),
      event_type: value.eventType,
      occurred_at: instant.toISOString(),
      work_mode: value.workMode,
      reason,
    };
  }

  submit(): void {
    const payload = this.payload();
    if (payload !== null) {
      this.submitted.emit(payload);
    }
  }

  private minTrimmed(min: number) {
    return (control: { value: unknown }): { minTrimmed: true } | null =>
      typeof control.value === 'string' && control.value.trim().length >= min
        ? null
        : { minTrimmed: true };
  }
}
