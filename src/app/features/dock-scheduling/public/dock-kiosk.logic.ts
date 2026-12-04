import { DockKioskCredential, DockKioskPpe } from '@core';

/** Steps of the kiosk wizard, in order. */
export const KIOSK_STEPS = ['scan', 'verify', 'safety', 'done'] as const;
export type KioskStep = (typeof KIOSK_STEPS)[number];

/** Milliseconds of inactivity after which an unfinished check-in is dropped for the next driver. */
export const KIOSK_IDLE_MS = 90_000;
/** Milliseconds the confirmation stays on the screen before the kiosk goes back to the first step. */
export const KIOSK_DONE_MS = 20_000;
/** How often the camera frame is searched for a QR code. */
export const KIOSK_SCAN_INTERVAL_MS = 350;

/** The six safety rules of the yard (D.Lgs. 81/08; SUVA in Switzerland), as dictionary keys. */
export const SAFETY_RULE_KEYS: readonly string[] = [1, 2, 3, 4, 5, 6].map(
  (n) => `DOCK_SCHEDULING.KIOSK.SAFETY_RULE_${n}`,
);

export interface PpeItem {
  field: keyof DockKioskPpe;
  key: string;
}

/** The protective equipment the driver confirms to wear. */
export const PPE_ITEMS: readonly PpeItem[] = [
  { field: 'hi_vis_vest', key: 'DOCK_SCHEDULING.KIOSK.PPE_HI_VIS' },
  { field: 'safety_shoes', key: 'DOCK_SCHEDULING.KIOSK.PPE_SHOES' },
  { field: 'helmet', key: 'DOCK_SCHEDULING.KIOSK.PPE_HELMET' },
];

/** Codes of the API refusals that have their own text (`DOCK_SCHEDULING.KIOSK.ERR.<code>`). */
export const KIOSK_ERROR_CODES = [
  'booking_not_found',
  'already_checked_in',
  'ppe_incomplete',
  'signature_required',
  'slot_unavailable',
  'link_expired',
] as const;

export function emptyPpe(): DockKioskPpe {
  return { hi_vis_vest: false, safety_shoes: false, helmet: false };
}

/** True when the driver confirmed every item. */
export function ppeComplete(ppe: DockKioskPpe): boolean {
  return ppe.hi_vis_vest && ppe.safety_shoes && ppe.helmet;
}

/** The check-in needs every item, the six rules read (implicitly by the confirmation) and a drawn signature. */
export function canCheckIn(ppe: DockKioskPpe, signature: string | null): boolean {
  return ppeComplete(ppe) && signature !== null && signature.startsWith('data:image/png');
}

/**
 * Text read by a barcode scanner or the camera. A QR code that carries the URL of the pass (`.../pass?code=ABC`) yields the code; anything else
 * is taken as it is, trimmed.
 */
export function extractQrCode(raw: string): string {
  const text = raw.trim();
  try {
    const url = new URL(text);
    const code = url.searchParams.get('code') ?? url.searchParams.get('qr');
    if (code) {
      return code.trim();
    }
  } catch {
    // not a URL: the text is the code
  }
  return text;
}

export interface ManualInput {
  code: string;
  reference: string;
  plate: string;
}

/** The credential the API accepts: the QR code, or the booking reference together with the plate; `null` when neither is complete. */
export function credentialFrom(input: ManualInput): DockKioskCredential | null {
  const code = extractQrCode(input.code);
  if (code !== '') {
    return { qr_code: code };
  }
  const reference = input.reference.trim();
  const plate = input.plate.replace(/[\s-]+/g, '').toUpperCase();
  return reference !== '' && plate !== '' ? { reference, plate } : null;
}

/** Dictionary key of the text for an API `code` (a generic text for an unknown code). */
export function errorKeyOf(code: string | null): string {
  return code !== null && (KIOSK_ERROR_CODES as readonly string[]).includes(code)
    ? `DOCK_SCHEDULING.KIOSK.ERR.${code}`
    : 'DOCK_SCHEDULING.KIOSK.ERR.generic';
}

/** True when the browser can read QR codes from the camera (BarcodeDetector and getUserMedia). */
export function cameraScanSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'BarcodeDetector' in window &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia
  );
}

/** Index of a step for `nz-steps`. */
export function stepIndex(step: KioskStep): number {
  return KIOSK_STEPS.indexOf(step);
}

/** True when the kiosk must go back to the scan step: an unfinished check-in left alone too long, or a confirmation shown long enough. */
export function idleExpired(step: KioskStep, idleMs: number): boolean {
  if (step === 'done') {
    return idleMs > KIOSK_DONE_MS;
  }
  return step !== 'scan' && idleMs > KIOSK_IDLE_MS;
}
