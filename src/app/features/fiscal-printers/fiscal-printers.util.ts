import {
  FP_TERMINAL_STATUS_FINAL,
  FP_VAT_DEPARTMENT_KEYS,
  FpClosureStatus,
  FpCountry,
  FpDevice,
  FpDevicePayload,
  FpDeviceStatus,
  FpDriverConfig,
  FpDriverProtocol,
  FpPaymentTerminalConfig,
  FpReceipt,
  FpTerminalStatus,
  FpTransmissionStatus,
} from '@core';

export const FISCAL_PRINTERS_MODULE = 'fiscal_printers';

/** Default Italian RT department number of every VAT rate / nature, the same the API applies. */
export const FP_DEFAULT_DEPARTMENTS: Readonly<Record<string, number>> = {
  '22': 1,
  '10': 2,
  '5': 3,
  '4': 4,
  N1: 5,
  N2: 6,
  N3: 7,
  N4: 8,
  N5: 9,
  N6: 10,
};

/** Driver protocols a country can use (Italian RT printers and the AdE cloud, Swiss ESC/POS). */
export const FP_DRIVERS_BY_COUNTRY: Readonly<Record<FpCountry, readonly FpDriverProtocol[]>> = {
  IT: ['EpsonFiscalXml', 'CustomProtocol', 'RchProtocol', 'AdeCloudDocumentoCommerciale'],
  CH: ['SwissEscPos'],
};

export const FP_ROUNDING_STEP_CENTS = 5;

const LOTTERY_PATTERN = /^[A-Z0-9]{8}$/;
const UID_PATTERN = /^CHE-(\d{3})\.(\d{3})\.(\d{3})(?: (?:MWST|TVA|IVA))?$/;
const UID_WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4];
const TAX_ID_PATTERN = /^(?:[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]|\d{11})$/;

export const toCents = (value: number | string | null | undefined): number =>
  Math.round(Number(value ?? 0) * 100);

export const fromCents = (cents: number): string => (cents / 100).toFixed(2);

/** Swiss 5-Rappen rounding of an amount in cents (half up): `intdiv(cents + 2, 5) * 5`, symmetric for negatives. */
export function roundToFiveRappen(cents: number): number {
  const sign = cents < 0 ? -1 : 1;

  return (
    sign * (Math.floor((Math.abs(cents) + 2) / FP_ROUNDING_STEP_CENTS) * FP_ROUNDING_STEP_CENTS)
  );
}

export interface FpRoundingResult {
  totalCents: number;
  cashCents: number;
  roundedCashCents: number;
  electronicCents: number;
  deltaCents: number;
}

/** The 5-Rappen rounding touches the cash portion only: card, TWINT and other electronic amounts stay exact to 0.01. */
export function swissRounding(totalCents: number, cashCents: number): FpRoundingResult {
  const cash = Math.min(Math.max(cashCents, 0), Math.max(totalCents, 0));
  const rounded = roundToFiveRappen(cash);

  return {
    totalCents,
    cashCents: cash,
    roundedCashCents: rounded,
    electronicCents: totalCents - cash,
    deltaCents: rounded - cash,
  };
}

export function formatDelta(deltaCents: number): string {
  return `${deltaCents > 0 ? '+' : ''}${(deltaCents / 100).toFixed(2)}`;
}

/** Scanner and paste input: upper case, only letters and digits, at most eight characters. */
export function normalizeLotteryCode(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function isValidLotteryCode(value: string): boolean {
  return LOTTERY_PATTERN.test(value);
}

export function isValidTaxId(value: string): boolean {
  return TAX_ID_PATTERN.test(value.toUpperCase());
}

/** The check digit of a UID: weights 5,4,3,2,7,6,5,4; `11 - sum % 11` with 11 giving 0 and 10 being invalid. */
export function isValidUidMwst(value: string): boolean {
  const match = UID_PATTERN.exec(value.trim().toUpperCase());

  if (match === null) {
    return false;
  }

  const digits = `${match[1]}${match[2]}${match[3]}`.split('').map(Number);
  const sum = UID_WEIGHTS.reduce((total, weight, index) => total + weight * digits[index], 0);
  const check = 11 - (sum % 11);

  return check !== 10 && (check === 11 ? 0 : check) === digits[8];
}

export function formatUidMwst(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 9);

  if (digits === '') {
    return '';
  }

  const parts = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 9)].filter(
    (part) => part !== '',
  );

  return `CHE-${parts.join('.')}${digits.length === 9 ? ' MWST' : ''}`;
}

export function deviceStatusColor(status: FpDeviceStatus): string {
  switch (status) {
    case 'Online':
      return 'green';
    case 'Offline':
      return 'default';
    case 'PaperOut':
    case 'FiscalMemoryNearFull':
      return 'orange';
    case 'ZClosureRequired':
      return 'gold';
    default:
      return 'red';
  }
}

export function closureStatusColor(status: FpClosureStatus): string {
  switch (status) {
    case 'Accepted':
      return 'green';
    case 'Transmitted':
      return 'blue';
    case 'Rejected':
      return 'red';
    default:
      return 'gold';
  }
}

export function transmissionStatusColor(status: FpTransmissionStatus): string {
  switch (status) {
    case 'Sent':
      return 'green';
    case 'Simulated':
      return 'purple';
    case 'Failed':
      return 'red';
    default:
      return 'gold';
  }
}

export function terminalStatusColor(status: FpTerminalStatus): string {
  switch (status) {
    case 'Approved':
      return 'green';
    case 'Declined':
    case 'Error':
      return 'red';
    case 'Cancelled':
    case 'Timeout':
      return 'orange';
    default:
      return 'processing';
  }
}

export function isFinalTerminalStatus(status: FpTerminalStatus): boolean {
  return FP_TERMINAL_STATUS_FINAL.includes(status);
}

/** Flat form value of the device drawer; text inputs stay strings and are converted by {@link devicePayloadOf}. */
export interface FpDeviceFormValue {
  name: string;
  country_code: FpCountry;
  driver_protocol: FpDriverProtocol;
  store_warehouse_id: string;
  pos_terminal_id: string;
  matricola_rt: string;
  ip_address_or_serial_port: string;
  port: number | null;
  timeout_ms: number;
  uid_mwst: string;
  mapping: Record<string, number>;
  terminal_provider: string;
  terminal_id: string;
  terminal_host: string;
  terminal_port: number | null;
  merchant_id: string;
  ade_base_url: string;
  ade_client_id: string;
  ade_client_secret: string;
  webhook_secret: string;
}

export function blankDeviceForm(country: FpCountry = 'IT'): FpDeviceFormValue {
  return {
    name: '',
    country_code: country,
    driver_protocol: FP_DRIVERS_BY_COUNTRY[country][0],
    store_warehouse_id: '',
    pos_terminal_id: '',
    matricola_rt: '',
    ip_address_or_serial_port: '',
    port: country === 'IT' ? 80 : 9100,
    timeout_ms: 5000,
    uid_mwst: '',
    mapping: { ...FP_DEFAULT_DEPARTMENTS },
    terminal_provider: '',
    terminal_id: '',
    terminal_host: '',
    terminal_port: null,
    merchant_id: '',
    ade_base_url: '',
    ade_client_id: '',
    ade_client_secret: '',
    webhook_secret: '',
  };
}

export function deviceFormOf(device: FpDevice): FpDeviceFormValue {
  const terminal = device.payment_terminal_config;

  return {
    name: device.name,
    country_code: device.country_code,
    driver_protocol: device.driver_protocol,
    store_warehouse_id: device.store_warehouse_id ?? '',
    pos_terminal_id: device.pos_terminal_id ?? '',
    matricola_rt: device.matricola_rt ?? '',
    ip_address_or_serial_port: device.ip_address_or_serial_port,
    port: device.port,
    timeout_ms: device.timeout_ms,
    uid_mwst: device.uid_mwst ?? '',
    mapping: { ...FP_DEFAULT_DEPARTMENTS, ...device.vat_department_mapping },
    terminal_provider: terminal?.provider ?? '',
    terminal_id: terminal?.terminal_id ?? '',
    terminal_host: terminal?.host ?? '',
    terminal_port: terminal?.port ?? null,
    merchant_id: terminal?.merchant_id ?? '',
    ade_base_url: '',
    ade_client_id: '',
    ade_client_secret: '',
    webhook_secret: '',
  };
}

const blankToNull = (value: string): string | null => (value.trim() === '' ? null : value.trim());

export function devicePayloadOf(form: FpDeviceFormValue): FpDevicePayload {
  const italian = form.country_code === 'IT';
  const terminal: FpPaymentTerminalConfig | null =
    form.terminal_provider === ''
      ? null
      : {
          provider: form.terminal_provider as FpPaymentTerminalConfig['provider'],
          terminal_id: blankToNull(form.terminal_id),
          host: blankToNull(form.terminal_host),
          port: form.terminal_port,
          merchant_id: blankToNull(form.merchant_id),
        };
  const driverConfig: FpDriverConfig = {};

  if (form.ade_base_url.trim() !== '') {
    driverConfig.ade_base_url = form.ade_base_url.trim();
  }
  if (form.ade_client_id.trim() !== '') {
    driverConfig.ade_client_id = form.ade_client_id.trim();
  }
  if (form.ade_client_secret !== '') {
    driverConfig.ade_client_secret = form.ade_client_secret;
  }
  if (form.webhook_secret !== '') {
    driverConfig.webhook_secret = form.webhook_secret;
  }

  return {
    name: form.name.trim(),
    country_code: form.country_code,
    driver_protocol: form.driver_protocol,
    store_warehouse_id: blankToNull(form.store_warehouse_id),
    pos_terminal_id: blankToNull(form.pos_terminal_id),
    matricola_rt: italian ? blankToNull(form.matricola_rt) : null,
    ip_address_or_serial_port: form.ip_address_or_serial_port.trim(),
    port: form.port,
    timeout_ms: form.timeout_ms,
    uid_mwst: italian ? null : blankToNull(formatUidMwst(form.uid_mwst) || form.uid_mwst),
    vat_department_mapping: italian
      ? Object.fromEntries(FP_VAT_DEPARTMENT_KEYS.map((key) => [key, form.mapping[key]]))
      : {},
    payment_terminal_config: terminal,
    driver_config: Object.keys(driverConfig).length > 0 ? driverConfig : null,
  };
}

/** Validation messages are translation keys, empty when the form can be saved. */
export function deviceFormErrors(form: FpDeviceFormValue): string[] {
  const errors: string[] = [];

  if (form.name.trim() === '') {
    errors.push('FISCAL_PRINTERS.ERR.name_required');
  }
  if (form.ip_address_or_serial_port.trim() === '') {
    errors.push('FISCAL_PRINTERS.ERR.address_required');
  }
  if (form.country_code === 'IT' && form.driver_protocol !== 'AdeCloudDocumentoCommerciale') {
    if (form.matricola_rt.trim() === '') {
      errors.push('FISCAL_PRINTERS.ERR.matricola_required');
    }
  }
  if (form.country_code === 'CH' && !isValidUidMwst(form.uid_mwst)) {
    errors.push('FISCAL_PRINTERS.ERR.uid_invalid');
  }
  if (form.country_code === 'IT') {
    const departments = FP_VAT_DEPARTMENT_KEYS.map((key) => Number(form.mapping[key]));
    const valid = departments.every(
      (value) => Number.isInteger(value) && value >= 1 && value <= 99,
    );

    if (!valid || new Set(departments).size !== departments.length) {
      errors.push('FISCAL_PRINTERS.ERR.mapping_invalid');
    }
  }
  if (form.terminal_provider !== '' && form.terminal_provider !== 'TwintQr') {
    if (form.terminal_id.trim() === '' && form.terminal_host.trim() === '') {
      errors.push('FISCAL_PRINTERS.ERR.terminal_incomplete');
    }
  }

  return errors;
}

/** The reference of an original receipt a void or return must carry, in the order the RT expects it. */
export interface FpOriginalReference {
  matricola: string;
  date: string;
  zNumber: string;
  receiptNumber: string;
}

export function originalReferenceOf(
  receipt: FpReceipt,
  device: FpDevice | null,
): FpOriginalReference {
  return {
    matricola: device?.matricola_rt ?? receipt.original_matricola_rt ?? '',
    date: (receipt.emitted_at ?? '').slice(0, 10),
    zNumber: String(receipt.z_closure_number ?? ''),
    receiptNumber: String(receipt.receipt_progressive_number ?? ''),
  };
}

/** Saves a text/blob as a download through a temporary link. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');

  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
