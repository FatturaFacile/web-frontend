import {
  EsgFootprint,
  EsgFootprintDelta,
  EsgLibraryDatabase,
  EsgPeriodStatus,
  EsgReportFormat,
  EsgScope2Basis,
  EsgStandard,
} from '@core';

/** Translation keys (seeded by the API) of the regulatory standards. */
export const ESG_STANDARD_KEYS: Readonly<Record<EsgStandard, string>> = {
  EFRAG_VSME: 'ESG_COCKPIT.STANDARD_EFRAG_VSME',
  EU_CSRD_ESRS: 'ESG_COCKPIT.STANDARD_EU_CSRD_ESRS',
  CH_CO_964a_TCFD: 'ESG_COCKPIT.STANDARD_CH_CO_964A_TCFD',
};

export const ESG_FORMAT_KEYS: Readonly<Record<EsgReportFormat, string>> = {
  PDF: 'ESG_COCKPIT.FORMAT_PDF',
  XBRL: 'ESG_COCKPIT.FORMAT_XBRL',
  JSON_AUDIT: 'ESG_COCKPIT.FORMAT_JSON_AUDIT',
};

export const ESG_DATABASE_KEYS: Readonly<Record<EsgLibraryDatabase, string>> = {
  BAFU_FOEN_CH: 'ESG_COCKPIT.DATABASE_BAFU_FOEN_CH',
  ISPRA_IT: 'ESG_COCKPIT.DATABASE_ISPRA_IT',
  DEFRA: 'ESG_COCKPIT.DATABASE_DEFRA',
  Ecoinvent: 'ESG_COCKPIT.DATABASE_ECOINVENT',
};

export const ESG_STATUS_KEYS: Readonly<Record<EsgPeriodStatus, string>> = {
  open: 'ESG_COCKPIT.STATUS_OPEN',
  verified: 'ESG_COCKPIT.STATUS_VERIFIED',
  published: 'ESG_COCKPIT.STATUS_PUBLISHED',
  closed: 'ESG_COCKPIT.STATUS_CLOSED',
};

const STATUS_COLORS: Readonly<Record<EsgPeriodStatus, string>> = {
  open: 'blue',
  verified: 'orange',
  published: 'green',
  closed: 'default',
};

export function statusColor(status: EsgPeriodStatus): string {
  return STATUS_COLORS[status];
}

/** A period whose figures can still change (automatic calculation, manual entries, imports). */
export function isEditablePeriod(status: EsgPeriodStatus | undefined): boolean {
  return status === 'open';
}

export function toNumber(value: string | null | undefined): number {
  return Number(value ?? 0) || 0;
}

/** Scope 2 in tCO2e for the selected basis (location-based grid average or market-based supplier mix). */
export function scope2Tonnes(footprint: EsgFootprint, basis: EsgScope2Basis): number {
  return toNumber(basis === 'market' ? footprint.totals.scope_2_market_tco2e : footprint.totals.scope_2_location_tco2e);
}

/** Total tCO2e of the footprint with Scope 2 on the selected basis. */
export function totalTonnes(footprint: EsgFootprint, basis: EsgScope2Basis): number {
  return toNumber(footprint.totals.scope_1_tco2e) + scope2Tonnes(footprint, basis) + toNumber(footprint.totals.scope_3_tco2e);
}

/** Share of a part in the total in percent, 0 for an empty total. */
export function sharePercent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 10000) / 100 : 0;
}

/** "+12.50%" or "-3.00%", the tonne change when the previous period had no emissions to compare with. */
export function deltaText(delta: EsgFootprintDelta): string {
  const sign = toNumber(delta.absolute_kg) > 0 ? '+' : '';
  return delta.percent !== null ? `${sign}${delta.percent}%` : `${sign}${(toNumber(delta.absolute_kg) / 1000).toFixed(2)} t`;
}

export function isIncrease(delta: EsgFootprintDelta): boolean {
  return toNumber(delta.absolute_kg) > 0;
}

/** Hands a downloaded file to the browser. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** Today as Y-m-d in the browser time zone. */
export function todayIsoDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
