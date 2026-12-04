import { describe, expect, it } from 'vitest';
import { ExpiringSafetyItem } from './hcm-dashboard.models';
import {
  closingStatusColor,
  closingStatusKey,
  contractTypeKey,
  employmentTypeKey,
  isOverdue,
  leaveQueueRoute,
  monthLabel,
  overdueDays,
  permitStatusKey,
  safetyLabel,
  urgencyColor,
  waitingColor,
} from './hcm-dashboard.utils';

const item = (subject_type: ExpiringSafetyItem['subject_type'], label: string): ExpiringSafetyItem => ({
  subject_type,
  subject_id: 's1',
  employee_id: 'e1',
  employee_name: 'Anna',
  label,
  due_date: '2026-12-01',
  days_left: 3,
});

describe('urgencyColor', () => {
  it('is red when overdue or unknown, volcano within a week, orange within a month, green later', () => {
    expect(urgencyColor(-1)).toBe('red');
    expect(urgencyColor(null)).toBe('red');
    expect(urgencyColor(0)).toBe('volcano');
    expect(urgencyColor(7)).toBe('volcano');
    expect(urgencyColor(8)).toBe('orange');
    expect(urgencyColor(30)).toBe('orange');
    expect(urgencyColor(31)).toBe('green');
  });

  it('tells overdue items and by how many days', () => {
    expect(isOverdue(-3)).toBe(true);
    expect(isOverdue(0)).toBe(false);
    expect(isOverdue(null)).toBe(false);
    expect(overdueDays(-3)).toBe(3);
    expect(overdueDays(5)).toBe(0);
    expect(overdueDays(null)).toBe(0);
  });
});

describe('waitingColor', () => {
  it('goes from blue to orange to red with the waiting days', () => {
    expect(waitingColor(6)).toBe('blue');
    expect(waitingColor(7)).toBe('orange');
    expect(waitingColor(14)).toBe('red');
  });
});

describe('translation keys of values', () => {
  it('maps employment and contract types and falls to an "other" key for an unknown one', () => {
    expect(employmentTypeKey('full_time')).toBe('HCM_DASH.EMPLOYMENT_FULL_TIME');
    expect(employmentTypeKey('martian')).toBe('HCM_DASH.EMPLOYMENT_OTHER');
    expect(contractTypeKey('fixed_term')).toBe('HCM_DASH.CONTRACT_FIXED_TERM');
    expect(contractTypeKey('martian')).toBe('HCM_DASH.CONTRACT_OTHER');
  });

  it('maps the permit and closing statuses', () => {
    expect(permitStatusKey('validity_missing')).toBe('HCM_DASH.PERMIT_VALIDITY_MISSING');
    expect(closingStatusKey('reopened')).toBe('HCM_RECON.STATUS_REOPENED');
    expect(closingStatusColor('closed')).toBe('success');
    expect(closingStatusColor('reopened')).toBe('warning');
    expect(closingStatusColor('open')).toBe('processing');
  });
});

describe('safetyLabel', () => {
  it('names a known certificate with the HSE key, an unknown certificate generically, PPE by its product id', () => {
    expect(safetyLabel(item('certificate', 'first_aid_primo_soccorso')).key).toBe('HSE.CERT_FIRST_AID');
    expect(safetyLabel(item('certificate', 'mystery')).key).toBe('HCM_DASH.SUBJECT_CERTIFICATE');
    expect(safetyLabel(item('medical_visit', 'medical_visit')).key).toBe('HCM_DASH.SUBJECT_MEDICAL_VISIT');
    expect(safetyLabel(item('appointment', 'appointment_rspp')).key).toBe('HCM_DASH.SUBJECT_APPOINTMENT');
    expect(safetyLabel(item('ppe', 'helmet_en397'))).toEqual({ key: null, text: 'helmet_en397' });
  });
});

describe('routes and labels', () => {
  it('sends a leave request to the screen of its source', () => {
    expect(leaveQueueRoute('leave_management')).toBe('/leave-management/requests');
    expect(leaveQueueRoute('human_resources')).toBe('/hr/leave');
  });

  it('writes a payroll month as YYYY-MM', () => {
    expect(monthLabel(2026, 3)).toBe('2026-03');
    expect(monthLabel(2026, 12)).toBe('2026-12');
  });
});
