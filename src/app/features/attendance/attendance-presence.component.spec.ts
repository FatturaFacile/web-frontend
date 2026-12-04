import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AttendanceApiService,
  AttendanceManualEntryPayload,
  AttendancePresence,
  TranslateService,
} from '@core';
import { AttendanceDirectory } from './attendance-directory.service';
import { AttendancePresenceComponent, PRESENCE_REFRESH_MS } from './attendance-presence.component';
import { wrap } from './attendance.testing';

const presence: AttendancePresence = {
  employees: [
    {
      employee_id: 'e-1',
      full_name: 'Anna Rossi',
      employee_number: 'E-001',
      department_id: null,
      state: 'working',
      since: '2026-03-02T07:00:00Z',
      last_event_type: 'clock_in',
      is_within_geofence: true,
      virtual_geofence_site_id: 's-1',
    },
    {
      employee_id: 'e-2',
      full_name: 'Luca Bianchi',
      employee_number: null,
      department_id: null,
      state: 'out',
      since: null,
      last_event_type: null,
      is_within_geofence: null,
      virtual_geofence_site_id: null,
    },
  ],
  totals: { working: 1, break: 0, out: 1 },
};

describe('AttendancePresenceComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  const message = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };

  const create = () => {
    const fixture = TestBed.createComponent(AttendancePresenceComponent);
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    message.success.mockReset();
    message.error.mockReset();
    api = {
      getPresence: vi.fn(() => of(wrap(presence))),
      createManualEntry: vi.fn(() => of(wrap({ event: {}, timesheet: null }))),
      getAuditLogs: vi.fn(() => of({ success: true, message: 'ok', data: [] })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AttendanceApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        {
          provide: AttendanceDirectory,
          useValue: { load: vi.fn(), departments: signal([]), employees: signal([]) },
        },
        {
          provide: TranslateService,
          useValue: {
            instant: (key: string) => key,
            translate: (key: string) => key,
            locale: signal('en-GB'),
            currentLanguage: signal('en'),
          },
        },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads the presence when it opens and shows the totals and a row per employee', () => {
    const fixture = create();
    const element = fixture.nativeElement as HTMLElement;

    expect(api['getPresence']).toHaveBeenCalledWith(undefined, undefined);
    expect(fixture.componentInstance.totals()).toEqual({ working: 1, break: 0, out: 1 });
    expect(element.querySelectorAll('[data-test="presence-row"]').length).toBe(2);
    expect(element.textContent).toContain('Anna Rossi');
  });

  it('refreshes every minute and stops when the page is left', () => {
    const fixture = create();
    expect(api['getPresence']).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(PRESENCE_REFRESH_MS);
    expect(api['getPresence']).toHaveBeenCalledTimes(2);

    fixture.destroy();
    vi.advanceTimersByTime(PRESENCE_REFRESH_MS * 3);
    expect(api['getPresence']).toHaveBeenCalledTimes(2);
  });

  it('filters by state and clears the filter when the same state is chosen again', () => {
    const component = create().componentInstance;

    component.selectState('working');
    expect(api['getPresence']).toHaveBeenLastCalledWith('working', undefined);

    component.selectState('working');
    expect(api['getPresence']).toHaveBeenLastCalledWith(undefined, undefined);
  });

  it('shows a dash for the start of an employee who is out', () => {
    const component = create().componentInstance;

    expect(component.since(presence.employees[1])).toBe('–');
    expect(component.since(presence.employees[0])).toMatch(/^\d{2}:\d{2}$/);
  });

  it('shows the error of a failed load', () => {
    api['getPresence'].mockReturnValueOnce(throwError(() => new Error('down')));
    const fixture = create();
    fixture.detectChanges();

    expect(fixture.componentInstance.error()).not.toBeNull();
    expect(fixture.componentInstance.loading()).toBe(false);
  });

  it('saves a manual punch, confirms it and reloads the board', () => {
    const component = create().componentInstance;
    const payload: AttendanceManualEntryPayload = {
      employee_id: 'e-1',
      event_type: 'clock_in',
      occurred_at: '2026-03-02T07:00:00.000Z',
      reason: 'Terminal was offline',
    };
    component.openManual(presence.employees[0]);
    expect(component.manualOpen()).toBe(true);

    component.saveManual(payload);

    expect(api['createManualEntry']).toHaveBeenCalledWith(payload);
    expect(message.success).toHaveBeenCalledWith('TIMBRATURE.PRESENCE.MSG_MANUAL_SAVED');
    expect(component.manualOpen()).toBe(false);
    expect(api['getPresence']).toHaveBeenCalledTimes(2);
  });

  it('keeps the dialog open and reports the refusal of a manual punch', () => {
    api['createManualEntry'].mockReturnValueOnce(throwError(() => new Error('refused')));
    const component = create().componentInstance;
    component.openManual(presence.employees[0]);

    component.saveManual({
      employee_id: 'e-1',
      event_type: 'clock_out',
      occurred_at: '2026-03-02T16:00:00.000Z',
      reason: 'No clock in exists',
    });

    expect(message.error).toHaveBeenCalled();
    expect(component.manualOpen()).toBe(true);
    expect(component.saving()).toBe(false);
  });

  it('opens the audit trail of the chosen employee', () => {
    const component = create().componentInstance;

    component.openAudit(presence.employees[1]);

    expect(component.auditOpen()).toBe(true);
    expect(component.selected()?.employee_id).toBe('e-2');
  });
});
