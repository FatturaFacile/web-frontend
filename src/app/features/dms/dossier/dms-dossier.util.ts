import type {
  DmsDossierUploadResult,
  DmsOcrStatus,
  DmsSearchSnippet,
  DmsSignatureState,
  DmsStorageUsage,
} from '@core';

/** Signature states of a document, as the API reports them. */
export const DMS_SIGNATURE_STATES: readonly DmsSignatureState[] = [
  'none',
  'pending',
  'signed',
  'declined',
  'expired',
  'cancelled',
];

/** Origins of a document or version. */
export const DMS_SOURCES = ['web', 'mobile_camera', 'signature', 'restore', 'api'] as const;

export const DMS_OCR_STATUSES: readonly DmsOcrStatus[] = ['queued', 'processing', 'completed', 'failed'];

/** Business records that carry a digital dossier (the aliases of the API link registry). */
export const DMS_DOSSIER_ENTITY_TYPES = [
  'contact',
  'supplier',
  'sales_order',
  'purchase_order',
  'project',
  'employee',
  'quote',
  'invoice',
  'supplier_invoice',
  'delivery_note',
  'service_contract',
  'supplier_contract',
  'asset',
  'work_order',
  'expense',
  'ticket',
] as const;

/** Statuses the upload of a file can end with. */
export const DMS_UPLOAD_STATUSES = ['uploading', 'created', 'duplicate', 'quota_exceeded', 'failed'] as const;
export type DmsUploadItemStatus = (typeof DMS_UPLOAD_STATUSES)[number];

/** Dossier categories offered when a file is uploaded; the seeded labels are `dmsDossier.category.<value>`. */
export const DMS_DOCUMENT_CATEGORIES = [
  'contract',
  'invoice',
  'receipt',
  'identity',
  'certificate',
  'correspondence',
  'technical',
  'hr',
  'other',
] as const;

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** `1536` → `1.5 KB`. */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? value : value.toFixed(value >= 10 ? 0 : 1)} ${UNITS[unit]}`;
}

/** NG-ZORRO tag colour of a signature state. */
export function signatureColor(state: DmsSignatureState | null | undefined): string {
  switch (state) {
    case 'signed':
      return 'success';
    case 'pending':
      return 'processing';
    case 'declined':
    case 'expired':
      return 'error';
    case 'cancelled':
      return 'default';
    default:
      return 'default';
  }
}

/** NG-ZORRO tag colour of an OCR status. */
export function ocrColor(status: DmsOcrStatus | null | undefined): string {
  switch (status) {
    case 'completed':
      return 'success';
    case 'processing':
    case 'queued':
      return 'processing';
    case 'failed':
      return 'error';
    default:
      return 'default';
  }
}

/** Share of the quota in use as a whole percentage (0 when the quota is unlimited). */
export function usagePercent(usage: Pick<DmsStorageUsage, 'quota_bytes' | 'physical_bytes'> | null): number {
  if (usage === null || usage.quota_bytes === null || usage.quota_bytes <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((usage.physical_bytes / usage.quota_bytes) * 100));
}

/** `nz-progress` status of the quota indicator. */
export function usageStatus(
  usage: Pick<DmsStorageUsage, 'is_full' | 'is_near_limit'> | null,
): 'success' | 'exception' | 'active' | 'normal' {
  if (usage === null) {
    return 'normal';
  }
  if (usage.is_full) {
    return 'exception';
  }
  return usage.is_near_limit ? 'active' : 'normal';
}

/** The excerpt of a search result as plain and highlighted parts, so it is rendered without any HTML. */
export function highlightSegments(snippet: Pick<DmsSearchSnippet, 'text' | 'ranges'>): { text: string; mark: boolean }[] {
  const ranges = [...snippet.ranges].sort((a, b) => a.start - b.start);
  const segments: { text: string; mark: boolean }[] = [];
  let cursor = 0;

  for (const range of ranges) {
    const start = Math.max(range.start, cursor);
    const end = Math.min(range.start + range.length, snippet.text.length);
    if (end <= start) {
      continue;
    }
    if (start > cursor) {
      segments.push({ text: snippet.text.slice(cursor, start), mark: false });
    }
    segments.push({ text: snippet.text.slice(start, end), mark: true });
    cursor = end;
  }

  if (cursor < snippet.text.length) {
    segments.push({ text: snippet.text.slice(cursor), mark: false });
  }
  return segments;
}

/** PDF and raster images are shown inline; everything else is offered as a download. */
export function isInlinePreviewable(mimeType: string | null | undefined): boolean {
  return mimeType === 'application/pdf' || (mimeType?.startsWith('image/') ?? false);
}

export function isImage(mimeType: string | null | undefined): boolean {
  return mimeType?.startsWith('image/') ?? false;
}

/** Maps the result the API gives for one uploaded file to the status shown in the upload list. */
export function uploadStatusOf(result: DmsDossierUploadResult | undefined): DmsUploadItemStatus {
  return result?.status ?? 'failed';
}

/** Extension of a file name in lowercase, without the dot. */
export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
}

/** Extensions the dossier upload accepts (the `mimes:` of the API request). */
export const DMS_UPLOAD_EXTENSIONS = [
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'tif',
  'tiff',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'csv',
  'txt',
  'xml',
  'zip',
  'eml',
  'msg',
] as const;

/** API `max:25600` kilobytes per file. */
export const DMS_UPLOAD_MAX_BYTES = 25600 * 1024;

/** Why a file cannot be uploaded, as a translation key, or null when it can. */
export function uploadRejection(file: Pick<File, 'name' | 'size'>): string | null {
  if (!(DMS_UPLOAD_EXTENSIONS as readonly string[]).includes(extensionOf(file.name))) {
    return 'dmsDossier.upload.rejectedType';
  }
  return file.size > DMS_UPLOAD_MAX_BYTES ? 'dmsDossier.upload.rejectedSize' : null;
}
