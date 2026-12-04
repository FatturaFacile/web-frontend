import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { AttendanceCorrectionModalComponent } from './attendance-correction-modal.component';

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
  locale: signal('en-GB'),
};

describe('AttendanceCorrectionModalComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: TranslateService, useValue: translateSpy }, provideNzIcons(icons)],
    });
  });

  function create(simplified = false) {
    const fixture = TestBed.createComponent(AttendanceCorrectionModalComponent);
    fixture.componentRef.setInput('date', '2026-03-02');
    fixture.componentRef.setInput('simplified', simplified);
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    return fixture;
  }

  it('builds the correction of a punch with the local wall clock and no offset', () => {
    const fixture = create();
    fixture.componentInstance.form.patchValue({
      eventType: 'clock_out',
      time: '17:30',
      workMode: 'field_client_site',
      reason: 'external_client_meeting',
      notes: '  Client meeting ran late  ',
    });

    expect(fixture.componentInstance.payload()).toEqual({
      work_date: '2026-03-02',
      requested_event_type: 'clock_out',
      requested_timestamp: '2026-03-02T17:30',
      requested_work_mode: 'field_client_site',
      reason_code: 'external_client_meeting',
      notes: 'Client meeting ran late',
    });
  });

  it('is incomplete without the time of the punch', () => {
    const fixture = create();

    expect(fixture.componentInstance.payload()).toBeNull();
    expect(fixture.componentInstance.form.invalid).toBe(true);
  });

  it('justifies a daily duration for an employee under the simplified recording', () => {
    const fixture = create(true);
    fixture.componentInstance.form.patchValue({ hours: 7.5, reason: 'other' });

    expect(fixture.componentInstance.form.valid).toBe(true);
    expect(fixture.componentInstance.payload()).toEqual({
      work_date: '2026-03-02',
      requested_event_type: 'simplified_daily_entry',
      requested_duration_minutes: 450,
      requested_work_mode: 'on_site_office',
      reason_code: 'other',
      notes: null,
    });
  });

  it('refuses more than 24 hours in a day', () => {
    const fixture = create(true);
    fixture.componentInstance.form.patchValue({ hours: 25 });

    expect(fixture.componentInstance.payload()).toBeNull();
    expect(fixture.componentInstance.form.invalid).toBe(true);
  });

  it('emits the request only when the form is complete', () => {
    const fixture = create();
    const submitted = vi.fn();
    fixture.componentInstance.submitted.subscribe(submitted);

    fixture.componentInstance.submit();
    expect(submitted).not.toHaveBeenCalled();

    fixture.componentInstance.form.patchValue({ time: '08:00' });
    fixture.componentInstance.submit();

    expect(submitted).toHaveBeenCalledTimes(1);
  });

  it('starts every time from a fresh form', () => {
    const fixture = create();
    fixture.componentInstance.form.patchValue({ time: '08:00', notes: 'old' });

    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(fixture.componentInstance.form.getRawValue().time).toBe('');
    expect(fixture.componentInstance.form.getRawValue().notes).toBe('');
  });
});
