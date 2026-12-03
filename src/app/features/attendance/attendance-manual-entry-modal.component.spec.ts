import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { TranslateService } from '@core';
import {
  AttendanceManualEntryModalComponent,
  MANUAL_ENTRY_MIN_REASON,
} from './attendance-manual-entry-modal.component';

describe('AttendanceManualEntryModalComponent', () => {
  const create = () => {
    const fixture = TestBed.createComponent(AttendanceManualEntryModalComponent);
    fixture.componentRef.setInput('employeeId', 'e-1');
    fixture.componentRef.setInput('employeeName', 'Anna Rossi');
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: TranslateService,
          useValue: { instant: (key: string) => key, translate: (key: string) => key },
        },
      ],
    });
  });

  it('has no payload while the time or the reason is missing', () => {
    const component = create().componentInstance;

    expect(component.payload()).toBeNull();
    component.form.patchValue({ when: '2026-03-02T08:00' });
    expect(component.payload()).toBeNull();
    component.form.patchValue({ reason: 'x'.repeat(MANUAL_ENTRY_MIN_REASON - 1) });
    expect(component.payload()).toBeNull();
    expect(component.form.invalid).toBe(true);
  });

  it('refuses a reason that is only blanks', () => {
    const component = create().componentInstance;
    component.form.patchValue({ when: '2026-03-02T08:00', reason: '        ' });

    expect(component.form.controls.reason.hasError('minTrimmed')).toBe(true);
    expect(component.payload()).toBeNull();
  });

  it('builds the payload with the employee, the instant and the trimmed reason', () => {
    const component = create().componentInstance;
    component.form.patchValue({
      eventType: 'clock_out',
      when: '2026-03-02T17:30',
      workMode: 'remote_smart_working',
      reason: '  Terminal was offline  ',
    });

    expect(component.payload()).toEqual({
      employee_id: 'e-1',
      event_type: 'clock_out',
      occurred_at: new Date('2026-03-02T17:30').toISOString(),
      work_mode: 'remote_smart_working',
      reason: 'Terminal was offline',
    });
  });

  it('emits the payload only when the form is complete', () => {
    const component = create().componentInstance;
    const submitted = vi.fn();
    component.submitted.subscribe(submitted);

    component.submit();
    expect(submitted).not.toHaveBeenCalled();

    component.form.patchValue({ when: '2026-03-02T08:00', reason: 'Forgot to punch' });
    component.submit();
    expect(submitted).toHaveBeenCalledTimes(1);
    expect(submitted.mock.calls[0][0]).toMatchObject({
      employee_id: 'e-1',
      event_type: 'clock_in',
    });
  });

  it('resets the form every time the dialog opens', () => {
    const fixture = create();
    const component = fixture.componentInstance;
    component.form.patchValue({ reason: 'Leftover text from the last employee' });

    component.open.set(true);
    fixture.detectChanges();

    expect(component.form.getRawValue().reason).toBe('');
    expect(component.form.getRawValue().eventType).toBe('clock_in');
  });
});
