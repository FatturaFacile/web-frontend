import { describe, expect, it } from 'vitest';
import {
  emptySiteForm,
  formToPayload,
  formToSitePayload,
  profileToForm,
  SITE_CODE_PATTERN,
  siteToForm,
  waiverBlocked,
  weeklyHoursValid,
} from './attendance-profile.util';
import { profile, site } from './attendance.testing';

describe('profile form', () => {
  it('shows the times in hours', () => {
    const form = profileToForm(
      profile({ weekly_contractual_minutes: 2460, meal_voucher_min_worked_minutes: 330 }),
    );

    expect(form.weeklyHours).toBe(41);
    expect(form.mealVoucherMinHours).toBe(5.5);
    expect(form.badgeIdentifier).toBe('');
  });

  it('converts the hours back to the minutes the API wants', () => {
    const payload = formToPayload({
      ...profileToForm(profile()),
      weeklyHours: 42.5,
      mealVoucherMinHours: 5,
      badgeIdentifier: '  B-100 ',
    });

    expect(payload.weekly_contractual_minutes).toBe(2550);
    expect(payload.meal_voucher_min_worked_minutes).toBe(300);
    expect(payload.badge_identifier).toBe('B-100');
    expect(payload.swiss_max_weekly_legal_minutes).toBe(2700);
  });

  it('clears the Swiss-only fields of an Italian employee and an empty badge', () => {
    const payload = formToPayload({
      ...profileToForm(
        profile({ individual_waiver_signed: true, annual_gross_salary_chf: 150_000 }),
      ),
      jurisdiction: 'IT',
      swissSecoRegime: 'waiver_art_73a',
      badgeIdentifier: '   ',
    });

    expect(payload.jurisdiction).toBe('IT');
    expect(payload.swiss_seco_regime).toBeNull();
    expect(payload.individual_waiver_signed).toBe(false);
    expect(payload.annual_gross_salary_chf).toBeNull();
    expect(payload.badge_identifier).toBeNull();
  });

  it('blocks the waiver of art. 73a without more than CHF 120,000 and a signed waiver', () => {
    const base = { ...profileToForm(profile()), swissSecoRegime: 'waiver_art_73a' as const };

    expect(
      waiverBlocked({ ...base, annualGrossSalaryChf: 100_000, individualWaiverSigned: true }),
    ).toBe(true);
    expect(
      waiverBlocked({ ...base, annualGrossSalaryChf: 150_000, individualWaiverSigned: false }),
    ).toBe(true);
    expect(
      waiverBlocked({ ...base, annualGrossSalaryChf: 150_000, individualWaiverSigned: true }),
    ).toBe(false);
    expect(
      waiverBlocked({ ...base, swissSecoRegime: 'simplified_art_73b', annualGrossSalaryChf: 1 }),
    ).toBe(false);
    expect(waiverBlocked({ ...base, jurisdiction: 'IT', annualGrossSalaryChf: null })).toBe(false);
  });

  it('accepts a week of 1 to 60 hours', () => {
    expect(weeklyHoursValid(0.5)).toBe(false);
    expect(weeklyHoursValid(1)).toBe(true);
    expect(weeklyHoursValid(60)).toBe(true);
    expect(weeklyHoursValid(61)).toBe(false);
  });
});

describe('site form', () => {
  it('starts with a radius of 150 metres and an active site', () => {
    expect(emptySiteForm()).toMatchObject({ radiusMeters: 150, isActive: true, countryCode: 'CH' });
  });

  it('is incomplete without a position', () => {
    expect(formToSitePayload(emptySiteForm())).toBeNull();
  });

  it('builds the payload with trimmed, distinct Wi-Fi names and no empty address', () => {
    const payload = formToSitePayload({
      ...siteToForm(site()),
      name: ' HQ ',
      address: '  ',
      wifiSsids: ['office', ' office ', '', 'guest'],
    });

    expect(payload).toMatchObject({
      name: 'HQ',
      address: null,
      allowed_wifi_ssids: ['office', 'guest'],
      latitude: 46.0037,
    });
  });

  it('accepts the characters of the API for a site code', () => {
    expect(SITE_CODE_PATTERN.test('LUG-1.a_b')).toBe(true);
    expect(SITE_CODE_PATTERN.test('LUG 1')).toBe(false);
    expect(SITE_CODE_PATTERN.test('')).toBe(false);
  });
});
