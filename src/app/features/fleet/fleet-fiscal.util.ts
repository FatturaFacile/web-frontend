import {
  FLEET_CSV_FIELDS,
  FleetCsvField,
  FleetFiscalPreviewRequest,
  FleetFiscalVehicle,
  FleetLeaseCap,
  FleetLeaseCapStatus,
  FleetPayrollStatus,
  FleetPowertrain,
  FleetUsage,
} from '@core';

/** Colour of the powertrain badge. */
export const POWERTRAIN_COLORS: Readonly<Record<FleetPowertrain, string>> = {
  bev: 'green',
  phev: 'blue',
  ice: 'default',
};

export const PAYROLL_STATUS_COLORS: Readonly<Record<FleetPayrollStatus, string>> = {
  pending: 'default',
  ready: 'blue',
  synced: 'green',
  blocked: 'red',
  not_applicable: 'default',
};

export const LEASE_CAP_COLORS: Readonly<Record<FleetLeaseCapStatus, string>> = {
  ok: 'green',
  warning: 'gold',
  projected_overrun: 'orange',
  exceeded: 'red',
};

/** Colour of the stage of an upcoming deadline (60, 30, 7 days, overdue). */
export const DEADLINE_STAGE_COLORS: Readonly<Record<string, string>> = {
  '60': 'blue',
  '30': 'gold',
  '7': 'orange',
  overdue: 'red',
};

/** Share of the lease limit already driven (0-100, capped), for the progress bar. */
export function leaseDrivenPercent(cap: FleetLeaseCap | null | undefined): number {
  if (!cap || cap.limit_km <= 0) {
    return 0;
  }

  return Math.min(100, Math.round((cap.driven_km / cap.limit_km) * 100));
}

/** Share of the lease limit the vehicle is projected to reach at the end of the contract (0-100, capped). */
export function leaseProjectedPercent(cap: FleetLeaseCap | null | undefined): number {
  if (!cap || cap.limit_km <= 0) {
    return 0;
  }

  return Math.min(100, Math.round((cap.projected_end_mileage_km / cap.limit_km) * 100));
}

/** The status of the progress bar: an exceeded or projected overrun shows as an exception, a warning as active. */
export function leaseProgressStatus(
  cap: FleetLeaseCap | null | undefined,
): 'success' | 'exception' | 'active' | 'normal' {
  switch (cap?.status) {
    case 'exceeded':
    case 'projected_overrun':
      return 'exception';
    case 'warning':
      return 'active';
    default:
      return 'normal';
  }
}

/** The current driver of a vehicle: the employee, or the label of an external driver. */
export function driverName(vehicle: Pick<FleetFiscalVehicle, 'current_assignment'>): string | null {
  const assignment = vehicle.current_assignment;
  return assignment?.employee?.full_name ?? assignment?.driver_label ?? null;
}

/** The current month as YYYY-MM in the browser time zone. */
export function currentPeriod(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** YYYY-MM of a date picked in a month picker. */
export function periodOf(date: Date | null): string {
  return date ? currentPeriod(date) : currentPeriod();
}

/** The form of the vehicle as the body of the live fiscal preview; the Italian CO2 and ACI figures only count for Italy. */
export function previewRequestOf(value: {
  fiscal_jurisdiction: FleetFiscalPreviewRequest['fiscal_jurisdiction'];
  powertrain_type: FleetPowertrain;
  usage_classification: FleetUsage;
  acquisition_type?: FleetFiscalPreviewRequest['acquisition_type'];
  make?: string | null;
  model?: string | null;
  co2_emissions_g_per_km?: number | null;
  aci_annual_tariff_per_km?: number | string | null;
  purchase_or_catalog_price_gross?: number | string | null;
  purchase_price_net_vat?: number | string | null;
  assignment_date?: string | null;
  registration_date?: string | null;
  employee_monthly_withholding_gross?: number | string | null;
}): FleetFiscalPreviewRequest {
  const decimal = (field: number | string | null | undefined): string | null =>
    field === null || field === undefined || field === '' ? null : String(field);
  const text = (field: string | null | undefined): string | null =>
    field && field.trim() !== '' ? field.trim() : null;

  return {
    fiscal_jurisdiction: value.fiscal_jurisdiction,
    powertrain_type: value.powertrain_type,
    usage_classification: value.usage_classification,
    acquisition_type: value.acquisition_type,
    make: text(value.make),
    model: text(value.model),
    co2_emissions_g_per_km: value.co2_emissions_g_per_km ?? null,
    aci_annual_tariff_per_km: decimal(value.aci_annual_tariff_per_km),
    purchase_or_catalog_price_gross: decimal(value.purchase_or_catalog_price_gross),
    purchase_price_net_vat: decimal(value.purchase_price_net_vat),
    assignment_date: text(value.assignment_date),
    registration_date: text(value.registration_date),
    employee_monthly_withholding_gross: decimal(value.employee_monthly_withholding_gross) ?? '0',
  };
}

/** Header names (normalized: lowercase letters and digits) the providers use for each canonical column; the API detects them the same way. */
export const CSV_ALIASES: Readonly<Record<FleetCsvField, readonly string[]>> = {
  date: [
    'data',
    'date',
    'datum',
    'datarifornimento',
    'datatransazione',
    'transactiondate',
    'datadocumento',
    'dataoperazione',
    'datauscita',
    'belegdatum',
    'buchungsdatum',
    'datetime',
    'dataora',
  ],
  plate: [
    'targa',
    'plate',
    'licenseplate',
    'platenumber',
    'kennzeichen',
    'numerotarga',
    'targaveicolo',
    'fahrzeugkennzeichen',
    'immatriculation',
  ],
  product: [
    'prodotto',
    'product',
    'carburante',
    'fueltype',
    'produkt',
    'descrizioneprodotto',
    'articolo',
    'tipoprodotto',
    'kraftstoff',
  ],
  quantity: [
    'quantita',
    'quantity',
    'litri',
    'liters',
    'litres',
    'menge',
    'volume',
    'kwh',
    'qta',
    'liter',
  ],
  net: [
    'imponibile',
    'netto',
    'importonetto',
    'netamount',
    'nettobetrag',
    'importoimponibile',
    'net',
  ],
  vat: ['iva', 'importoiva', 'vat', 'mwst', 'vatamount', 'mehrwertsteuer', 'mwstbetrag'],
  gross: [
    'importo',
    'totale',
    'importototale',
    'lordo',
    'gross',
    'bruttobetrag',
    'totalamount',
    'amount',
    'betrag',
    'importolordo',
    'brutto',
    'total',
  ],
  odometer: [
    'km',
    'chilometri',
    'chilometraggio',
    'odometer',
    'kilometerstand',
    'contachilometri',
    'mileage',
  ],
  reference: [
    'numerotransazione',
    'transactionid',
    'idtransazione',
    'riferimento',
    'reference',
    'belegnummer',
    'numerodocumento',
    'scontrino',
    'codicetransazione',
    'receipt',
    'ricevuta',
  ],
  station: [
    'localita',
    'stazione',
    'station',
    'impianto',
    'puntovendita',
    'tankstelle',
    'ort',
    'casello',
    'tratta',
    'caselloentrata',
    'casellouscita',
    'location',
    'luogo',
  ],
  currency: ['valuta', 'currency', 'waehrung', 'wahrung', 'devise'],
};

/** Letters and digits of a header, lowercase and without accents. */
export function normalizeHeader(header: string): string {
  return header
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** The delimiter of a CSV (the one that appears most in its first line) and its headers. */
export function readCsvHeaders(text: string): { delimiter: string; headers: string[] } {
  const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? '';
  let delimiter = ';';
  let best = -1;
  for (const candidate of [';', ',', '\t', '|']) {
    const count = firstLine.split(candidate).length - 1;
    if (count > best) {
      best = count;
      delimiter = candidate;
    }
  }

  return {
    delimiter,
    headers: firstLine.split(delimiter).map((header) => header.trim().replace(/^"|"$/g, '')),
  };
}

/** The header the provider names of each canonical column, as the first step of the mapping (the user can change each one). */
export function autoMapColumns(headers: readonly string[]): Partial<Record<FleetCsvField, string>> {
  const normalized = headers.map(normalizeHeader);
  const mapping: Partial<Record<FleetCsvField, string>> = {};
  const used = new Set<number>();

  for (const field of FLEET_CSV_FIELDS) {
    for (const alias of CSV_ALIASES[field]) {
      const index = normalized.indexOf(alias);
      if (index >= 0 && !used.has(index)) {
        mapping[field] = headers[index];
        used.add(index);
        break;
      }
    }
  }

  return mapping;
}

/** Columns the API needs in every file: the date, the plate and an amount. */
export function missingRequiredColumns(
  mapping: Partial<Record<FleetCsvField, string>>,
): FleetCsvField[] {
  const missing: FleetCsvField[] = [];
  if (!mapping.date) {
    missing.push('date');
  }
  if (!mapping.plate) {
    missing.push('plate');
  }
  if (!mapping.gross && !mapping.net) {
    missing.push('gross');
  }

  return missing;
}

/** A datetime-local input value (YYYY-MM-DDTHH:mm) as the API datetime (YYYY-MM-DD HH:mm:ss). */
export function apiDatetime(value: string): string {
  return `${value.replace('T', ' ')}${value.length === 16 ? ':00' : ''}`;
}

/** The API datetime (ISO 8601) as the value of a datetime-local input. */
export function localDatetimeInput(iso: string): string {
  return iso.slice(0, 16);
}

/** Days of a month as YYYY-MM-DD, for the booking calendar. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
