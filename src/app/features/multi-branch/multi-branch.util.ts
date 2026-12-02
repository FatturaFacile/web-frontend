import { HttpErrorResponse } from '@angular/common/http';
import {
  BranchPnlRow,
  CANTON_LANGUAGES,
  CompanyBranchPayload,
  GeoZones,
  IT_PROVINCES,
  WeightTier,
} from '@core';

/** Refusal of the API (RFC 7807 or a validation body) in the language of the request. */
export interface BranchProblem {
  code: string | null;
  detail: string | null;
  fields: string[];
  fieldErrors: Record<string, string>;
}

interface ProblemBody {
  code?: string;
  detail?: string;
  message?: string;
  errors?: Record<string, string[]>;
}

export function problemOf(error: unknown): BranchProblem {
  const body: ProblemBody | null =
    error instanceof HttpErrorResponse && error.error !== null && typeof error.error === 'object'
      ? (error.error as ProblemBody)
      : null;
  const entries = Object.entries(body?.errors ?? {});
  const text =
    [body?.detail, body?.message].find((value) => !!value?.trim()) ?? entries[0]?.[1]?.[0] ?? null;

  return {
    code: body?.code ?? null,
    detail: text,
    fields: entries.map(([field]) => field),
    fieldErrors: Object.fromEntries(entries.map(([field, messages]) => [field, messages[0] ?? ''])),
  };
}

export function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// --- Branch compliance fields (same rules as the backend strategies) ---

/** Languages a branch of a canton may use for its documents. */
export function cantonLanguages(canton: string | null | undefined): readonly string[] {
  return CANTON_LANGUAGES[(canton ?? '').toUpperCase()] ?? [];
}

/** BUR number (8 digits) or REE establishment number, with or without the CH prefix and separators. */
export function isBurReeNumber(value: string): boolean {
  return /^(?:CH)?\d{8,9}$/.test(value.replace(/[\s.-]/g, '').toUpperCase());
}

/** Swiss enterprise identification number, optionally followed by the VAT suffix. */
export function isZefixUid(value: string): boolean {
  return /^CHE-\d{3}\.\d{3}\.\d{3}(?: (?:MWST|TVA|IVA|HR|RC|RF))?$/.test(
    value.trim().toUpperCase(),
  );
}

/** QR-IBAN: CH / LI IBAN of 21 characters with a QR-IID of 30000 - 31999, valid check digits. */
export function isQrIban(value: string): boolean {
  const iban = value.replace(/\s+/g, '').toUpperCase();

  if (iban.length !== 21 || !/^(?:CH|LI)\d{2}[A-Z0-9]{17}$/.test(iban)) {
    return false;
  }
  const iid = Number(iban.slice(4, 9));
  if (!(iid >= 30000 && iid <= 31999)) {
    return false;
  }

  let remainder = 0;
  for (const char of iban.slice(4) + iban.slice(0, 4)) {
    const digits = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of digits) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}

/** Fields of a branch form that apply to the jurisdiction of the company. */
export function complianceFields(
  jurisdiction: 'IT' | 'CH',
): readonly (keyof CompanyBranchPayload)[] {
  return jurisdiction === 'CH'
    ? [
        'bur_ree_establishment_id',
        'zefix_branch_uid',
        'canton_code',
        'default_language',
        'qr_iban',
        'bank_account_id',
      ]
    : ['rea_office_province', 'rea_local_unit_number', 'separate_vat_activity_art36_id'];
}

/** Keeps only the fields of the jurisdiction and turns the empty strings into null. */
export function cleanBranchPayload(
  value: Record<string, unknown>,
  jurisdiction: 'IT' | 'CH',
): CompanyBranchPayload {
  const own = new Set<string>(complianceFields(jurisdiction));
  const foreign = (jurisdiction === 'CH' ? complianceFields('IT') : complianceFields('CH')).filter(
    (field) => !own.has(field) && field !== 'default_language',
  );
  const payload: Record<string, unknown> = {};

  for (const [key, raw] of Object.entries(value)) {
    if ((foreign as readonly string[]).includes(key)) {
      continue;
    }
    payload[key] = typeof raw === 'string' && raw.trim() === '' ? null : raw;
  }
  return payload as CompanyBranchPayload;
}

// --- Geographic price lists ---

export function splitCodes(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

export function emptyZones(): GeoZones {
  return { countries: [], cantons: [], regions: [], provinces: [], branch_ids: [] };
}

/** Weight tiers sorted ascending, the open tier (no limit) last. */
export function sortedTiers(tiers: readonly WeightTier[]): WeightTier[] {
  return [...tiers].sort(
    (a, b) => (a.up_to_kg ?? Number.MAX_VALUE) - (b.up_to_kg ?? Number.MAX_VALUE),
  );
}

/** Price after the signed regional markup / discount, as the backend computes it (4 decimals). */
export function adjustedPrice(base: number, markupPct: number): number {
  return Math.round(base * (1 + markupPct / 100) * 10000) / 10000;
}

// --- Art. 36 settlement and P&L ---

export function periodOptions(type: 'monthly' | 'quarterly'): number[] {
  return Array.from({ length: type === 'monthly' ? 12 : 4 }, (_, index) => index + 1);
}

/** Width (0-100) of the bar of a value against the largest absolute value of the series. */
export function barWidth(value: number, rows: readonly number[]): number {
  const max = Math.max(0, ...rows.map((row) => Math.abs(row)));
  return max === 0 ? 0 : Math.round((Math.abs(value) / max) * 100);
}

export function pnlRevenueSeries(rows: readonly BranchPnlRow[]): number[] {
  return rows.map((row) => row.revenue);
}

// --- Branch form validation (mirrors the backend compliance strategies) ---

export interface BranchIssue {
  field: string;
  code: string;
}

const isRegistered = (type: string): boolean =>
  type === 'Headquarters_SedeLegale' || type === 'RegisteredBranch_SuccursaleZEFIX_UnitaLocaleREA';

/** Registry issues of the branch form for the jurisdiction of the company; the keys of the codes are BRANCH.UI.err_<code>. */
export function branchIssues(
  value: Record<string, unknown>,
  jurisdiction: 'IT' | 'CH',
): BranchIssue[] {
  const text = (key: string): string => String(value[key] ?? '').trim();
  const type = text('branch_type');
  const issues: BranchIssue[] = [];

  if (jurisdiction === 'CH') {
    const canton = text('canton_code').toUpperCase();
    if (!CANTON_LANGUAGES[canton]) {
      issues.push({ field: 'canton_code', code: 'canton_invalid' });
    } else if (!cantonLanguages(canton).includes(text('default_language'))) {
      issues.push({ field: 'default_language', code: 'language_not_cantonal' });
    }
    if (
      text('bur_ree_establishment_id') === ''
        ? isRegistered(type)
        : !isBurReeNumber(text('bur_ree_establishment_id'))
    ) {
      issues.push({
        field: 'bur_ree_establishment_id',
        code: text('bur_ree_establishment_id') === '' ? 'bur_ree_required' : 'bur_ree_invalid',
      });
    }
    if (
      text('zefix_branch_uid') === ''
        ? type === 'RegisteredBranch_SuccursaleZEFIX_UnitaLocaleREA'
        : !isZefixUid(text('zefix_branch_uid'))
    ) {
      issues.push({
        field: 'zefix_branch_uid',
        code: text('zefix_branch_uid') === '' ? 'zefix_uid_required' : 'zefix_uid_invalid',
      });
    }
    if (text('qr_iban') !== '' && !isQrIban(text('qr_iban'))) {
      issues.push({ field: 'qr_iban', code: 'qr_iban_invalid' });
    }
    return issues;
  }

  const province = text('rea_office_province').toUpperCase();
  if (province === '' ? isRegistered(type) : !IT_PROVINCES.includes(province)) {
    issues.push({
      field: 'rea_office_province',
      code: province === '' ? 'rea_province_required' : 'rea_province_invalid',
    });
  }
  const unit = text('rea_local_unit_number');
  if (
    unit === ''
      ? type === 'RegisteredBranch_SuccursaleZEFIX_UnitaLocaleREA'
      : !/^\d{1,8}$/.test(unit)
  ) {
    issues.push({
      field: 'rea_local_unit_number',
      code: unit === '' ? 'rea_unit_required' : 'rea_unit_invalid',
    });
  }
  return issues;
}
