import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceApiService, AttendanceAuditLog, TranslateService } from '@core';
import {
  AUDIT_DRAWER_PAGE_SIZE,
  AttendanceAuditDrawerComponent,
} from './attendance-audit-drawer.component';

const log: AttendanceAuditLog = {
  id: 'l-1',
  time_entry_id: 'ev-1',
  employee_id: 'e-1',
  action: 'rectified',
  old_values: null,
  new_values: { status: 'rectified' },
  reason: 'Terminal was offline',
  performed_by_user_id: 'u-1',
  performed_at: '2026-03-02T09:00:00Z',
  ip_address: '203.0.113.7',
  user_agent: null,
};

describe('AttendanceAuditDrawerComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const create = () => {
    const fixture = TestBed.createComponent(AttendanceAuditDrawerComponent);
    fixture.componentRef.setInput('employeeId', 'e-1');
    fixture.componentRef.setInput('employeeName', 'Anna Rossi');
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    api = {
      getAuditLogs: vi.fn(() => of({ success: true, message: 'ok', data: [log] })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AttendanceApiService, useValue: api },
        {
          provide: TranslateService,
          useValue: {
            instant: (key: string) => key,
            translate: (key: string) => key,
            locale: signal('en-GB'),
          },
        },
      ],
    });
  });

  it('does not load anything while it is closed', () => {
    create();

    expect(api['getAuditLogs']).not.toHaveBeenCalled();
  });

  it('loads the most recent entries of the employee when it opens', () => {
    const fixture = create();

    fixture.componentInstance.open.set(true);
    fixture.detectChanges();

    expect(api['getAuditLogs']).toHaveBeenCalledWith({
      employee_id: 'e-1',
      per_page: AUDIT_DRAWER_PAGE_SIZE,
    });
    expect(fixture.componentInstance.logs()).toEqual([log]);
    expect(fixture.componentInstance.loading()).toBe(false);
  });

  it('names the action with the dictionary key of the audit log', () => {
    const component = create().componentInstance;

    expect(component.actionKey('rectified')).toBe('TIMBRATURE.AUDIT_LOG.ACTION_RECTIFIED');
    expect(component.actionKey('created')).toBe('TIMBRATURE.AUDIT_LOG.ACTION_CREATED');
  });

  it('shows an error and no entries when the load is refused', () => {
    api['getAuditLogs'].mockReturnValueOnce(throwError(() => new Error('refused')));
    const fixture = create();

    fixture.componentInstance.open.set(true);
    fixture.detectChanges();

    expect(fixture.componentInstance.logs()).toEqual([]);
    expect(fixture.componentInstance.error()).not.toBeNull();
  });
});
