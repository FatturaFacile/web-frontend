import { HcmDashboard } from './hcm-dashboard.models';

/** A dashboard report as the API returns it, used by the specs of the store and the page. */
export function dashboardFixture(patch: Partial<HcmDashboard> = {}): HcmDashboard {
  return {
    as_of: '2026-11-06',
    window_days: 60,
    headcount: {
      total: 4,
      active: 2,
      probation: 1,
      on_leave: 1,
      suspended: 0,
      terminated_last_12m: 1,
      by_employment_type: [{ employment_type: 'full_time', headcount: 3 }],
      by_department: [
        { department_id: 'd1', department_name: 'Sales', headcount: 3 },
        { department_id: null, department_name: '', headcount: 1 },
      ],
    },
    expiring: {
      contracts: {
        count: 1,
        items: [
          {
            contract_id: 'c1',
            employee_id: 'e1',
            full_name: 'Mario Rossi',
            contract_number: 'C-1',
            contract_type: 'fixed_term',
            end_date: '2026-11-30',
            days_remaining: 24,
          },
        ],
      },
      probations: {
        count: 1,
        items: [
          {
            employee_id: 'e2',
            employee_number: 'EMP-2',
            full_name: 'Giulia Bianchi',
            department_id: null,
            probation_end_date: '2026-11-20',
            days_remaining: 14,
          },
        ],
      },
      work_permits: {
        count: 2,
        items: [
          {
            employee_id: 'e3',
            employee_name: 'Hans Muster',
            permit_type: 'B',
            valid_until: '2026-11-01',
            days_left: -5,
            status: 'expired',
          },
          {
            employee_id: 'e4',
            employee_name: 'Luc Dupont',
            permit_type: 'G',
            valid_until: null,
            days_left: null,
            status: 'validity_missing',
          },
        ],
      },
      safety_certificates: {
        count: 30,
        items: [
          {
            subject_type: 'certificate',
            subject_id: 'sc1',
            employee_id: 'e1',
            employee_name: 'Mario Rossi',
            label: 'first_aid_primo_soccorso',
            due_date: '2026-11-20',
            days_left: 14,
          },
        ],
      },
      ppe_replacements: { count: 0, items: [] },
      medical_visits: {
        count: 1,
        items: [
          {
            subject_type: 'medical_visit',
            subject_id: 'mv1',
            employee_id: 'e2',
            employee_name: null,
            label: 'medical_visit',
            due_date: '2026-11-08',
            days_left: 2,
          },
        ],
      },
    },
    pending_leave_approvals: {
      count: 3,
      oldest_days: 5,
      items: [
        {
          request_id: 'r1',
          source: 'leave_management',
          employee_id: 'e1',
          employee_name: 'Mario Rossi',
          leave_type: 'vacation',
          start_date: '2026-11-20',
          end_date: '2026-11-21',
          requested_days: '2.00',
          submitted_at: '2026-11-01T08:00:00+00:00',
          days_waiting: 5,
        },
      ],
    },
    payroll_readiness: {
      year: 2026,
      month: 10,
      closing_status: 'open',
      blocking_anomalies: 2,
      warning_anomalies: 4,
      ready: false,
    },
    ...patch,
  };
}
