import {
  ARUBA_DOWNLOAD_TYPES,
  ArubaAsyncError,
  ArubaInvoiceStatus,
  ArubaNotificationType,
  ArubaPreflightProblem,
  ArubaTransmission,
} from '@core';

/** Modules of the API that guard the Aruba screens: the settings need the system module, the rest the invoicing one. */
export const ARUBA_MODULE = 'invoicing';
export const ARUBA_SETTINGS_MODULE = 'system';

/** Colour of the status tag (NG-ZORRO presets) for every invoice state of Aruba. */
export const ARUBA_STATUS_COLORS: Record<ArubaInvoiceStatus, string> = {
  processing: 'processing',
  processing_error: 'error',
  sent: 'blue',
  rejected: 'error',
  not_delivered: 'warning',
  undeliverable_address: 'warning',
  delivered: 'success',
  accepted: 'success',
  refused: 'error',
  deadline_expired: 'cyan',
  received: 'geekblue',
};

export function arubaStatusColor(status: string): string {
  return ARUBA_STATUS_COLORS[status as ArubaInvoiceStatus] ?? 'default';
}

/** Whether the status label has a translation (a state of Aruba the application does not know falls back to `processing`). */
export function arubaKnownStatus(status: string): ArubaInvoiceStatus {
  return (status in ARUBA_STATUS_COLORS ? status : 'processing') as ArubaInvoiceStatus;
}

/** The invoice has reached a state where a notification is still expected. */
export function arubaIsPending(row: Pick<ArubaTransmission, 'is_final' | 'direction'>): boolean {
  return row.direction === 'out' && !row.is_final;
}

/** The error of the asynchronous checks of the SDI, whatever the names Aruba used for the fields. */
export function arubaErrorOf(error: ArubaAsyncError): { code: string; description: string } {
  return {
    code: error.code ?? error.errorCode ?? '',
    description: error.description ?? error.errorDescription ?? '',
  };
}

/** Translation key of an error code of Aruba: the synchronous (`0xxx`) and the asynchronous ones share one family of keys by origin. */
export function arubaErrorKey(code: string, origin: 'sync' | 'async'): string {
  return origin === 'sync'
    ? 'ARUBA.ERR.SYNC'
    : /^\d+$/.test(code)
      ? 'ARUBA.ERR.SDI'
      : 'ARUBA.ERR.ASYNC';
}

/** Notifications to show first: the ones that settle the invoice come last, so the timeline reads in order. */
export function arubaSortNotifications<T extends { notified_at: string | null; filename: string }>(
  items: T[],
): T[] {
  return [...items].sort(
    (a, b) =>
      (a.notified_at ?? '').localeCompare(b.notified_at ?? '') ||
      a.filename.localeCompare(b.filename),
  );
}

/** Label key of a notification: NE is shown with the outcome of the buyer (EC01 accepted, EC02 refused). */
export function arubaNotificationKey(
  type: ArubaNotificationType | string,
  outcome: string | null,
): string {
  return type === 'NE' && (outcome === 'EC01' || outcome === 'EC02')
    ? `ARUBA.NOTIFY.NE_${outcome}`
    : `ARUBA.NOTIFY.${type}`;
}

/** The buyer outcome can be sent for a received invoice that is not answered yet and is younger than 15 days. */
export const ARUBA_ESITO_DEADLINE_DAYS = 15;

export function arubaCanSendEsito(row: ArubaTransmission, now: Date = new Date()): boolean {
  if (row.direction !== 'in' || !row.sdi_id) {
    return false;
  }
  if (row.invoice_type && !row.invoice_type.toUpperCase().includes('FPA')) {
    return false;
  }
  if ((row.esiti ?? []).some((esito) => esito.status === 'processing' || esito.status === 'ok')) {
    return false;
  }
  const received = row.aruba_created_at ?? row.last_synced_at;
  if (received) {
    const ageDays = (now.getTime() - new Date(received).getTime()) / 86_400_000;
    return ageDays <= ARUBA_ESITO_DEADLINE_DAYS;
  }

  return true;
}

/** Translation key of a problem of the synchronous checks of the file. */
export function arubaPreflightKey(problem: ArubaPreflightProblem): string {
  return `ARUBA.PREFLIGHT.${problem.code}`;
}

/** The file name of a download: Aruba file names are kept, the extension follows the kind of file. */
export function arubaDownloadName(
  row: Pick<ArubaTransmission, 'filename'>,
  kind: 'xml' | 'zip' | 'pdd',
): string {
  const base = row.filename.replace(/[^A-Za-z0-9._-]/g, '_');

  return kind === 'xml' ? base : `${base}${kind === 'pdd' ? '-pdd' : ''}.zip`;
}

/** The archive types in the order the screens show them. */
export const ARUBA_DOWNLOAD_TYPE_OPTIONS = ARUBA_DOWNLOAD_TYPES;

/** Used space of the account, as a percentage for the gauge. */
export function arubaSpacePercent(
  used: number | null | undefined,
  max: number | null | undefined,
): number {
  if (!used || !max || max <= 0) {
    return 0;
  }

  return Math.min(100, Math.round((used / max) * 100));
}

/** Share of the hourly quota already used, as a percentage for the gauge. */
export function arubaQuotaPercent(used: number, limit: number): number {
  return limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
}

/** Colour of a gauge: green until 70%, orange until 90%, red above. */
export function arubaGaugeColor(percent: number): string {
  return percent >= 90 ? '#ff4d4f' : percent >= 70 ? '#faad14' : '#52c41a';
}
