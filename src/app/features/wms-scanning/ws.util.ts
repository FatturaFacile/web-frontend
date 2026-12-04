import { HttpErrorResponse } from '@angular/common/http';
import {
  WsDriver,
  WsFeedback,
  WsSignal,
  WsSnapshotPickLine,
  WsSubmitResult,
  WsWorkflow,
} from '@core';

/** Result of an action of the screens: the text comes from the API (already in the language of the user) or from a key. */
export interface WsNotice {
  type: 'success' | 'error' | 'warning' | 'info';
  key: string;
  params?: Record<string, string | number>;
  text?: string;
}

/** The message the API sent with a refusal, if any. */
export function apiMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: unknown; detail?: unknown } | null;
  if (typeof body?.detail === 'string') {
    return body.detail;
  }
  return typeof body?.message === 'string' && body.message !== '' ? body.message : null;
}

export function failure(error: unknown, key = 'WMSSCAN.UI.error.unknown'): WsNotice {
  const text = apiMessage(error);
  return text === null ? { type: 'error', key } : { type: 'error', key, text };
}

export function success(key: string, params: Record<string, string | number> = {}): WsNotice {
  return { type: 'success', key, params };
}

/** Starts the download of a blob under a file name. */
export function saveBlob(blob: Blob, fileName: string, documentRef: Document = document): void {
  const url = URL.createObjectURL(blob);
  const anchor = documentRef.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}

// --- Network failures and refusals ---

/** A lost connection or a gateway that did not answer: the post is kept in the offline queue and sent later. */
export function isNetworkFailure(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504)
  );
}

/** The ledger entry a refused post carries in its 422 body (`data` of the envelope). */
export function submitFromError(error: unknown): WsSubmitResult | null {
  if (!(error instanceof HttpErrorResponse) || error.status !== 422) {
    return null;
  }
  const data = (error.error as { data?: unknown } | null)?.data;
  if (typeof data === 'object' && data !== null && 'client_event_uuid' in data) {
    return data as WsSubmitResult;
  }
  return null;
}

// --- Status banner ---

/** What the status banner shows: the text of the API when there is one, else the text of a dictionary key. */
export interface WsBanner {
  signal: WsSignal;
  text: string | null;
  key: string | null;
  params: Record<string, string | number>;
  code: string | null;
  next: string | null;
  at: number;
}

export function bannerFromFeedback(feedback: WsFeedback, now = Date.now()): WsBanner {
  return {
    signal: feedback.feedback_signal,
    text: feedback.message !== '' ? feedback.message : feedback.code,
    key: null,
    params: {},
    code: feedback.code,
    next: feedback.next_expected_scan,
    at: now,
  };
}

export function bannerFromKey(
  signal: WsSignal,
  key: string,
  params: Record<string, string | number> = {},
  text: string | null = null,
  now = Date.now(),
): WsBanner {
  return { signal, text, key, params, code: null, next: null, at: now };
}

/** The tone and vibration of a message the terminal makes up itself (offline, queued): the same cues the API sends. */
export const CLIENT_CUES: Record<WsSignal, Pick<WsFeedback, 'audio_cue' | 'haptic_pattern'>> = {
  success: { audio_cue: 'chime_high', haptic_pattern: [80] },
  warning: { audio_cue: 'beep_double', haptic_pattern: [150, 80, 150] },
  error: { audio_cue: 'buzz_low', haptic_pattern: [400, 120, 400, 120, 400] },
};

/** The icon repeats the signal for those who cannot rely on colour. */
export const SIGNAL_ICON: Record<WsSignal, string> = {
  success: 'fa-solid fa-circle-check',
  warning: 'fa-solid fa-triangle-exclamation',
  error: 'fa-solid fa-circle-xmark',
};

export const WORKFLOW_ICON: Record<WsWorkflow, string> = {
  lookup: 'fa-solid fa-magnifying-glass',
  receiving: 'fa-solid fa-truck-ramp-box',
  putaway: 'fa-solid fa-dolly',
  picking: 'fa-solid fa-hand-holding-box',
  packing: 'fa-solid fa-box-open',
  inventory_count: 'fa-solid fa-clipboard-list',
  transfer: 'fa-solid fa-right-left',
};

export const DRIVER_ICON: Record<WsDriver, string> = {
  zebra_datawedge: 'fa-solid fa-barcode',
  honeywell_mobility: 'fa-solid fa-mobile-screen',
  datalogic_sdk: 'fa-solid fa-qrcode',
  uhf_rfid_reader: 'fa-solid fa-tower-broadcast',
  mobile_camera: 'fa-solid fa-camera',
  keyboard_wedge: 'fa-solid fa-keyboard',
};

/** The tag colour of a signal on the supervisor tables (an icon and a text come with it). */
export function signalColor(signal: WsSignal | string): string {
  return signal === 'success' ? 'green' : signal === 'warning' ? 'orange' : 'red';
}

// --- Quantities ---

/** A quantity of the API (a string with decimals) as a number; anything else is 0. */
export function toNumber(value: string | number | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
}

/** A quantity without the trailing zeros of its decimals. */
export function formatQuantity(value: string | number | null | undefined): string {
  const number = toNumber(value);
  return Number.isInteger(number) ? String(number) : String(Number(number.toFixed(4)));
}

/** Adds a digit or the decimal point typed on the keypad to the text of the quantity. */
export function keypadPress(current: string, key: string): string {
  if (key === 'back') {
    return current.length <= 1 ? '' : current.slice(0, -1);
  }
  if (key === 'clear') {
    return '';
  }
  if (key === '.') {
    if (current.includes('.')) {
      return current;
    }
    return current === '' ? '0.' : `${current}.`;
  }
  if (!/^\d$/.test(key)) {
    return current;
  }
  if (current === '0') {
    return key;
  }
  return current.length >= 9 ? current : `${current}${key}`;
}

// --- Pick lines ---

/** Open pick lines in the order of the route: the pick list, then the stop sequence, then the bin. */
export function sortPickLines(lines: readonly WsSnapshotPickLine[]): WsSnapshotPickLine[] {
  return [...lines].sort((a, b) => {
    const list = (a.pick_list_number ?? a.pick_list_id).localeCompare(
      b.pick_list_number ?? b.pick_list_id,
    );
    if (list !== 0) {
      return list;
    }
    const sequence =
      (a.sequence ?? Number.MAX_SAFE_INTEGER) - (b.sequence ?? Number.MAX_SAFE_INTEGER);
    return sequence !== 0 ? sequence : (a.bin_code ?? '').localeCompare(b.bin_code ?? '');
  });
}

/** A pick line the operator typed by its id: the API reads the rest from the record. */
export function stubPickLine(pickLineId: string): WsSnapshotPickLine {
  return {
    pick_line_id: pickLineId.trim(),
    pick_list_id: '',
    pick_list_number: null,
    sequence: null,
    bin_id: '',
    bin_code: null,
    bin_barcode: null,
    stock_item_id: '',
    sku: null,
    lot_id: null,
    lot_number: null,
    quantity_to_pick: '0',
  };
}

// --- RFID tags ---

/** An EPC as hexadecimal (a 96 bit tag is 24 digits) or as a `urn:epc:` URI. */
const EPC_PATTERN = /^(?:[0-9a-fA-F]{16,64}|urn:epc:[\w:.\-]+)$/;

export interface ParsedEpcList {
  tags: string[];
  duplicates: number;
  invalid: string[];
}

/** Splits a pasted list of RFID tags (one per line, or separated by spaces, commas, semicolons) and drops the repeats. */
export function parseEpcList(text: string): ParsedEpcList {
  const seen = new Set<string>();
  const tags: string[] = [];
  const invalid: string[] = [];
  let duplicates = 0;

  for (const token of text.split(/[\s,;]+/).filter((part) => part !== '')) {
    if (!EPC_PATTERN.test(token)) {
      invalid.push(token);
      continue;
    }
    const key = token.toLowerCase();
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    seen.add(key);
    tags.push(token);
  }

  return { tags, duplicates, invalid };
}

/** Cuts a list into batches of at most `size` entries. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}

// --- Terminal settings ---

export interface WsTerminalSettings {
  deviceUid: string;
  warehouseId: string | null;
  workflow: WsWorkflow;
  registeredDeviceId: string | null;
}

export const TERMINAL_SETTINGS_KEY = 'ff.wms.scan.terminal';

/** A short unique id for a browser terminal (letters, digits and dashes: what the API accepts). */
export function generateDeviceUid(random: () => string = () => crypto.randomUUID()): string {
  return `web-${random().replace(/-/g, '').slice(0, 12)}`;
}

export function loadTerminalSettings(
  storage: Pick<Storage, 'getItem'> | null,
  random: () => string = () => crypto.randomUUID(),
): WsTerminalSettings {
  const fallback: WsTerminalSettings = {
    deviceUid: generateDeviceUid(random),
    warehouseId: null,
    workflow: 'lookup',
    registeredDeviceId: null,
  };
  try {
    const raw = storage?.getItem(TERMINAL_SETTINGS_KEY);
    if (!raw) {
      return fallback;
    }
    const stored = JSON.parse(raw) as Partial<WsTerminalSettings>;
    return {
      deviceUid:
        typeof stored.deviceUid === 'string' && /^[A-Za-z0-9._:-]+$/.test(stored.deviceUid)
          ? stored.deviceUid
          : fallback.deviceUid,
      warehouseId: typeof stored.warehouseId === 'string' ? stored.warehouseId : null,
      workflow: typeof stored.workflow === 'string' ? stored.workflow : 'lookup',
      registeredDeviceId:
        typeof stored.registeredDeviceId === 'string' ? stored.registeredDeviceId : null,
    };
  } catch {
    return fallback;
  }
}

export function saveTerminalSettings(
  storage: Pick<Storage, 'setItem'> | null,
  settings: WsTerminalSettings,
): void {
  try {
    storage?.setItem(TERMINAL_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // A full or blocked storage only costs the memory of the settings.
  }
}

// --- Devices ---

/** Seconds since the last heartbeat, or null when the device never sent one. */
export function heartbeatAgeSeconds(
  lastHeartbeatAt: string | null,
  now = Date.now(),
): number | null {
  if (!lastHeartbeatAt) {
    return null;
  }
  const time = Date.parse(lastHeartbeatAt);
  return Number.isNaN(time) ? null : Math.max(0, Math.round((now - time) / 1000));
}

export interface HeartbeatAge {
  unit: 'seconds' | 'minutes' | 'hours' | 'days';
  value: number;
}

/** The age of a heartbeat in the largest whole unit. */
export function describeAge(seconds: number): HeartbeatAge {
  if (seconds < 60) {
    return { unit: 'seconds', value: seconds };
  }
  if (seconds < 3600) {
    return { unit: 'minutes', value: Math.floor(seconds / 60) };
  }
  if (seconds < 86400) {
    return { unit: 'hours', value: Math.floor(seconds / 3600) };
  }
  return { unit: 'days', value: Math.floor(seconds / 86400) };
}

/** The settings of a profile that depend on the driver (the labels are `WMSSCAN.UI.prof.field.<name>`). */
export interface ProfileField {
  name: string;
  type: 'text' | 'number' | 'switch' | 'select';
  min?: number;
  max?: number;
  options?: readonly string[];
}

export const PROFILE_FIELDS: Record<WsDriver, readonly ProfileField[]> = {
  zebra_datawedge: [
    { name: 'action', type: 'text' },
    { name: 'category', type: 'text' },
    { name: 'intent_delivery', type: 'select', options: ['0', '1', '2'] },
    { name: 'scanner_selection', type: 'text' },
    { name: 'data_extra', type: 'text' },
  ],
  honeywell_mobility: [
    { name: 'action', type: 'text' },
    { name: 'category', type: 'text' },
    { name: 'data_extra', type: 'text' },
  ],
  datalogic_sdk: [
    { name: 'action', type: 'text' },
    { name: 'category', type: 'text' },
    { name: 'data_extra', type: 'text' },
  ],
  uhf_rfid_reader: [
    { name: 'antenna_power_dbm', type: 'number', min: 0, max: 33 },
    { name: 'session', type: 'select', options: ['S0', 'S1', 'S2', 'S3'] },
    { name: 'rssi_threshold_dbm', type: 'number', min: -100, max: 0 },
    { name: 'dedup_window_ms', type: 'number', min: 0, max: 60000 },
  ],
  mobile_camera: [
    { name: 'torch', type: 'switch' },
    { name: 'scan_interval_ms', type: 'number', min: 50, max: 5000 },
  ],
  keyboard_wedge: [],
};

/** Keeps only the settings the driver knows and drops the ones left empty; numbers and the intent delivery become numbers. */
export function cleanProfileConfig(
  driver: WsDriver,
  config: Record<string, unknown>,
): Record<string, unknown> {
  const fields = new Map(PROFILE_FIELDS[driver].map((field) => [field.name, field]));
  const cleaned: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(config)) {
    const field = fields.get(name);
    if (field === undefined || value === null || value === undefined || value === '') {
      continue;
    }
    cleaned[name] = field.type === 'number' || name === 'intent_delivery' ? Number(value) : value;
  }
  return cleaned;
}

/** A vibration pattern typed as "80, 120, 80" (milliseconds, vibrate / pause / vibrate...). */
export function parseVibration(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .map((part) => Number.parseInt(part, 10))
    .filter((value) => Number.isFinite(value) && value >= 10 && value <= 2000)
    .slice(0, 10);
}

export function formatVibration(pattern: readonly number[] | null | undefined): string {
  return (pattern ?? []).join(', ');
}

/** The text of a JSON payload as shown in the preview and copied or downloaded. */
export function prettyJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}
