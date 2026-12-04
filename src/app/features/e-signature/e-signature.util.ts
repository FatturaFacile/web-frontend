import { HttpErrorResponse } from '@angular/common/http';
import {
  ESIG_LEVELS,
  ESIG_VALIDATOR_EXTENSIONS,
  ESIG_VALIDATOR_MAX_BYTES,
  EsigAuthMethod,
  EsigEnvelope,
  EsigEnvelopeStatus,
  EsigGraphometricIdentity,
  EsigGraphometricPayload,
  EsigGraphometricStroke,
  EsigJurisdiction,
  EsigLevel,
  EsigLookups,
  EsigProblem,
  EsigProvider,
  EsigProviderConfig,
  EsigProviderJurisdiction,
  EsigProviderPayload,
  EsigRecipient,
  EsigRecipientPayload,
  EsigRecipientStatus,
  EsigRole,
  EsigRoutingMode,
  EsigSignableType,
  EsigSignatureBox,
  EsigTemplate,
  EsigTemplatePayload,
  EsigValidatedSigner,
  EsigValidationReport,
} from '@core/models/electronic-signature.model';

/** Module key of the access map (`MODULE_ACCESS`): follow and start signature requests. */
export const ESIG_MODULE = 'electronic_signature';

/** Module key of the `configure` ability: provider credentials and compliance templates (owners and administrators). */
export const ESIG_CONFIGURE_MODULE = 'electronic_signature_configure';

/** Statuses in which recipients can still sign. */
export const ESIG_OPEN_STATUSES: readonly EsigEnvelopeStatus[] = ['pending', 'partially_signed'];

// --- Outcomes and errors ---

/** What a store write answers: the screens show the translated error and bind the field errors of a 422. */
export interface EsigOutcome {
  ok: boolean;
  /** Translation key of the refusal (`signatures.error.<code>`), null on success. */
  errorKey: string | null;
  /** The text the API sent (validation message or problem detail), for the cases the key does not cover. */
  detail: string | null;
  errors: Record<string, string[]>;
}

export const ESIG_OK: EsigOutcome = { ok: true, errorKey: null, detail: null, errors: {} };

export function errorKey(code: string | null | undefined): string {
  return `signatures.error.${code ? code : 'generic'}`;
}

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

/** The problem details of a failed call; a failed download answers a Blob that holds the JSON. */
export async function problemOf(error: unknown): Promise<EsigProblem | null> {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = error.error;
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    try {
      return JSON.parse(await readBlobText(body)) as EsigProblem;
    } catch {
      return null;
    }
  }
  return body !== null && typeof body === 'object' ? (body as EsigProblem) : null;
}

/** The outcome of a failed call: the `code` of the problem picks the key, a 422 brings the field errors. */
export async function failureOf(error: unknown): Promise<EsigOutcome> {
  const problem = await problemOf(error);
  const errors = problem?.errors ?? {};
  const first = Object.values(errors).flat()[0];
  return {
    ok: false,
    errorKey: errorKey(problem?.code),
    detail: first ?? null,
    errors,
  };
}

// --- Labels and colours ---

export function levelColor(level: EsigLevel): string {
  switch (level) {
    case 'FEQ':
      return 'purple';
    case 'FEA':
      return 'blue';
    default:
      return 'default';
  }
}

export function envelopeStatusColor(status: EsigEnvelopeStatus): string {
  switch (status) {
    case 'completed':
      return 'green';
    case 'pending':
      return 'blue';
    case 'partially_signed':
      return 'gold';
    case 'declined':
      return 'red';
    case 'expired':
      return 'volcano';
    case 'cancelled':
      return 'default';
    default:
      return 'default';
  }
}

export function recipientStatusColor(status: EsigRecipientStatus): string {
  switch (status) {
    case 'signed':
      return 'green';
    case 'pending':
    case 'viewed':
      return 'blue';
    case 'signing':
      return 'gold';
    case 'declined':
      return 'red';
    default:
      return 'default';
  }
}

export function jurisdictionBadgeKey(jurisdiction: EsigJurisdiction): string {
  return `signatures.jurisdictionBadge.${jurisdiction}`;
}

// --- Envelope helpers ---

export function isOpen(status: EsigEnvelopeStatus): boolean {
  return ESIG_OPEN_STATUSES.includes(status);
}

/** The recipients that have to act (everybody but the copy recipients). */
export function actingRecipients(envelope: Pick<EsigEnvelope, 'recipients'>): EsigRecipient[] {
  return (envelope.recipients ?? []).filter((recipient) => recipient.role !== 'CC_RECIPIENT');
}

export function signersProgress(envelope: Pick<EsigEnvelope, 'recipients'>): {
  signed: number;
  total: number;
} {
  const acting = actingRecipients(envelope);
  return {
    signed: acting.filter((recipient) => recipient.status === 'signed').length,
    total: acting.length,
  };
}

/** Whole days left until a date (negative when it has passed); null without a date. */
export function daysLeft(iso: string | null, now: Date = new Date()): number | null {
  if (!iso) {
    return null;
  }
  return Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000);
}

// --- Levels and providers ---

export function levelRank(level: EsigLevel): number {
  return ESIG_LEVELS.indexOf(level) + 1;
}

export function maxLevel(a: EsigLevel, b: EsigLevel): EsigLevel {
  return levelRank(a) >= levelRank(b) ? a : b;
}

/** The levels the lookups say a provider can issue under a jurisdiction. */
export function levelsOf(
  lookups: EsigLookups | null,
  provider: EsigProvider,
  jurisdiction: EsigJurisdiction,
): EsigLevel[] {
  if (jurisdiction === 'DUAL') {
    // Both laws at once: only what the provider can issue under eIDAS and ZertES alike.
    const eidas = lookups?.capabilities[provider]?.['eIDAS'] ?? [];
    const zertes = lookups?.capabilities[provider]?.['ZertES'] ?? [];
    return eidas.filter((level) => zertes.includes(level));
  }
  return lookups?.capabilities[provider]?.[jurisdiction] ?? [];
}

/** Whether a configuration of a company can issue the tier under the jurisdiction. */
export function configCanIssue(
  lookups: EsigLookups | null,
  config: EsigProviderConfig,
  level: EsigLevel,
  jurisdiction: EsigJurisdiction,
): boolean {
  // A DUAL envelope needs a configuration that covers both the Swiss and the EU side (BOTH).
  const covers =
    config.jurisdiction === 'BOTH' ||
    (config.jurisdiction === 'CH' && jurisdiction === 'ZertES') ||
    (config.jurisdiction === 'EU' && jurisdiction === 'eIDAS');
  return covers && levelsOf(lookups, config.provider, jurisdiction).includes(level);
}

/** The configurations the wizard offers for a tier and jurisdiction; the built-in engine is always there for FES and FEA. */
export function eligibleConfigs(
  lookups: EsigLookups | null,
  level: EsigLevel,
  jurisdiction: EsigJurisdiction,
): EsigProviderConfig[] {
  return (lookups?.provider_configs ?? []).filter((config) =>
    configCanIssue(lookups, config, level, jurisdiction),
  );
}

// --- Credentials of the providers (the keys the API accepts, see SaveProviderConfigRequest) ---

export interface CredentialField {
  key: string;
  /** Rendered as a password input, never shown again. */
  secret: boolean;
  /** Rendered as a multi-line field (PEM). */
  multiline?: boolean;
}

export const ESIG_CREDENTIAL_FIELDS: Record<EsigProvider, CredentialField[]> = {
  native: [],
  swisscom: [
    { key: 'claimed_identity', secret: false },
    { key: 'claimed_identity_qes', secret: false },
    { key: 'client_certificate', secret: true, multiline: true },
    { key: 'client_key', secret: true, multiline: true },
    { key: 'client_key_password', secret: true },
    { key: 'distinguished_name_suffix', secret: false },
    { key: 'webhook_secret', secret: true },
  ],
  infocert: [
    { key: 'client_id', secret: false },
    { key: 'client_secret', secret: true },
    { key: 'signer_alias', secret: false },
    { key: 'webhook_secret', secret: true },
  ],
  namirial: [
    { key: 'api_key', secret: true },
    { key: 'webhook_secret', secret: true },
  ],
  skribble: [
    { key: 'username', secret: false },
    { key: 'api_key', secret: true },
    { key: 'webhook_secret', secret: true },
  ],
  deepsign: [
    { key: 'client_id', secret: false },
    { key: 'client_secret', secret: true },
    { key: 'webhook_secret', secret: true },
  ],
  aruba: [
    { key: 'client_id', secret: false },
    { key: 'client_secret', secret: true },
    { key: 'signer_alias', secret: false },
    { key: 'webhook_secret', secret: true },
  ],
};

// --- Recipients ---

/** E.164: a plus, a country code that does not start with 0 and up to 15 digits. */
export function isE164(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone);
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** A recipient being edited in the wizard. */
export interface DraftRecipient {
  uid: string;
  full_name: string;
  email: string;
  phone: string;
  role: EsigRole;
  signing_order: number;
  auth_method: EsigAuthMethod;
  signature_box: EsigSignatureBox | null;
}

let draftCounter = 0;

export function emptyRecipient(order: number, level: EsigLevel): DraftRecipient {
  draftCounter += 1;
  return {
    uid: `draft-${draftCounter}`,
    full_name: '',
    email: '',
    phone: '',
    role: 'SIGNER',
    signing_order: order,
    auth_method: defaultAuthMethod(level),
    signature_box: null,
  };
}

/** The second factor a tier needs: none for FES, the SMS code for FEA and FEQ. */
export function defaultAuthMethod(level: EsigLevel): EsigAuthMethod {
  return level === 'FES' ? 'email_link' : 'sms_otp';
}

export function needsPhone(recipient: Pick<DraftRecipient, 'role' | 'auth_method'>): boolean {
  return (
    recipient.role !== 'CC_RECIPIENT' &&
    (recipient.auth_method === 'sms_otp' || recipient.auth_method === 'mobile_app')
  );
}

/** Translation keys of what is wrong with the recipients, empty when they can be sent. */
export function recipientProblems(recipients: DraftRecipient[], level: EsigLevel): string[] {
  const problems = new Set<string>();
  const emails = new Set<string>();

  if (!recipients.some((recipient) => recipient.role !== 'CC_RECIPIENT')) {
    problems.add('signatures.error.no_signer');
  }

  for (const recipient of recipients) {
    if (recipient.full_name.trim() === '' || !isEmail(recipient.email.trim())) {
      problems.add('signatures.wizard.problemContact');
    }
    const email = recipient.email.trim().toLowerCase();
    if (emails.has(email)) {
      problems.add('signatures.error.duplicate_recipient');
    }
    emails.add(email);
    if (needsPhone(recipient) && !isE164(recipient.phone.trim())) {
      problems.add('signatures.wizard.problemPhone');
    }
    if (
      recipient.role !== 'CC_RECIPIENT' &&
      level !== 'FES' &&
      recipient.auth_method === 'email_link'
    ) {
      problems.add('signatures.error.strong_authentication_required');
    }
  }

  return [...problems];
}

export function toRecipientPayload(recipient: DraftRecipient): EsigRecipientPayload {
  return {
    full_name: recipient.full_name.trim(),
    email: recipient.email.trim(),
    phone: recipient.phone.trim() === '' ? null : recipient.phone.trim(),
    role: recipient.role,
    signing_order: recipient.signing_order,
    auth_method: recipient.auth_method,
    signature_box: recipient.role === 'CC_RECIPIENT' ? null : recipient.signature_box,
  };
}

// --- Signature boxes (fractions of the page) ---

export const DEFAULT_BOX_WIDTH = 0.28;
export const DEFAULT_BOX_HEIGHT = 0.08;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** A box of the default size centred on the point (fractions of the page), kept inside the page. */
export function boxAt(page: number, centerX: number, centerY: number): EsigSignatureBox {
  const width = DEFAULT_BOX_WIDTH;
  const height = DEFAULT_BOX_HEIGHT;
  return {
    page,
    x: clamp(centerX - width / 2, 0, 1 - width),
    y: clamp(centerY - height / 2, 0, 1 - height),
    width,
    height,
  };
}

/** The box of a signer put on a point of a page: an existing box keeps its size, a first one gets the default size. */
export function placeBoxAt(
  existing: EsigSignatureBox | null,
  page: number,
  centerX: number,
  centerY: number,
): EsigSignatureBox {
  if (existing === null) {
    return boxAt(page, centerX, centerY);
  }
  return normalizeBox({
    page,
    x: centerX - existing.width / 2,
    y: centerY - existing.height / 2,
    width: existing.width,
    height: existing.height,
  });
}

/** The same box moved by a delta (fractions), kept inside the page. */
export function moveBox(box: EsigSignatureBox, deltaX: number, deltaY: number): EsigSignatureBox {
  return {
    ...box,
    x: clamp(box.x + deltaX, 0, 1 - box.width),
    y: clamp(box.y + deltaY, 0, 1 - box.height),
  };
}

/** The same box with a new size, kept inside the page. */
export function resizeBox(box: EsigSignatureBox, width: number, height: number): EsigSignatureBox {
  const w = clamp(width, 0.05, 1);
  const h = clamp(height, 0.03, 1);
  return { ...box, width: w, height: h, x: clamp(box.x, 0, 1 - w), y: clamp(box.y, 0, 1 - h) };
}

// --- Files ---

/** SHA-256 of a file as lower-case hex, computed in the browser: the file does not leave it. */
export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Offers a blob to the user as a download. */
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** The path of the signed or original file as the user will see it named. */
export function downloadName(envelope: Pick<EsigEnvelope, 'title'>, suffix: string): string {
  const slug = envelope.title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'document'}${suffix}`;
}

/** The identity checks each provider offers a signer, by tier. */
export function authMethodsFor(
  provider: EsigProvider,
  level: EsigLevel,
  lookups: Pick<EsigLookups, 'auth_methods'> | null = null,
): EsigAuthMethod[] {
  const methods = baseAuthMethods(provider, level);
  const known = lookups?.auth_methods ?? [];
  // The API lists the methods it supports: what it does not know is not offered (the static list is the fallback).
  const supported = known.length > 0 ? methods.filter((method) => known.includes(method)) : methods;
  return supported.length > 0 ? supported : methods;
}

function baseAuthMethods(provider: EsigProvider, level: EsigLevel): EsigAuthMethod[] {
  if (level === 'FES') {
    switch (provider) {
      case 'native':
        return ['email_link', 'sms_otp', 'graphometric_tablet'];
      case 'namirial':
        return ['email_link', 'sms_otp'];
      default:
        return ['sms_otp'];
    }
  }
  switch (provider) {
    case 'native':
      return ['sms_otp', 'graphometric_tablet'];
    case 'swisscom':
      return ['sms_otp', 'mobile_app', 'swiss_id'];
    case 'infocert':
      return ['sms_otp', 'mobile_app', 'spid_cie'];
    case 'skribble':
    case 'deepsign':
    case 'aruba':
      return ['sms_otp', 'mobile_app', 'video_id'];
    default:
      return ['sms_otp', 'mobile_app'];
  }
}

// --- Settings forms ---

export interface ProviderFormValue {
  provider: EsigProvider;
  jurisdiction: EsigProviderJurisdiction;
  name: string;
  is_sandbox: boolean;
  is_active: boolean;
  is_default: boolean;
  credentials: Record<string, string>;
  base_url: string;
  certificate: File | null;
  certificate_password: string;
}

export const DEFAULT_PROVIDER_FORM: ProviderFormValue = {
  provider: 'native',
  jurisdiction: 'BOTH',
  name: '',
  is_sandbox: true,
  is_active: true,
  is_default: false,
  credentials: {},
  base_url: '',
  certificate: null,
  certificate_password: '',
};

export function providerFormOf(config: EsigProviderConfig | null): ProviderFormValue {
  if (config === null) {
    return { ...DEFAULT_PROVIDER_FORM, credentials: {} };
  }
  return {
    provider: config.provider,
    jurisdiction: config.jurisdiction,
    name: config.name,
    is_sandbox: config.is_sandbox,
    is_active: config.is_active,
    is_default: config.is_default,
    // The stored values never come back: a field left empty keeps its secret.
    credentials: {},
    base_url: config.settings?.base_url ?? '',
    certificate: null,
    certificate_password: '',
  };
}

export function isProviderFormValid(form: ProviderFormValue): boolean {
  return form.name.trim() !== '' && (form.certificate === null || form.certificate_password !== '');
}

export function providerPayloadOf(form: ProviderFormValue): EsigProviderPayload {
  const allowed = new Set(ESIG_CREDENTIAL_FIELDS[form.provider].map((field) => field.key));
  const credentials = Object.fromEntries(
    Object.entries(form.credentials).filter(
      ([key, value]) => allowed.has(key) && value.trim() !== '',
    ),
  );
  return {
    provider: form.provider,
    jurisdiction: form.jurisdiction,
    name: form.name.trim(),
    is_sandbox: form.is_sandbox,
    is_active: form.is_active,
    is_default: form.is_default,
    credentials,
    settings: form.base_url.trim() === '' ? null : { base_url: form.base_url.trim() },
    certificate: form.certificate,
    certificate_password: form.certificate === null ? null : form.certificate_password,
  };
}

export interface TemplateFormValue {
  name: string;
  document_type: EsigSignableType;
  required_level: EsigLevel;
  jurisdiction: EsigJurisdiction;
  provider_config_id: string | null;
  routing_mode: EsigRoutingMode;
  expiration_days: number;
  reminder_days: number[];
  min_amount: number | null;
  amount_currency: 'CHF' | 'EUR';
  is_active: boolean;
}

export const DEFAULT_TEMPLATE_FORM: TemplateFormValue = {
  name: '',
  document_type: 'quote',
  required_level: 'FES',
  jurisdiction: 'eIDAS',
  provider_config_id: null,
  routing_mode: 'sequential',
  expiration_days: 14,
  reminder_days: [3, 1],
  min_amount: null,
  amount_currency: 'EUR',
  is_active: true,
};

export function templateFormOf(template: EsigTemplate | null): TemplateFormValue {
  if (template === null) {
    return { ...DEFAULT_TEMPLATE_FORM, reminder_days: [...DEFAULT_TEMPLATE_FORM.reminder_days] };
  }
  return {
    name: template.name,
    document_type: template.document_type,
    required_level: template.required_level,
    jurisdiction: template.jurisdiction,
    provider_config_id: template.provider_config_id,
    routing_mode: template.routing_mode,
    expiration_days: template.expiration_days,
    reminder_days: [...template.reminder_days],
    min_amount: template.min_amount === null ? null : Number(template.min_amount),
    amount_currency: template.amount_currency ?? 'EUR',
    is_active: template.is_active,
  };
}

export function isTemplateFormValid(form: TemplateFormValue): boolean {
  return (
    form.name.trim() !== '' &&
    form.expiration_days >= 1 &&
    form.expiration_days <= 90 &&
    (form.min_amount === null || form.min_amount >= 0)
  );
}

export function templatePayloadOf(form: TemplateFormValue): EsigTemplatePayload {
  return {
    name: form.name.trim(),
    document_type: form.document_type,
    required_level: form.required_level,
    jurisdiction: form.jurisdiction,
    provider_config_id: form.provider_config_id,
    routing_mode: form.routing_mode,
    expiration_days: form.expiration_days,
    reminder_days: [...form.reminder_days].sort((a, b) => b - a),
    min_amount: form.min_amount === null ? null : form.min_amount.toFixed(2),
    amount_currency: form.min_amount === null ? null : form.amount_currency,
    is_active: form.is_active,
  };
}

// --- Visual placement (pure geometry of the placer) ---

export const MIN_BOX_WIDTH = 0.05;
export const MIN_BOX_HEIGHT = 0.03;
export const MIN_ZOOM = 50;
export const MAX_ZOOM = 250;
export const ZOOM_STEP = 25;

/** Colours of the per-signer boxes of the placer (cycled by the position of the signer). */
export const SIGNER_COLORS: readonly string[] = [
  '#1e407c',
  '#c2410c',
  '#15803d',
  '#7e22ce',
  '#be123c',
  '#0e7490',
  '#a16207',
  '#4338ca',
];

export function signerColor(index: number): string {
  const size = SIGNER_COLORS.length;
  return SIGNER_COLORS[((index % size) + size) % size];
}

export function clampZoom(zoom: number): number {
  return clamp(Math.round(zoom), MIN_ZOOM, MAX_ZOOM);
}

/** A client point as a fraction of the page rectangle (0..1, origin at the top left), kept inside the page. */
export function pointToFraction(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0 };
  }
  return {
    x: clamp((clientX - rect.left) / rect.width, 0, 1),
    y: clamp((clientY - rect.top) / rect.height, 0, 1),
  };
}

/** The box as the API accepts it: page >= 1, size within the limits and the whole box inside the page. */
export function normalizeBox(box: EsigSignatureBox): EsigSignatureBox {
  const width = clamp(box.width, MIN_BOX_WIDTH, 1);
  const height = clamp(box.height, MIN_BOX_HEIGHT, 1);
  return {
    page: Math.max(1, Math.floor(box.page)),
    x: clamp(box.x, 0, 1 - width),
    y: clamp(box.y, 0, 1 - height),
    width,
    height,
  };
}

/** Whether a box is something the API accepts as it is (see the `signature_box` rules of the backend). */
export function isValidBox(box: EsigSignatureBox): boolean {
  const e = 1e-9;
  return (
    Number.isInteger(box.page) &&
    box.page >= 1 &&
    box.width >= MIN_BOX_WIDTH - e &&
    box.width <= 1 + e &&
    box.height >= MIN_BOX_HEIGHT - e &&
    box.height <= 1 + e &&
    box.x >= -e &&
    box.y >= -e &&
    box.x + box.width <= 1 + e &&
    box.y + box.height <= 1 + e
  );
}

/** The box with its bottom-right corner dragged by a delta (fractions); the top-left corner stays put. */
export function resizeBoxByDelta(
  box: EsigSignatureBox,
  deltaX: number,
  deltaY: number,
): EsigSignatureBox {
  const width = clamp(box.width + deltaX, MIN_BOX_WIDTH, 1 - box.x);
  const height = clamp(box.height + deltaY, MIN_BOX_HEIGHT, 1 - box.y);
  return { ...box, width, height };
}

/** The signer that still has no box after the given one (wraps around); null when everybody is placed. */
export function nextUnplacedSigner(
  signers: readonly Pick<DraftRecipient, 'uid' | 'signature_box'>[],
  afterUid: string | null,
): string | null {
  if (signers.length === 0) {
    return null;
  }
  const start = Math.max(
    0,
    signers.findIndex((signer) => signer.uid === afterUid),
  );
  for (let offset = 1; offset <= signers.length; offset += 1) {
    const candidate = signers[(start + offset) % signers.length];
    if (candidate.signature_box === null) {
      return candidate.uid;
    }
  }
  return null;
}

// --- Jurisdictions and identity checks ---

/** The eIDAS and ZertES halves a jurisdiction stands for (`DUAL` needs both). */
export function jurisdictionParts(jurisdiction: EsigJurisdiction): ('eIDAS' | 'ZertES')[] {
  return jurisdiction === 'DUAL' ? ['eIDAS', 'ZertES'] : [jurisdiction];
}

/** Whether a recipient waits for the in-person tablet capture. */
export function awaitsGraphometric(
  recipient: Pick<EsigRecipient, 'auth_method' | 'role' | 'status'>,
  envelope: Pick<EsigEnvelope, 'status'>,
): boolean {
  return (
    recipient.auth_method === 'graphometric_tablet' &&
    recipient.role !== 'CC_RECIPIENT' &&
    isOpen(envelope.status) &&
    ['pending', 'viewed', 'signing'].includes(recipient.status)
  );
}

// --- Graphometric capture ---

/** A pointer sample as the canvas capture needs it. */
export interface PointerSample {
  clientX: number;
  clientY: number;
  pressure: number;
  pointerType: string;
  tiltX?: number;
  tiltY?: number;
}

/** A stroke point in canvas pixels (`scale` = canvas pixels per displayed pixel); a mouse reports no real pressure: a constant 0.5. */
export function strokePointOf(
  sample: PointerSample,
  rect: { left: number; top: number },
  startedAt: number,
  now: number,
  scale = 1,
  stroke = 0,
): EsigGraphometricStroke {
  const point: EsigGraphometricStroke = {
    x: Math.round((sample.clientX - rect.left) * scale * 100) / 100,
    y: Math.round((sample.clientY - rect.top) * scale * 100) / 100,
    pressure: clamp(sample.pressure > 0 ? sample.pressure : 0.5, 0, 1),
    t: Math.max(0, Math.round(now - startedAt)),
    stroke,
  };
  if (sample.pointerType === 'pen') {
    point.tilt_x = sample.tiltX ?? 0;
    point.tilt_y = sample.tiltY ?? 0;
  }
  return point;
}

/** Fewest points and shortest duration (ms) a handwritten signature must have to be accepted by the API. */
export const MIN_GRAPHOMETRIC_POINTS = 8;
export const MIN_GRAPHOMETRIC_DURATION_MS = 150;

/** What the operator adds to the strokes: the consents, the visual signature and the identity of the signer. */
export interface GraphometricExtras {
  image?: string | null;
  consentTerms: boolean;
  consentLegal: boolean;
  identity?: EsigGraphometricIdentity | null;
}

export function graphometricPayloadOf(
  strokes: EsigGraphometricStroke[],
  canvas: { width: number; height: number },
  device: { name?: string; pressure_supported?: boolean },
  extras: GraphometricExtras = { consentTerms: true, consentLegal: true },
): EsigGraphometricPayload {
  const payload: EsigGraphometricPayload = {
    strokes,
    canvas: { width: Math.round(canvas.width), height: Math.round(canvas.height) },
    device,
    consent_terms: extras.consentTerms,
    consent_legal: extras.consentLegal,
  };
  if (extras.image) {
    payload.image = extras.image;
  }
  const identity = cleanIdentity(extras.identity ?? null);
  if (identity !== null) {
    payload.identity = identity;
  }
  return payload;
}

function cleanIdentity(identity: EsigGraphometricIdentity | null): EsigGraphometricIdentity | null {
  if (identity === null) {
    return null;
  }
  const cleaned: EsigGraphometricIdentity = {};
  if (identity.id_document_type) {
    cleaned.id_document_type = identity.id_document_type;
  }
  if (identity.id_document_number?.trim()) {
    cleaned.id_document_number = identity.id_document_number.trim();
  }
  if (identity.fiscal_code?.trim()) {
    cleaned.fiscal_code = identity.fiscal_code.trim().toUpperCase();
  }
  return Object.keys(cleaned).length > 0 ? cleaned : null;
}

/** Enough points, and long enough, for the API to accept the signature. */
export function isGraphometricComplete(strokes: readonly EsigGraphometricStroke[]): boolean {
  return (
    strokes.length >= MIN_GRAPHOMETRIC_POINTS &&
    Math.max(...strokes.map((point) => point.t)) >= MIN_GRAPHOMETRIC_DURATION_MS
  );
}

/** The built-in engine needs the identity document of the signer from the advanced tier on. */
export function graphometricIdentityMissing(
  level: EsigLevel,
  identity: EsigGraphometricIdentity | null,
): boolean {
  return (
    level !== 'FES' &&
    (!identity?.id_document_type || (identity.id_document_number ?? '').trim() === '')
  );
}

/** Whether the tablet capture can be sent: strokes, both consents and, if the tier needs it, the identity. */
export function canSubmitGraphometric(
  strokes: readonly EsigGraphometricStroke[],
  extras: Pick<GraphometricExtras, 'consentTerms' | 'consentLegal' | 'identity'>,
  level: EsigLevel,
): boolean {
  return (
    isGraphometricComplete(strokes) &&
    extras.consentTerms &&
    extras.consentLegal &&
    !graphometricIdentityMissing(level, extras.identity ?? null)
  );
}

// --- Validator ---

/** Translation key of what is wrong with a file for the validator, null when it can be sent. */
export function validatorFileProblem(file: Pick<File, 'name' | 'size'>): string | null {
  const name = file.name.toLowerCase();
  if (!ESIG_VALIDATOR_EXTENSIONS.some((extension) => name.endsWith(extension))) {
    return 'signatures.validator.problemFormat';
  }
  if (file.size > ESIG_VALIDATOR_MAX_BYTES) {
    return 'signatures.validator.problemSize';
  }
  if (file.size === 0) {
    return 'signatures.validator.problemEmpty';
  }
  return null;
}

export type ValidatorVerdict = 'valid' | 'warnings' | 'invalid';

/** The headline of a report: invalid, valid with warnings, or valid. */
export function validatorVerdict(
  report: Pick<EsigValidationReport, 'is_valid' | 'warnings'>,
): ValidatorVerdict {
  if (!report.is_valid) {
    return 'invalid';
  }
  return report.warnings.length > 0 ? 'warnings' : 'valid';
}

/** Whether the signer's certificate is inside its validity window at the given moment. */
export function certificateCurrentlyValid(
  signer: Pick<EsigValidatedSigner, 'valid_from' | 'valid_to'>,
  now: Date = new Date(),
): boolean {
  const from = signer.valid_from ? new Date(signer.valid_from).getTime() : Number.NEGATIVE_INFINITY;
  const to = signer.valid_to ? new Date(signer.valid_to).getTime() : Number.POSITIVE_INFINITY;
  return from <= now.getTime() && now.getTime() <= to;
}
