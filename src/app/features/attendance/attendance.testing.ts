import {
  AttendanceClockEvent,
  AttendanceCorrection,
  AttendanceEmployeeSummary,
  AttendanceGeofenceSite,
  AttendanceMonthlyDay,
  AttendanceMonthlyTimesheet,
  AttendanceProfile,
  AttendanceStatus,
  AttendanceTimeBankLedger,
  AttendanceTimesheet,
} from '@core';

/** Fixtures shared by the specs of the attendance feature. */

export const employee: AttendanceEmployeeSummary = {
  id: 'e-1',
  employee_number: 'E-001',
  full_name: 'Anna Rossi',
  department_id: null,
};

export function wrap<T>(data: T): { success: boolean; message: string; data: T } {
  return { success: true, message: 'ok', data };
}

export function profile(overrides: Partial<AttendanceProfile> = {}): AttendanceProfile {
  return {
    id: 'p-1',
    is_default: false,
    employee_id: 'e-1',
    employee,
    jurisdiction: 'CH',
    timezone: 'Europe/Zurich',
    swiss_seco_regime: 'full_art_73',
    effective_regime: 'full_art_73',
    individual_waiver_signed: false,
    annual_gross_salary_chf: null,
    weekly_contractual_minutes: 2460,
    swiss_max_weekly_legal_minutes: 2700,
    is_cross_border_commuter: false,
    telework_max_percentage: 25,
    meal_voucher_eligible: false,
    meal_voucher_min_worked_minutes: 300,
    geofencing_required_onsite: false,
    allow_remote_smart_working: true,
    auto_deduct_mandatory_break: true,
    badge_identifier: null,
    ...overrides,
  };
}

export function ledger(
  overrides: Partial<AttendanceTimeBankLedger> = {},
): AttendanceTimeBankLedger {
  return {
    employee_id: 'e-1',
    gleitzeit_balance_minutes: 90,
    ueberzeit_arg_balance_minutes: 0,
    ytd_year: 2026,
    telework_days_ytd: 12,
    total_working_days_ytd: 60,
    telework_percentage_ytd: 20,
    ...overrides,
  };
}

export function site(overrides: Partial<AttendanceGeofenceSite> = {}): AttendanceGeofenceSite {
  return {
    id: 'site-1',
    name: 'HQ Lugano',
    code: 'LUG',
    address: 'Via Nassa 1',
    country_code: 'CH',
    latitude: 46.0037,
    longitude: 8.9511,
    radius_meters: 150,
    allowed_wifi_ssids: ['office'],
    has_kiosk_token: false,
    kiosk_token_issued_at: null,
    is_active: true,
    ...overrides,
  };
}

export function clockEvent(overrides: Partial<AttendanceClockEvent> = {}): AttendanceClockEvent {
  return {
    id: 'ev-1',
    employee_id: 'e-1',
    work_date: '2026-03-02',
    occurred_at: '2026-03-02T07:30:00Z',
    occurred_at_local: '2026-03-02T08:30:00+01:00',
    timezone: 'Europe/Zurich',
    event_type: 'clock_in',
    work_mode: 'on_site_office',
    channel: 'web',
    duration_minutes: null,
    geo_latitude: null,
    geo_longitude: null,
    geo_accuracy_meters: null,
    virtual_geofence_site_id: null,
    is_within_geofence: null,
    wifi_ssid_matched: null,
    badge_or_device_identifier: null,
    is_manual_correction: false,
    correction_request_id: null,
    anomaly_reason: null,
    recorded_by_user_id: null,
    ...overrides,
  };
}

export function status(overrides: Partial<AttendanceStatus> = {}): AttendanceStatus {
  return {
    employee,
    profile: profile(),
    state: 'clocked_out',
    work_mode: null,
    work_date: '2026-03-02',
    shift_started_at: null,
    current_interval_started_at: null,
    closed_worked_minutes: 0,
    live_worked_minutes: 0,
    break_minutes: 0,
    required_break_minutes: 0,
    remaining_break_minutes: 0,
    allowed_actions: ['clock_in'],
    seco_regime: 'full_art_73',
    simplified_entry: false,
    events: [],
    timesheet: null,
    time_bank: ledger(),
    meal_vouchers_month: 3,
    telework: {
      applicable: false,
      telework_days: 12,
      working_days: 60,
      percentage: 20,
      maximum_percentage: 25,
      warning_percentage: 20,
      year: 2026,
    },
    geofencing_required_onsite: false,
    sites: [site()],
    server_time: '2026-03-02T09:00:00Z',
    timezone: 'Europe/Zurich',
    ...overrides,
  };
}

export function timesheet(overrides: Partial<AttendanceTimesheet> = {}): AttendanceTimesheet {
  return {
    id: 't-1',
    employee_id: 'e-1',
    employee,
    work_date: '2026-03-02',
    jurisdiction: 'CH',
    seco_regime: 'full_art_73',
    work_mode: 'on_site_office',
    first_clock_in_at: '2026-03-02T07:30:00Z',
    last_clock_out_at: '2026-03-02T16:30:00Z',
    scheduled_minutes: 492,
    actual_worked_minutes: 480,
    break_minutes: 60,
    mandatory_unpaid_break_deducted_minutes: 0,
    delta_flextime_minutes: -12,
    swiss_ueberstunden_minutes: 0,
    swiss_ueberzeit_minutes: 0,
    italian_overtime_minutes: 0,
    approved_overtime_minutes: 0,
    overtime_compensation_mode: null,
    night_shift_minutes: 0,
    sunday_holiday_minutes: 0,
    meal_voucher_eligible: true,
    compliance_status: 'compliant',
    compliance_anomalies: [],
    status: 'open',
    validated_at: null,
    validated_by_user_id: null,
    validation_note: null,
    closed_at: null,
    ...overrides,
  };
}

export function correction(overrides: Partial<AttendanceCorrection> = {}): AttendanceCorrection {
  return {
    id: 'c-1',
    employee_id: 'e-1',
    employee,
    work_date: '2026-03-02',
    requested_event_type: 'clock_out',
    requested_timestamp: '2026-03-02T16:30:00Z',
    requested_duration_minutes: null,
    requested_work_mode: 'on_site_office',
    reason_code: 'forgot_to_clock',
    notes: null,
    status: 'pending',
    requested_by_user_id: null,
    reviewed_by_user_id: null,
    reviewed_at: null,
    rejection_reason: null,
    resulting_event_id: null,
    created_at: '2026-03-03T08:00:00Z',
    ...overrides,
  };
}

export function day(overrides: Partial<AttendanceMonthlyDay> = {}): AttendanceMonthlyDay {
  return {
    date: '2026-03-02',
    weekday: 1,
    is_holiday: false,
    is_weekend: false,
    is_absent: false,
    scheduled_minutes: 492,
    timesheet: timesheet(),
    events: [
      clockEvent(),
      clockEvent({ id: 'ev-2', event_type: 'break_start', occurred_at: '2026-03-02T11:30:00Z' }),
      clockEvent({ id: 'ev-3', event_type: 'break_end', occurred_at: '2026-03-02T12:30:00Z' }),
      clockEvent({ id: 'ev-4', event_type: 'clock_out', occurred_at: '2026-03-02T16:30:00Z' }),
    ],
    pending_corrections: [],
    ...overrides,
  };
}

export function grid(
  overrides: Partial<AttendanceMonthlyTimesheet> = {},
): AttendanceMonthlyTimesheet {
  return {
    employee,
    profile: profile(),
    year: 2026,
    month: 3,
    days: [
      day(),
      day({
        date: '2026-03-07',
        weekday: 6,
        is_weekend: true,
        timesheet: null,
        events: [],
        scheduled_minutes: 0,
      }),
    ],
    totals: {
      scheduled_minutes: 492,
      worked_minutes: 480,
      break_minutes: 60,
      delta_flextime_minutes: -12,
      ueberstunden_minutes: 0,
      ueberzeit_minutes: 0,
      italian_overtime_minutes: 0,
      night_minutes: 0,
      sunday_holiday_minutes: 0,
      meal_vouchers: 1,
      anomaly_days: 0,
    },
    time_bank: ledger(),
    closure: null,
    ...overrides,
  };
}
