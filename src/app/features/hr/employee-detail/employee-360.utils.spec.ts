import { FormControl, FormGroup } from '@angular/forms';
import { EmployeeResource } from '@core';
import { describe, expect, it } from 'vitest';
import {
  availableStatusActions,
  buildStatusTimeline,
  compactIban,
  expiryInfo,
  expiryLabel,
  ibanShapeValidator,
  ibanWarningKey,
  isVersionedDocument,
  maskIdentifier,
  minutesParts,
  parseTab,
  periodStatusKey,
  permitGroupValidator,
  permitTypeKey,
  phoneValidator,
  qrIbanShapeValidator,
  safetyRoleKey,
  timeBankEntryKey,
  workLocationKey,
} from './employee-360.utils';
import { OPENABLE_STATUSES } from './employee-360.models';

const TODAY = new Date(2026, 11, 3);

describe('employee 360 utils', () => {
  describe('expiryInfo', () => {
    it('has no level without a date', () => {
      expect(expiryInfo(null, TODAY)).toEqual({ level: 'none', days: null });
      expect(expiryInfo(undefined, TODAY)).toEqual({ level: 'none', days: null });
    });

    it.each([
      ['2026-12-02', 'expired', -1],
      ['2026-12-03', 'critical', 0],
      ['2026-12-10', 'critical', 7],
      ['2026-12-11', 'warning', 8],
      ['2027-01-02', 'warning', 30],
      ['2027-01-03', 'notice', 31],
      ['2027-02-01', 'notice', 60],
      ['2027-02-02', 'ok', 61],
    ])('classifies %s as %s (%i days)', (date, level, days) => {
      expect(expiryInfo(date, TODAY)).toEqual({ level, days });
    });

    it('chooses the text of the tag', () => {
      expect(expiryLabel({ level: 'none', days: null })).toEqual({ key: 'HCM360.NO_EXPIRY', params: {} });
      expect(expiryLabel({ level: 'expired', days: -5 })).toEqual({ key: 'HCM360.EXPIRED_DAYS_AGO', params: { days: 5 } });
      expect(expiryLabel({ level: 'critical', days: 0 })).toEqual({ key: 'HCM360.EXPIRES_TODAY', params: {} });
      expect(expiryLabel({ level: 'warning', days: 12 })).toEqual({ key: 'HCM360.DAYS_LEFT', params: { days: 12 } });
    });
  });

  describe('maskIdentifier', () => {
    it('keeps the last four characters', () => {
      expect(maskIdentifier('756.1234.5678.97')).toBe('•'.repeat(12) + '8.97');
    });

    it('masks a short value completely and an empty one to nothing', () => {
      expect(maskIdentifier('1234')).toBe('••••');
      expect(maskIdentifier('  ')).toBe('');
      expect(maskIdentifier(null)).toBe('');
    });

    it('shows the last characters of a tax code', () => {
      expect(maskIdentifier('RSSMRA80A01H501U')).toBe('••••••••••••501U');
    });
  });

  it('knows the keys of the period statuses only', () => {
    expect(periodStatusKey('suspended')).toBe('HCM_MD.STATUS_SUSPENDED');
    expect(periodStatusKey('parental_leave')).toBe('HCM_MD.STATUS_PARENTAL_LEAVE');
    expect(periodStatusKey('active')).toBeNull();
    expect(periodStatusKey(undefined)).toBeNull();
  });

  it('builds the dictionary keys of the enums', () => {
    expect(workLocationKey('smart_working')).toBe('HCM_MD.WORK_LOCATION_SMART_WORKING');
    expect(workLocationKey(null)).toBe('HCM_MD.WORK_LOCATION_UNSPECIFIED');
    expect(permitTypeKey('eu_blue_card')).toBe('HCM_MD.PERMIT_EU_BLUE_CARD');
    expect(safetyRoleKey('first_aid_officer')).toBe('HCM_MD.ROLE_FIRST_AID_OFFICER');
    expect(timeBankEntryKey('time_off_debit')).toBe('HCM_MD.TIME_BANK_TIME_OFF');
    expect(ibanWarningKey('iban_checksum_invalid')).toBe('HCM360.IBAN_WARNING_CHECKSUM');
    expect(ibanWarningKey('something_else')).toBe('HCM360.IBAN_WARNING_GENERIC');
  });

  it('splits signed minutes', () => {
    expect(minutesParts(135)).toEqual({ sign: '+', hours: 2, minutes: 15 });
    expect(minutesParts(-45)).toEqual({ sign: '-', hours: 0, minutes: 45 });
    expect(minutesParts(0)).toEqual({ sign: '', hours: 0, minutes: 0 });
  });

  it('versions contracts, amendments and payslips only', () => {
    expect(isVersionedDocument('contract')).toBe(true);
    expect(isVersionedDocument('payslip')).toBe(true);
    expect(isVersionedDocument('id_card')).toBe(false);
  });

  it('falls back to the profile tab for an unknown tab', () => {
    expect(parseTab('attendance')).toBe('attendance');
    expect(parseTab('nope')).toBe('profile');
    expect(parseTab(null)).toBe('profile');
  });

  describe('status timeline', () => {
    const base = { hire_date: '2024-01-15', probation_end_date: '2024-04-15', termination_date: null } as EmployeeResource;

    it('orders hire, probation end and the open period', () => {
      const timeline = buildStatusTimeline({
        ...base,
        employment_status: 'suspended',
        status_period: { started_on: '2026-11-02', ends_on: '2026-11-30', reason: 'Investigation', previous_status: 'active' },
      });

      expect(timeline.map((entry) => entry.kind)).toEqual(['hire', 'probation_end', 'period']);
      expect(timeline[2]).toMatchObject({ labelKey: 'HCM_MD.STATUS_SUSPENDED', endsOn: '2026-11-30', reason: 'Investigation', color: 'red' });
    });

    it('shows parental leave in purple and the termination last', () => {
      const timeline = buildStatusTimeline({
        ...base,
        employment_status: 'parental_leave',
        termination_date: '2026-12-31',
        status_period: { started_on: '2026-10-01', ends_on: null, reason: null, previous_status: 'active' },
      });

      expect(timeline.map((entry) => entry.kind)).toEqual(['hire', 'probation_end', 'period', 'termination']);
      expect(timeline[2].color).toBe('purple');
    });

    it('leaves out a period that is not the current status and missing dates', () => {
      const timeline = buildStatusTimeline({
        hire_date: '2024-01-15',
        employment_status: 'active',
        status_period: { started_on: '2025-01-01', ends_on: '2025-02-01', reason: null, previous_status: 'active' },
      } as EmployeeResource);

      expect(timeline.map((entry) => entry.kind)).toEqual(['hire']);
    });
  });

  describe('lifecycle actions', () => {
    it.each([
      ['active', ['suspend', 'parental_start']],
      ['probation', ['suspend', 'parental_start']],
      ['suspended', ['reinstate']],
      ['parental_leave', ['parental_end']],
      ['terminated', []],
    ])('offers the right actions from %s', (status, actions) => {
      expect(availableStatusActions(status, OPENABLE_STATUSES)).toEqual(actions);
    });
  });

  describe('validators', () => {
    const run = (validator: ReturnType<typeof phoneValidator>, value: string) => validator(new FormControl(value));

    it('checks the phone number shape and accepts an empty one', () => {
      expect(run(phoneValidator(), '+41 79 111 22 33')).toBeNull();
      expect(run(phoneValidator(), '')).toBeNull();
      expect(run(phoneValidator(), 'call me')).toEqual({ phone: true });
    });

    it('checks the shape of an IBAN but not its checksum', () => {
      expect(run(ibanShapeValidator(), 'CH93 0076 2011 6238 5295 7')).toBeNull();
      expect(run(ibanShapeValidator(), 'CH9300762011623852958')).toBeNull();
      expect(run(ibanShapeValidator(), '1234')).toEqual({ iban: true });
    });

    it('wants a Swiss or Liechtenstein IBAN of 21 characters for a QR-IBAN', () => {
      expect(run(qrIbanShapeValidator(), 'CH44 3199 9123 0008 8901 2')).toBeNull();
      expect(run(qrIbanShapeValidator(), 'LI21 0881 0000 2324 013A A')).toBeNull();
      expect(run(qrIbanShapeValidator(), 'DE89 3704 0044 0532 0130 00')).toEqual({ qrIban: true });
      expect(run(qrIbanShapeValidator(), 'CH44 3199 9123')).toEqual({ qrIban: true });
      expect(run(qrIbanShapeValidator(), '')).toBeNull();
    });

    it('removes the blanks of an IBAN and upper-cases it', () => {
      expect(compactIban('ch93 0076 2011 6238 5295 7')).toBe('CH9300762011623852957');
    });

    describe('residence permit group', () => {
      const group = (value: Record<string, unknown>) =>
        new FormGroup({
          permit_type: new FormControl(value['permit_type'] ?? 'employment'),
          issued_on: new FormControl(value['issued_on'] ?? ''),
          expires_on: new FormControl(value['expires_on'] ?? ''),
          renewal_requested: new FormControl(value['renewal_requested'] ?? false),
          renewal_requested_on: new FormControl(value['renewal_requested_on'] ?? ''),
        });

      it('needs both dates except for the EU long-term permit', () => {
        expect(permitGroupValidator(group({}))).toEqual({ issuedRequired: true, expiresRequired: true });
        expect(permitGroupValidator(group({ permit_type: 'eu_long_term' }))).toBeNull();
      });

      it('refuses an expiry before the issue date', () => {
        expect(permitGroupValidator(group({ issued_on: '2026-05-01', expires_on: '2026-04-01' }))).toEqual({ datesInverted: true });
        expect(permitGroupValidator(group({ issued_on: '2026-05-01', expires_on: '2027-05-01' }))).toBeNull();
      });

      it('needs the date of a requested renewal', () => {
        const valid = { issued_on: '2026-01-01', expires_on: '2027-01-01', renewal_requested: true };

        expect(permitGroupValidator(group(valid))).toEqual({ renewalDateRequired: true });
        expect(permitGroupValidator(group({ ...valid, renewal_requested_on: '2026-11-01' }))).toBeNull();
      });
    });
  });
});
