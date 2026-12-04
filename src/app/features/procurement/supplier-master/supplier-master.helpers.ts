import { AbstractControl } from '@angular/forms';
import {
  AnswerInput,
  BlockIssueCode,
  Certification,
  CertificationState,
  EsgAnswerValue,
  EsgPillar,
  EsgQuestion,
  ESG_PILLARS,
  MasterStatus,
  PoEvaluation,
  QrReferenceType,
  RatingComponent,
  RatingSettings,
  RatingSnapshot,
  RegistryFilters,
  SupplierAddress,
  SupplierContact,
  SupplierCountry,
  SupplierProfile,
  SupplierProfileInput,
  SupplierType,
  VerificationStatus,
} from '@domain/procurement/supplier-master.models';
import { toNumber } from '../srm/srm.helpers';

export { scoreStatus, tierColor, toNumber } from '../srm/srm.helpers';

/** Prefix of every translation key of this feature. */
export const KEY = 'supplier_master';

/** NG-ZORRO tag colour of a master status. */
export function masterStatusColor(status: MasterStatus | string | null): string {
  switch (status) {
    case 'qualified':
      return 'success';
    case 'pending_review':
      return 'processing';
    case 'suspended':
      return 'warning';
    case 'blacklisted':
      return 'error';
    default:
      return 'default';
  }
}

/** NG-ZORRO tag colour of a certification state. */
export function certificationStateColor(state: CertificationState): string {
  switch (state) {
    case 'valid':
      return 'success';
    case 'expiring_soon':
      return 'warning';
    case 'expired':
    case 'missing':
      return 'error';
    case 'pending_verification':
      return 'processing';
    default:
      return 'default';
  }
}

export function verificationColor(status: VerificationStatus | null): string {
  switch (status) {
    case 'verified':
      return 'success';
    case 'rejected':
      return 'error';
    case 'pending':
      return 'processing';
    default:
      return 'default';
  }
}

/** Timeline dot colour of a certification state. */
export function certificationDotColor(state: CertificationState): 'green' | 'orange' | 'red' | 'blue' | 'gray' {
  switch (state) {
    case 'valid':
      return 'green';
    case 'expiring_soon':
      return 'orange';
    case 'expired':
    case 'missing':
      return 'red';
    case 'pending_verification':
      return 'blue';
    default:
      return 'gray';
  }
}

export interface ExpiryCountdown {
  /** Translation key of the sentence. */
  key: string;
  /** Absolute number of days for the `{{days}}` placeholder. */
  days: number;
}

/** The expiry countdown sentence of a certification, from the days left the API computed. */
export function expiryCountdown(daysLeft: number | null): ExpiryCountdown {
  if (daysLeft === null) {
    return { key: `${KEY}.cert.noExpiry`, days: 0 };
  }
  if (daysLeft === 0) {
    return { key: `${KEY}.cert.expiresToday`, days: 0 };
  }
  return daysLeft > 0
    ? { key: `${KEY}.cert.daysLeft`, days: daysLeft }
    : { key: `${KEY}.cert.expiredAgo`, days: Math.abs(daysLeft) };
}

/** Certifications ordered by expiry (those without an expiry date last) for the timeline. */
export function timelineOrder(certifications: readonly Certification[]): Certification[] {
  return [...certifications].sort((a, b) => {
    if (a.expires_at === b.expires_at) {
      return a.document_type.localeCompare(b.document_type);
    }
    if (a.expires_at === null) {
      return 1;
    }
    if (b.expires_at === null) {
      return -1;
    }
    return a.expires_at.localeCompare(b.expires_at);
  });
}

/** Whether a document type is a known catalog code (otherwise its label is the code itself). */
export function documentTypeKey(type: string): string {
  return `${KEY}.docType.${type}`;
}

/** The translation key a validation message of the API stands for, or null when it is plain text. */
export function messageKeyOf(message: string | null | undefined): string | null {
  return message && message.startsWith(`${KEY}.`) ? message : null;
}

/** First message per field of a 422 body of the API. */
export function fieldErrors(err: unknown): Record<string, string> {
  const result: Record<string, string> = {};
  const errors = (err as { error?: { errors?: Record<string, string[]> } } | null)?.error?.errors;
  if (errors) {
    for (const [field, messages] of Object.entries(errors)) {
      if (Array.isArray(messages) && messages[0]) {
        result[field] = messages[0];
      }
    }
  }
  return result;
}

/**
 * Binds the field errors of the API to the matching controls (dotted paths such as `addresses.0.street` resolve through
 * the form arrays). Returns the messages of the fields the form does not have.
 */
export function applyFieldErrors(form: AbstractControl, errors: Readonly<Record<string, string>>): string[] {
  const unmapped: string[] = [];
  for (const [field, message] of Object.entries(errors)) {
    const control = form.get(field);
    if (control) {
      control.setErrors({ serverError: message });
      control.markAsTouched();
    } else {
      unmapped.push(message);
    }
  }
  return unmapped;
}

export function isForbidden(err: unknown): boolean {
  return (err as { status?: number } | null)?.status === 403;
}

/** `YYYY-MM-DD` of a date in local time; null for no date. */
export function toIsoDate(date: Date | null | undefined): string | null {
  if (!date) {
    return null;
  }
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The local date of a `YYYY-MM-DD` (or ISO timestamp) string; null when empty or invalid. */
export function fromIsoDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) {
    return null;
  }
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** A QR-IBAN goes with a QR reference (QRR); a normal IBAN with a creditor reference (SCOR) or none. */
export function qrReferenceConsistent(
  isQrIban: boolean | null | undefined,
  reference: QrReferenceType | null | undefined,
): boolean {
  if (isQrIban === null || isQrIban === undefined || !reference) {
    return true;
  }
  return isQrIban ? reference === 'QRR' : reference !== 'QRR';
}

/** The reference type a valid IBAN suggests. */
export function suggestedQrReference(isQrIban: boolean): QrReferenceType {
  return isQrIban ? 'QRR' : 'SCOR';
}

/** Withholding tax of a gross amount: gross x taxable base % x rate %, rounded to cents. */
export function withholdingAmount(gross: number, ratePercent: number, basePercent: number): number {
  return Math.round(gross * (basePercent / 100) * (ratePercent / 100) * 100) / 100;
}

export function blankToNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

/** Values of the master data form. */
export interface ProfileFormValue {
  country_code: SupplierCountry;
  legal_name: string;
  trade_name: string;
  supplier_type: SupplierType | null;
  qualification_status: MasterStatus;
  qualification_review_date: Date | null;
  qualification_notes: string;
  currency: string;
  payment_terms_code: string;
  incoterms: string;
  default_payment_method: string;
  minimum_order_value: number | null;
  lead_time_days: number | null;
  uid_number: string;
  ch_vat_liable: boolean;
  ch_vat_rate: number | null;
  avs_status: string | null;
  suva_number: string;
  suva_status: string | null;
  legal_form: string;
  legal_seat: string;
  iban: string;
  qr_reference_type: QrReferenceType | null;
  bic: string;
  clearing_number: string;
  partita_iva: string;
  codice_fiscale: string;
  sdi_code: string;
  pec_email: string;
  regime_fiscale: string | null;
  split_payment: boolean;
  withholding_enabled: boolean;
  withholding_rate: number | null;
  withholding_taxable_base_percent: number | null;
  withholding_reason_code: string | null;
  pension_fund_enabled: boolean;
  pension_fund_type: string | null;
  pension_fund_rate: number | null;
  virtual_stamp_duty: boolean;
  addresses: SupplierAddress[];
  contacts: SupplierContact[];
}

const str = (value: string | null | undefined): string => value ?? '';

/** The form value of a loaded profile; a supplier without a master profile starts from the procurement data. */
export function profileToFormValue(source: SupplierProfile): ProfileFormValue {
  const p = source.profile;
  const country: SupplierCountry = p?.country_code ?? 'CH';
  const master: MasterStatus = source.master_status;

  return {
    country_code: country,
    legal_name: str(p?.legal_name) || source.company_name,
    trade_name: str(p?.trade_name),
    supplier_type: p?.supplier_type ?? 'goods',
    qualification_status: master,
    qualification_review_date: fromIsoDate(source.qualification_review_date),
    qualification_notes: '',
    currency: source.currency || (country === 'CH' ? 'CHF' : 'EUR'),
    payment_terms_code: str(source.payment_terms_code),
    incoterms: str(source.incoterms),
    default_payment_method: str(p?.default_payment_method),
    minimum_order_value: toNumber(p?.minimum_order_value),
    lead_time_days: p?.lead_time_days ?? null,
    uid_number: str(p?.uid_number),
    ch_vat_liable: p?.ch_vat_liable ?? true,
    ch_vat_rate: toNumber(p?.ch_vat_rate),
    avs_status: p?.avs_status ?? null,
    suva_number: str(p?.suva_number),
    suva_status: p?.suva_status ?? null,
    legal_form: str(p?.legal_form),
    legal_seat: str(p?.legal_seat),
    iban: str(p?.iban),
    qr_reference_type: p?.qr_reference_type ?? null,
    bic: str(p?.bic),
    clearing_number: str(p?.clearing_number),
    partita_iva: str(p?.partita_iva) || (country === 'IT' ? str(source.vat_number) : ''),
    codice_fiscale: str(p?.codice_fiscale) || (country === 'IT' ? str(source.fiscal_code) : ''),
    sdi_code: str(p?.sdi_code),
    pec_email: str(p?.pec_email),
    regime_fiscale: p?.regime_fiscale ?? null,
    split_payment: p?.split_payment ?? false,
    withholding_enabled: p?.withholding_enabled ?? false,
    withholding_rate: toNumber(p?.withholding_rate),
    withholding_taxable_base_percent: toNumber(p?.withholding_taxable_base_percent),
    withholding_reason_code: p?.withholding_reason_code ?? null,
    pension_fund_enabled: p?.pension_fund_enabled ?? false,
    pension_fund_type: p?.pension_fund_type ?? null,
    pension_fund_rate: toNumber(p?.pension_fund_rate),
    virtual_stamp_duty: p?.virtual_stamp_duty ?? false,
    addresses: source.addresses.map((address) => ({ ...address })),
    contacts: source.contacts.map((contact) => ({ ...contact })),
  };
}

/**
 * The request body of a form value: blank texts become null and only the fields of the selected country (and of the
 * enabled withholding / pension fund blocks) are sent, so a switch of country never submits stale data.
 */
export function buildProfileInput(value: ProfileFormValue): SupplierProfileInput {
  const input: SupplierProfileInput = {
    country_code: value.country_code,
    legal_name: value.legal_name.trim(),
    trade_name: blankToNull(value.trade_name),
    supplier_type: value.supplier_type ?? 'goods',
    qualification_status: value.qualification_status,
    qualification_review_date: toIsoDate(value.qualification_review_date),
    qualification_notes: blankToNull(value.qualification_notes),
    payment_terms_code: blankToNull(value.payment_terms_code),
    incoterms: blankToNull(value.incoterms),
    default_payment_method: blankToNull(value.default_payment_method),
    minimum_order_value: value.minimum_order_value,
    lead_time_days: value.lead_time_days,
    addresses: value.addresses.map(cleanAddress),
    contacts: value.contacts.map(cleanContact),
  };

  const currency = value.currency.trim().toUpperCase();
  if (currency.length === 3) {
    input.currency = currency;
  }

  if (value.country_code === 'CH') {
    Object.assign(input, {
      uid_number: blankToNull(value.uid_number),
      ch_vat_liable: value.ch_vat_liable,
      ch_vat_rate: value.ch_vat_liable ? value.ch_vat_rate : null,
      avs_status: value.avs_status,
      suva_number: blankToNull(value.suva_number),
      suva_status: value.suva_status,
      legal_form: blankToNull(value.legal_form),
      legal_seat: blankToNull(value.legal_seat),
      iban: blankToNull(value.iban),
      qr_reference_type: blankToNull(value.iban) === null ? null : value.qr_reference_type,
      bic: blankToNull(value.bic),
      clearing_number: blankToNull(value.clearing_number),
    });
    return input;
  }

  Object.assign(input, {
    partita_iva: blankToNull(value.partita_iva),
    codice_fiscale: blankToNull(value.codice_fiscale),
    sdi_code: blankToNull(value.sdi_code),
    pec_email: blankToNull(value.pec_email),
    regime_fiscale: value.regime_fiscale,
    split_payment: value.split_payment,
    withholding_enabled: value.withholding_enabled,
    withholding_rate: value.withholding_enabled ? value.withholding_rate : null,
    withholding_taxable_base_percent: value.withholding_enabled
      ? value.withholding_taxable_base_percent
      : null,
    withholding_reason_code: value.withholding_enabled ? value.withholding_reason_code : null,
    pension_fund_enabled: value.pension_fund_enabled,
    pension_fund_type: value.pension_fund_enabled ? value.pension_fund_type : null,
    pension_fund_rate: value.pension_fund_enabled ? value.pension_fund_rate : null,
    virtual_stamp_duty: value.virtual_stamp_duty,
    iban: blankToNull(value.iban),
    bic: blankToNull(value.bic),
  });
  return input;
}

function cleanAddress(address: SupplierAddress): SupplierAddress {
  return {
    address_type: address.address_type,
    street: address.street.trim(),
    postal_code: address.postal_code.trim(),
    city: address.city.trim(),
    province: blankToNull(address.province),
    country_code: address.country_code.trim().toUpperCase(),
    is_primary: address.is_primary,
  };
}

function cleanContact(contact: SupplierContact): SupplierContact {
  return {
    contact_type: contact.contact_type,
    name: contact.name.trim(),
    email: blankToNull(contact.email),
    phone: blankToNull(contact.phone),
    job_title: blankToNull(contact.job_title),
    is_primary: contact.is_primary,
  };
}

/** Questions grouped by ESG pillar, in the order E, S, G, C; pillars without questions are left out. */
export function groupByPillar(
  questions: readonly EsgQuestion[],
): { pillar: EsgPillar; questions: EsgQuestion[] }[] {
  return ESG_PILLARS.map((pillar) => ({
    pillar,
    questions: questions.filter((question) => question.pillar === pillar),
  })).filter((group) => group.questions.length > 0);
}

/** A local answer of the questionnaire form. */
export interface LocalAnswer {
  value: EsgAnswerValue | EsgAnswerValue[] | null;
  evidence: string | null;
}

/** The local answer a stored answer stands for (the API stores every value as a list). */
export function localAnswerOf(question: EsgQuestion): LocalAnswer {
  const stored = question.answer?.value ?? null;
  const evidence = question.answer?.evidence_attachment_id ?? null;

  if (stored === null || stored.length === 0) {
    return { value: null, evidence };
  }
  if (question.question_type === 'multiple_choice') {
    return { value: stored, evidence };
  }
  return { value: stored[0] ?? null, evidence };
}

/** The request entry of an answer; a file question is answered by its evidence. */
export function buildAnswerInput(question: EsgQuestion, answer: LocalAnswer): AnswerInput {
  const value = question.question_type === 'file' ? (answer.evidence ? true : null) : answer.value;
  return {
    question_id: question.id,
    value,
    evidence_attachment_id: answer.evidence,
  };
}

export function isAnswered(question: EsgQuestion, answer: LocalAnswer | undefined): boolean {
  if (!answer) {
    return false;
  }
  if (question.question_type === 'file') {
    return answer.evidence !== null;
  }
  if (Array.isArray(answer.value)) {
    return answer.value.length > 0;
  }
  return answer.value !== null && answer.value !== '';
}

/** Whether a numeric answer is within the bounds of the question. */
export function numericInRange(question: EsgQuestion, value: number | null): boolean {
  if (value === null || !question.numeric_rules) {
    return true;
  }
  return value >= question.numeric_rules.min && value <= question.numeric_rules.max;
}

export interface QuestionnaireProgress {
  requiredTotal: number;
  requiredAnswered: number;
  evidenceMissing: number;
  complete: boolean;
}

/** Progress of the required questions and the missing evidence, from the local answers. */
export function questionnaireProgress(
  questions: readonly EsgQuestion[],
  answers: Readonly<Record<string, LocalAnswer>>,
): QuestionnaireProgress {
  const required = questions.filter((question) => question.is_required);
  const requiredAnswered = required.filter((question) =>
    isAnswered(question, answers[question.id]),
  ).length;
  const evidenceMissing = questions.filter(
    (question) => question.requires_evidence && !answers[question.id]?.evidence,
  ).length;

  return {
    requiredTotal: required.length,
    requiredAnswered,
    evidenceMissing,
    complete: requiredAnswered === required.length && evidenceMissing === 0,
  };
}

/** Whether an onboarding in this status still accepts answers. */
export function onboardingEditable(status: string): boolean {
  return status === 'draft' || status === 'in_progress';
}

export type EligibilityState = 'ok' | 'warn' | 'overridden' | 'blocked';

/** The state of a purchase order stage evaluation, for the banner colour. */
export function eligibilityState(evaluation: PoEvaluation): EligibilityState {
  if (evaluation.issues.length === 0) {
    return 'ok';
  }
  if (evaluation.override !== null) {
    return 'overridden';
  }
  return evaluation.eligible ? 'warn' : 'blocked';
}

export function eligibilityAlertType(state: EligibilityState): 'success' | 'warning' | 'error' | 'info' {
  switch (state) {
    case 'ok':
      return 'success';
    case 'warn':
      return 'warning';
    case 'overridden':
      return 'info';
    default:
      return 'error';
  }
}

export function issueKey(code: BlockIssueCode | string): string {
  return `${KEY}.issue.${code}`;
}

/** The sum of the four rating weights; a string or an empty input counts as zero. */
export function weightsSum(
  weights: Readonly<Record<'weight_otif' | 'weight_quality' | 'weight_price' | 'weight_compliance', number | null>>,
): number {
  return (
    (weights.weight_otif ?? 0) +
    (weights.weight_quality ?? 0) +
    (weights.weight_price ?? 0) +
    (weights.weight_compliance ?? 0)
  );
}

export function weightsValid(
  weights: Readonly<Record<'weight_otif' | 'weight_quality' | 'weight_price' | 'weight_compliance', number | null>>,
): boolean {
  return weightsSum(weights) === 100;
}

/** Tier thresholds must descend: A above B above C. */
export function tiersOrdered(a: number | null, b: number | null, c: number | null): boolean {
  return a !== null && b !== null && c !== null && a > b && b > c;
}

/** Alert days as the API expects them: unique, integers 0-365, newest first. */
export function normaliseAlertDays(days: readonly (number | null)[]): number[] {
  const valid = days.filter(
    (day): day is number => day !== null && Number.isInteger(day) && day >= 0 && day <= 365,
  );
  return [...new Set(valid)].sort((a, b) => b - a);
}

export function weightKey(component: RatingComponent): keyof RatingSettings {
  return `weight_${component}` as keyof RatingSettings;
}

export function activeFilterCount(filters: RegistryFilters): number {
  return Object.values(filters).filter((value) => value !== undefined && value !== null && value !== '').length;
}

export interface ChartPoint {
  x: number;
  y: number;
  snapshot: RatingSnapshot;
}

/** Points of the score history for an SVG line chart (score 0-100 up, oldest first on the left). */
export function chartPoints(
  history: readonly RatingSnapshot[],
  width: number,
  height: number,
  padding = 12,
): ChartPoint[] {
  const ordered = [...history].sort((a, b) => a.calculated_at.localeCompare(b.calculated_at));
  const innerW = width - padding * 2;
  const innerH = height - padding * 2;

  return ordered.map((snapshot, index) => ({
    x: padding + (ordered.length === 1 ? innerW / 2 : (index / (ordered.length - 1)) * innerW),
    y: padding + innerH - (Math.min(100, Math.max(0, snapshot.score)) / 100) * innerH,
    snapshot,
  }));
}

export function polyline(points: readonly ChartPoint[]): string {
  return points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
}

/** Download name of the registry export. */
export function exportFileName(format: string, now: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  return `supplier-registry-${stamp}.${format}`;
}
