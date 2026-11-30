import { HttpErrorResponse } from '@angular/common/http';
import {
  CertifiedMailActCategory,
  CertifiedMailConnectionStatus,
  CertifiedMailEntityType,
  CertifiedMailPreservationState,
  CertifiedMailProviderType,
  CertifiedMailReceiptType,
  CertifiedMailSignatureStatus,
  CertifiedMailTriageStatus,
  CertifiedMailUrgency,
} from '@core';

/** Permission and feature-flag module of the screens. */
export const CERTIFIED_MAIL_MODULE = 'certified_mail';

export const CM_ACT_CATEGORIES: readonly CertifiedMailActCategory[] = [
  'tax_assessment_cartella',
  'debt_enforcement_precetto',
  'third_party_garnishment',
  'court_summons_decree',
  'formal_notice_diffida',
  'contract_termination',
  'authority_data_request',
  'public_tender_bando',
  'ordinary_certified_comm',
];
export const CM_URGENCIES: readonly CertifiedMailUrgency[] = [
  'critical_red',
  'warning_amber',
  'normal_green',
  'expired_black',
];
export const CM_SIGNATURE_STATUSES: readonly CertifiedMailSignatureStatus[] = [
  'valid',
  'invalid',
  'expired_cert',
  'untrusted_ca',
  'missing_signature',
];
export const CM_TRIAGE_STATUSES: readonly CertifiedMailTriageStatus[] = [
  'unassigned',
  'assigned',
  'in_progress',
  'replied',
  'archived',
  'false_positive',
];
export const CM_RECEIPT_TYPES: readonly CertifiedMailReceiptType[] = [
  'accettazione',
  'non_accettazione',
  'presa_in_carico',
  'avvenuta_consegna',
  'mancata_consegna',
  'rilevazione_virus',
  'preavviso_errore_consegna',
  'dispatch_receipt',
  'delivery_receipt',
  'read_receipt',
  'delivery_failure',
];
export const CM_PROVIDER_TYPES: readonly CertifiedMailProviderType[] = [
  'pec_it',
  'incamail_ch',
  'privasphere_ch',
];
export const CM_ENTITY_TYPES: readonly CertifiedMailEntityType[] = [
  'customer',
  'supplier',
  'employee',
  'legal_case',
  'project',
];
export const CM_PRESERVATION_STATES: readonly CertifiedMailPreservationState[] = [
  'none',
  'pending',
  'batched',
  'preserved',
];
export const CM_CONNECTION_STATUSES: readonly CertifiedMailConnectionStatus[] = [
  'never',
  'ok',
  'failed',
];
export const CM_LANGUAGES = ['it', 'en', 'de', 'fr'] as const;
export const CM_JURISDICTIONS = ['IT', 'CH'] as const;
export const CM_ENCRYPTIONS = ['ssl', 'tls', 'none'] as const;
export const CM_COMPLIANCE_FLAGS = ['zertes', 'oel_lp', 'schkg', 'lp'] as const;
export const CM_ROLES = ['owner', 'admin', 'accountant', 'operations_manager'] as const;
export const CM_TEMPLATE_PLACEHOLDERS = [
  'case_number',
  'protocol',
  'entity_name',
  'date',
  'amount',
  'authority',
] as const;
export const CM_DOWNLOAD_KINDS = ['eml', 'postacert', 'daticert', 'signature'] as const;

export const CM_PAGE_SIZE = 25;
export const CM_SEARCH_DEBOUNCE_MS = 350;

/** Visual tone of the cryptographic shield: valid, warning (needs attention) or invalid. */
export type CmShieldTone = 'valid' | 'warning' | 'invalid';

export function shieldTone(status: CertifiedMailSignatureStatus): CmShieldTone {
  switch (status) {
    case 'valid':
      return 'valid';
    case 'invalid':
      return 'invalid';
    default:
      return 'warning';
  }
}

export function shieldIcon(tone: CmShieldTone): string {
  return tone === 'valid'
    ? 'fa-solid fa-shield-halved'
    : tone === 'invalid'
      ? 'fa-solid fa-circle-xmark'
      : 'fa-solid fa-triangle-exclamation';
}

/** Whether the provider is a Swiss recognised delivery platform. */
export function isSwissProvider(provider: CertifiedMailProviderType): boolean {
  return provider !== 'pec_it';
}

/** Receipts that prove a failed or rejected delivery. */
export function isFailureReceipt(receipt: CertifiedMailReceiptType | null): boolean {
  return (
    receipt === 'non_accettazione' ||
    receipt === 'mancata_consegna' ||
    receipt === 'rilevazione_virus' ||
    receipt === 'preavviso_errore_consegna' ||
    receipt === 'delivery_failure'
  );
}

/** Receipts that prove the delivery to the recipient. */
export function isDeliveryReceipt(receipt: CertifiedMailReceiptType | null): boolean {
  return receipt === 'avvenuta_consegna' || receipt === 'delivery_receipt';
}

export function receiptTone(receipt: CertifiedMailReceiptType | null): string {
  if (receipt === null) {
    return 'default';
  }

  return isFailureReceipt(receipt)
    ? 'error'
    : isDeliveryReceipt(receipt)
      ? 'success'
      : 'processing';
}

/** NG-ZORRO tag colour of a traffic-light level. */
export function urgencyColor(level: CertifiedMailUrgency | null): string {
  switch (level) {
    case 'critical_red':
      return 'red';
    case 'warning_amber':
      return 'orange';
    case 'normal_green':
      return 'green';
    case 'expired_black':
      return 'default';
    default:
      return 'default';
  }
}

/** Whole days from now to the instant: negative when it is past. */
export function daysUntil(due: string | null, now: Date = new Date()): number | null {
  if (due === null) {
    return null;
  }
  const target = new Date(due).getTime();

  return Number.isNaN(target) ? null : Math.ceil((target - now.getTime()) / 86_400_000);
}

/** Translation key and parameters of a deadline countdown. */
export function countdownKey(days: number | null): { key: string; params: { days: number } } {
  if (days === null) {
    return { key: 'certifiedMail.countdown.none', params: { days: 0 } };
  }
  if (days < 0) {
    return { key: 'certifiedMail.countdown.overdue', params: { days: Math.abs(days) } };
  }

  return {
    key: days === 0 ? 'certifiedMail.countdown.today' : 'certifiedMail.countdown.days',
    params: { days },
  };
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }

  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function shortHash(hash: string | null): string {
  return hash === null ? '' : `${hash.slice(0, 12)}…${hash.slice(-8)}`;
}

/** File name of an envelope part download. */
export function envelopeFileName(messageId: string, kind: string): string {
  const extension =
    kind === 'eml' || kind === 'postacert' ? 'eml' : kind === 'daticert' ? 'xml' : 'p7s';
  const stem = kind === 'eml' ? 'message' : kind === 'signature' ? 'smime' : kind;

  return `${stem}-${messageId.slice(0, 8)}.${extension}`;
}

/** Message of a failed request: the first validation error, the problem detail or the message of the API. */
export function apiErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as {
    message?: string;
    detail?: string;
    errors?: Record<string, string[]>;
  } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;

  return first ?? body?.detail ?? body?.message ?? null;
}

/** Saves a downloaded file under `filename` via a temporary object URL. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Scope of the inbox: every mailbox, a provider family or a single account. */
export type CmScope = 'all' | `provider:${CertifiedMailProviderType}` | `account:${string}`;

export function scopeToFilter(scope: CmScope): {
  account_id: string | null;
  provider_type: CertifiedMailProviderType | null;
} {
  if (scope.startsWith('provider:')) {
    return {
      account_id: null,
      provider_type: scope.slice('provider:'.length) as CertifiedMailProviderType,
    };
  }
  if (scope.startsWith('account:')) {
    return { account_id: scope.slice('account:'.length), provider_type: null };
  }

  return { account_id: null, provider_type: null };
}

/** Fills the `{{placeholder}}` markers of a template preview with the variables. */
export function fillTemplate(text: string, variables: Record<string, string>): string {
  return text.replace(
    /\{\{\s*([a-z_]+)\s*\}\}/g,
    (marker, name: string) => variables[name] ?? marker,
  );
}
