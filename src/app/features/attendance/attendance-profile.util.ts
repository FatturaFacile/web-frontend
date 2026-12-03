import {
  AttendanceGeofenceSite,
  AttendanceGeofenceSitePayload,
  AttendanceJurisdiction,
  AttendanceProfile,
  AttendanceProfilePayload,
  AttendanceSecoRegime,
} from '@core';
import { hoursToMinutes, minutesToHours, waiverRequirementsMet } from './attendance.util';

/** The legal weekly maximum a Swiss employee can have: 45 h (industry, office staff) or 50 h (others), art. 9 ArG. */
export const SWISS_WEEKLY_LIMITS = [2700, 3000] as const;

/** The profile form: time values are typed in hours, the API wants minutes. */
export interface ProfileFormValue {
  jurisdiction: AttendanceJurisdiction;
  swissSecoRegime: AttendanceSecoRegime | null;
  individualWaiverSigned: boolean;
  annualGrossSalaryChf: number | null;
  weeklyHours: number;
  swissMaxWeeklyMinutes: number;
  isCrossBorderCommuter: boolean;
  teleworkMaxPercentage: number;
  mealVoucherEligible: boolean;
  mealVoucherMinHours: number;
  geofencingRequiredOnsite: boolean;
  allowRemoteSmartWorking: boolean;
  autoDeductMandatoryBreak: boolean;
  badgeIdentifier: string;
}

export function profileToForm(profile: AttendanceProfile): ProfileFormValue {
  return {
    jurisdiction: profile.jurisdiction,
    swissSecoRegime: profile.swiss_seco_regime,
    individualWaiverSigned: profile.individual_waiver_signed,
    annualGrossSalaryChf: profile.annual_gross_salary_chf,
    weeklyHours: minutesToHours(profile.weekly_contractual_minutes),
    swissMaxWeeklyMinutes: profile.swiss_max_weekly_legal_minutes,
    isCrossBorderCommuter: profile.is_cross_border_commuter,
    teleworkMaxPercentage: profile.telework_max_percentage,
    mealVoucherEligible: profile.meal_voucher_eligible,
    mealVoucherMinHours: minutesToHours(profile.meal_voucher_min_worked_minutes),
    geofencingRequiredOnsite: profile.geofencing_required_onsite,
    allowRemoteSmartWorking: profile.allow_remote_smart_working,
    autoDeductMandatoryBreak: profile.auto_deduct_mandatory_break,
    badgeIdentifier: profile.badge_identifier ?? '',
  };
}

/** The body of `PUT /profiles/{employeeId}`: the Swiss-only fields are cleared for an Italian employee. */
export function formToPayload(value: ProfileFormValue): AttendanceProfilePayload {
  const swiss = value.jurisdiction === 'CH';
  const badge = value.badgeIdentifier.trim();
  return {
    jurisdiction: value.jurisdiction,
    swiss_seco_regime: swiss ? value.swissSecoRegime : null,
    individual_waiver_signed: swiss ? value.individualWaiverSigned : false,
    annual_gross_salary_chf: swiss ? value.annualGrossSalaryChf : null,
    weekly_contractual_minutes: hoursToMinutes(value.weeklyHours),
    swiss_max_weekly_legal_minutes: value.swissMaxWeeklyMinutes,
    is_cross_border_commuter: value.isCrossBorderCommuter,
    telework_max_percentage: value.teleworkMaxPercentage,
    meal_voucher_eligible: value.mealVoucherEligible,
    meal_voucher_min_worked_minutes: hoursToMinutes(value.mealVoucherMinHours),
    geofencing_required_onsite: value.geofencingRequiredOnsite,
    allow_remote_smart_working: value.allowRemoteSmartWorking,
    auto_deduct_mandatory_break: value.autoDeductMandatoryBreak,
    badge_identifier: badge === '' ? null : badge,
  };
}

/** The waiver of art. 73a cannot be saved without more than CHF 120,000 and a signed individual waiver. */
export function waiverBlocked(value: ProfileFormValue): boolean {
  return (
    value.jurisdiction === 'CH' &&
    value.swissSecoRegime === 'waiver_art_73a' &&
    !waiverRequirementsMet(value.annualGrossSalaryChf, value.individualWaiverSigned)
  );
}

/** Hours of a week must fit what the API accepts (1 to 60 hours). */
export function weeklyHoursValid(hours: number): boolean {
  const minutes = hoursToMinutes(hours);
  return minutes >= 60 && minutes <= 3600;
}

/** The geofence site form. */
export interface SiteFormValue {
  name: string;
  code: string;
  address: string;
  countryCode: AttendanceJurisdiction;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  wifiSsids: string[];
  isActive: boolean;
}

export const DEFAULT_SITE_RADIUS_METERS = 150;

export function emptySiteForm(): SiteFormValue {
  return {
    name: '',
    code: '',
    address: '',
    countryCode: 'CH',
    latitude: null,
    longitude: null,
    radiusMeters: DEFAULT_SITE_RADIUS_METERS,
    wifiSsids: [],
    isActive: true,
  };
}

export function siteToForm(site: AttendanceGeofenceSite): SiteFormValue {
  return {
    name: site.name,
    code: site.code,
    address: site.address ?? '',
    countryCode: site.country_code,
    latitude: site.latitude,
    longitude: site.longitude,
    radiusMeters: site.radius_meters,
    wifiSsids: [...site.allowed_wifi_ssids],
    isActive: site.is_active,
  };
}

/** The body of a site; null while the position is incomplete. SSIDs are trimmed and deduplicated. */
export function formToSitePayload(value: SiteFormValue): AttendanceGeofenceSitePayload | null {
  if (value.latitude === null || value.longitude === null) {
    return null;
  }
  const address = value.address.trim();
  return {
    name: value.name.trim(),
    code: value.code.trim(),
    address: address === '' ? null : address,
    country_code: value.countryCode,
    latitude: value.latitude,
    longitude: value.longitude,
    radius_meters: value.radiusMeters,
    allowed_wifi_ssids: [...new Set(value.wifiSsids.map((ssid) => ssid.trim()).filter(Boolean))],
    is_active: value.isActive,
  };
}

/** The site code of the API: letters, digits, dot, underscore and hyphen. */
export const SITE_CODE_PATTERN = /^[A-Za-z0-9._-]+$/;
