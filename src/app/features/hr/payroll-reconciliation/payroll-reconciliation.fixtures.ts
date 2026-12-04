import { HttpErrorResponse } from '@angular/common/http';
import {
  Anomaly,
  Envelope,
  LockResult,
  PayableHours,
  Reconciliation,
  ReconciliationEmployee,
  ReconciliationMeta,
} from './payroll-reconciliation.models';

export function hoursFixture(patch: Partial<PayableHours> = {}): PayableHours {
  return {
    worked_minutes: 600,
    worked_hours: '10.00',
    ordinary_minutes: 480,
    ordinary_hours: '8.00',
    overtime_minutes: 120,
    overtime_hours: '2.00',
    night_minutes: 0,
    night_hours: '0.00',
    sunday_holiday_minutes: 0,
    sunday_holiday_hours: '0.00',
    paid_leave_minutes: 0,
    paid_leave_hours: '0.00',
    unpaid_leave_minutes: 0,
    unpaid_leave_hours: '0.00',
    sick_minutes: 0,
    sick_hours: '0.00',
    accident_minutes: 0,
    accident_hours: '0.00',
    credited_minutes: 0,
    credited_hours: '0.00',
    payable_minutes: 600,
    payable_hours: '10.00',
    target_minutes: 480,
    target_hours: '8.00',
    fte_target_minutes: 480,
    fte_target_hours: '8.00',
    balance_minutes: 120,
    balance_hours: '2.00',
    overtime_tiers: [],
    ...patch,
  };
}

export function employeeFixture(patch: Partial<ReconciliationEmployee> = {}): ReconciliationEmployee {
  return {
    employee_id: 'e1',
    user_id: 'u1',
    employee_number: 'EMP-1',
    full_name: 'Mario Rossi',
    jurisdiction: 'CH',
    fte_ratio: '1.00',
    recording_mode: 'Detailed',
    anomalies: { blocking: 1, warning: 0 },
    breakdown: hoursFixture(),
    ...patch,
  };
}

export function anomalyFixture(patch: Partial<Anomaly> = {}): Anomaly {
  return {
    code: 'missing_clock_out',
    severity: 'blocking',
    employee_id: 'e1',
    employee_name: 'Mario Rossi',
    date: '2026-10-06',
    details: { at: '08:00', reason: 'clock_in_without_clock_out', request_id: 'r1' },
    ...patch,
  };
}

export function reconciliationFixture(patch: Partial<Reconciliation> = {}): Reconciliation {
  return {
    year: 2026,
    month: 10,
    from: '2026-10-01',
    to: '2026-10-31',
    closing_status: 'open',
    closing_id: null,
    summary: { employees: 1, blocking_anomalies: 1, warning_anomalies: 0, can_lock: false, locked: false },
    totals: hoursFixture({ worked_hours: '10.00', payable_hours: '10.00' }),
    employees: [employeeFixture()],
    anomalies: [anomalyFixture()],
    ...patch,
  };
}

export function envelopeFixture(
  data: Reconciliation = reconciliationFixture(),
  total = data.anomalies.length,
): Envelope<Reconciliation, ReconciliationMeta> {
  return {
    success: true,
    message: '',
    data,
    meta: { anomalies: { current_page: 1, per_page: 25, total, last_page: 1 } },
  };
}

/** A month without any anomaly: ready to be locked. */
export function cleanReconciliation(): Reconciliation {
  return reconciliationFixture({
    anomalies: [],
    summary: { employees: 1, blocking_anomalies: 0, warning_anomalies: 0, can_lock: true, locked: false },
  });
}

export function lockResultFixture(patch: Partial<LockResult> = {}): LockResult {
  return {
    id: 'l1',
    year: 2026,
    month: 10,
    status: 'active',
    time_period_closing_id: 'tc1',
    locked_at: '2026-11-06T10:00:00+00:00',
    locked_by: 'u1',
    blocking_anomalies: 1,
    warning_anomalies: 0,
    overridden: true,
    override_reason: 'Approved by the HR director',
    totals: hoursFixture(),
    employees: 1,
    ...patch,
  };
}

/** A failed call with a problem-details body. */
export function problemError(status: number, detail: string): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: { type: 'about:blank', title: 'Rule', status, detail } });
}
