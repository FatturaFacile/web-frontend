import { Component, computed, effect, inject, input, model, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  ATTENDANCE_CORRECTION_REASONS,
  ATTENDANCE_PUNCH_TYPES,
  ATTENDANCE_WORK_MODES,
  AttendanceCorrectionPayload,
  AttendanceCorrectionReason,
  AttendanceEventType,
  AttendanceWorkMode,
} from '@core';
import { TranslatePipe } from '@shared';
import { correctionTimestamp, enumKey, hoursToMinutes } from './attendance.util';

/**
 * Files a correction request or the justification of a missing punch for one day. The time is the local wall clock of
 * the establishment (no offset); an employee under the simplified recording justifies a daily duration instead.
 */
@Component({
  selector: 'app-attendance-correction-modal',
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
      [nzTitle]="'ATTENDANCE.CORRECTION_TITLE' | translate"
      [nzOkText]="'ATTENDANCE.CORRECTION_SEND' | translate"
      [nzCancelText]="'ATTENDANCE.CANCEL' | translate"
      [nzOkDisabled]="form.invalid || saving()"
      [nzOkLoading]="saving()"
      (nzOnCancel)="open.set(false)"
      (nzOnOk)="submit()"
    >
      <ng-container *nzModalContent>
        <p data-test="correction-date">
          {{ 'ATTENDANCE.CORRECTION_DAY' | translate }}: <strong>{{ date() }}</strong>
        </p>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          @if (!simplified()) {
            <nz-form-item>
              <nz-form-label nzRequired nzFor="correction-type">{{
                'ATTENDANCE.CORRECTION_PUNCH' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="correction-type" formControlName="eventType">
                  @for (type of punchTypes; track type) {
                    <nz-option [nzValue]="type" [nzLabel]="eventKey(type) | translate"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="correction-time">{{
                'ATTENDANCE.CORRECTION_TIME' | translate
              }}</nz-form-label>
              <nz-form-control [nzExtra]="'ATTENDANCE.CORRECTION_TIME_HINT' | translate">
                <input nz-input id="correction-time" type="time" formControlName="time" />
              </nz-form-control>
            </nz-form-item>
          } @else {
            <nz-form-item>
              <nz-form-label nzRequired nzFor="correction-hours">{{
                'ATTENDANCE.SIMPLIFIED_HOURS' | translate
              }}</nz-form-label>
              <nz-form-control>
                <input
                  nz-input
                  id="correction-hours"
                  type="number"
                  min="0"
                  max="24"
                  step="0.25"
                  formControlName="hours"
                />
              </nz-form-control>
            </nz-form-item>
          }
          <nz-form-item>
            <nz-form-label nzRequired nzFor="correction-mode">{{
              'ATTENDANCE.WORK_MODE' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select nzId="correction-mode" formControlName="workMode">
                @for (mode of workModes; track mode) {
                  <nz-option [nzValue]="mode" [nzLabel]="modeKey(mode) | translate"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="correction-reason">{{
              'ATTENDANCE.CORRECTION_REASON' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select nzId="correction-reason" formControlName="reason">
                @for (reason of reasons; track reason) {
                  <nz-option
                    [nzValue]="reason"
                    [nzLabel]="reasonKey(reason) | translate"
                  ></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="correction-notes">{{
              'ATTENDANCE.CORRECTION_NOTES' | translate
            }}</nz-form-label>
            <nz-form-control>
              <textarea
                nz-input
                id="correction-notes"
                rows="3"
                maxlength="2000"
                formControlName="notes"
              ></textarea>
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class AttendanceCorrectionModalComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly open = model(false);
  /** The day the correction is about (`yyyy-MM-dd`). */
  readonly date = input.required<string>();
  /** The employee records a daily duration (art. 73b / 73a) instead of punches. */
  readonly simplified = input(false);
  readonly saving = input(false);
  /** The work mode the form starts with, usually the one of the day. */
  readonly defaultMode = input<AttendanceWorkMode>('on_site_office');
  readonly submitted = output<AttendanceCorrectionPayload>();

  readonly punchTypes = ATTENDANCE_PUNCH_TYPES;
  readonly workModes = ATTENDANCE_WORK_MODES;
  readonly reasons = ATTENDANCE_CORRECTION_REASONS;

  readonly form = this.fb.group({
    eventType: this.fb.control<AttendanceEventType>('clock_in', Validators.required),
    time: this.fb.control('', Validators.required),
    hours: this.fb.control<number | null>(null),
    workMode: this.fb.control<AttendanceWorkMode>('on_site_office', Validators.required),
    reason: this.fb.control<AttendanceCorrectionReason>('forgot_to_clock', Validators.required),
    notes: this.fb.control('', Validators.maxLength(2000)),
  });

  private readonly requiredField = computed(() => (this.simplified() ? 'hours' : 'time'));

  constructor() {
    // A fresh form every time the dialog opens, so one day's text never leaks into the next.
    effect(() => {
      if (this.open()) {
        this.form.reset({
          eventType: this.simplified() ? 'simplified_daily_entry' : 'clock_in',
          time: '',
          hours: null,
          workMode: this.defaultMode(),
          reason: 'forgot_to_clock',
          notes: '',
        });
        this.applyValidators();
      }
    });
  }

  eventKey(type: string): string {
    return enumKey('EVENT_TYPE', type);
  }

  modeKey(mode: string): string {
    return enumKey('WORK_MODE', mode);
  }

  reasonKey(reason: string): string {
    return enumKey('CORRECTION_REASON', reason);
  }

  /** The payload the form describes, or null while it is incomplete. */
  payload(): AttendanceCorrectionPayload | null {
    const value = this.form.getRawValue();
    const notes = value.notes.trim();
    const base = {
      work_date: this.date(),
      requested_work_mode: value.workMode,
      reason_code: value.reason,
      notes: notes === '' ? null : notes,
    };
    if (this.simplified()) {
      if (value.hours === null || value.hours < 0 || value.hours > 24) {
        return null;
      }
      return {
        ...base,
        requested_event_type: 'simplified_daily_entry',
        requested_duration_minutes: hoursToMinutes(value.hours),
      };
    }
    if (value.time === '') {
      return null;
    }
    return {
      ...base,
      requested_event_type: value.eventType,
      requested_timestamp: correctionTimestamp(this.date(), value.time),
    };
  }

  submit(): void {
    const payload = this.payload();
    if (payload !== null) {
      this.submitted.emit(payload);
    }
  }

  private applyValidators(): void {
    const { hours, time } = this.form.controls;
    const simplified = this.requiredField() === 'hours';
    hours.setValidators(
      simplified ? [Validators.required, Validators.min(0), Validators.max(24)] : [],
    );
    time.setValidators(simplified ? [] : [Validators.required]);
    hours.updateValueAndValidity();
    time.updateValueAndValidity();
  }
}
