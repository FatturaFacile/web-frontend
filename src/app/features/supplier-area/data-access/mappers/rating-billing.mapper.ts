import {
  AgreementStatus,
  FiscalRegime,
  SelfBillingAgreement,
  SelfBillingDocument,
} from '../../domain/billing.model';
import { BlockReason } from '../../domain/qualification.model';
import {
  HintSeverity,
  RATING_KPI_KEYS,
  RatingHint,
  RatingKpi,
  RatingKpiKey,
  RatingTier,
  VendorRating,
} from '../../domain/rating.model';
import {
  AgreementDto,
  BillingDocumentDto,
  RatingHintDto,
  RatingKpiDto,
  VendorRatingDto,
} from '../dto/supplier-area.dto';
import { oneOf, oneOfOrNull, toNumber, toNumberOr } from './mapper.utils';

const TIERS: readonly RatingTier[] = ['A', 'B', 'C', 'BLOCKED'];
const SEVERITIES: readonly HintSeverity[] = ['info', 'medium', 'high', 'critical'];
const BLOCK_REASONS: readonly BlockReason[] = ['missing', 'rejected', 'expired'];
const AGREEMENT_STATUSES: readonly AgreementStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'ACTIVE',
  'SUSPENDED',
  'EXPIRED',
  'TERMINATED',
];
const REGIMES: readonly FiscalRegime[] = ['IT', 'CH'];

function toKpi(dto: RatingKpiDto): RatingKpi | null {
  const key = oneOfOrNull<RatingKpiKey>(dto.key?.toLowerCase(), RATING_KPI_KEYS);
  if (key === null) {
    return null;
  }
  const sample: Record<string, number> = {};
  for (const [name, value] of Object.entries(dto.sample ?? {})) {
    const number = toNumber(value);
    if (number !== null) {
      sample[name] = number;
    }
  }
  return {
    key,
    value: toNumber(dto.value),
    weight: toNumberOr(dto.weight, 0),
    effectiveWeight: toNumber(dto.effective_weight),
    dataAvailable: dto.data_available === true,
    sample,
  };
}

function toHint(dto: RatingHintDto): RatingHint {
  const params: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(dto.params ?? {})) {
    if (value !== null && value !== undefined) {
      params[name] = value;
    }
  }
  return {
    code: dto.code,
    kpi: oneOfOrNull<RatingKpiKey>(dto.kpi?.toLowerCase(), RATING_KPI_KEYS),
    severity: oneOf(dto.severity?.toLowerCase(), SEVERITIES, 'info'),
    params,
    message: dto.message ?? '',
  };
}

export function toVendorRating(dto: VendorRatingDto): VendorRating {
  const thresholds = dto.thresholds;
  return {
    rated: dto.rated === true,
    tier: oneOfOrNull(dto.tier?.toUpperCase(), TIERS),
    totalScore: toNumber(dto.total_score),
    previousTier: oneOfOrNull(dto.previous_tier?.toUpperCase(), TIERS),
    scoreDelta: toNumber(dto.score_delta),
    periodFrom: dto.period_from ?? null,
    periodTo: dto.period_to ?? null,
    computedAt: dto.computed_at ?? null,
    thresholds: thresholds
      ? { a: toNumberOr(thresholds.a, 0), b: toNumberOr(thresholds.b, 0), c: toNumberOr(thresholds.c, 0) }
      : null,
    kpis: (dto.kpis ?? []).map(toKpi).filter((kpi): kpi is RatingKpi => kpi !== null),
    blockingReasons: (dto.blocking_reasons ?? []).map((reason) => ({
      requirementId: reason.requirement_id,
      code: reason.code,
      reason: oneOf(reason.reason, BLOCK_REASONS, 'missing'),
    })),
    hints: (dto.hints ?? []).map(toHint),
  };
}

export function toAgreement(dto: AgreementDto): SelfBillingAgreement {
  return {
    id: dto.id,
    agreementNumber: dto.agreement_number,
    status: oneOf(dto.status?.toUpperCase(), AGREEMENT_STATUSES, 'DRAFT'),
    fiscalRegime: oneOf(dto.fiscal_regime?.toUpperCase(), REGIMES, 'IT'),
    documentType: dto.document_type ?? null,
    sourceType: dto.source_type,
    frequency: dto.frequency,
    effectiveFrom: dto.effective_from ?? null,
    effectiveTo: dto.effective_to ?? null,
    currency: dto.currency,
    documentLanguage: dto.document_language ?? null,
    paymentTermsDays: dto.payment_terms_days ?? null,
    numberingPrefix: dto.numbering_prefix ?? null,
    isAccepted: dto.is_accepted === true,
    acceptedAt: dto.accepted_at ?? null,
    acceptanceSignedOn: dto.acceptance_signed_on ?? null,
    acceptanceReference: dto.acceptance_reference ?? null,
    canAccept: dto.can_accept === true,
  };
}

export function toBillingDocument(dto: BillingDocumentDto): SelfBillingDocument {
  return {
    id: dto.id,
    agreementId: dto.agreement_id,
    agreementNumber: dto.agreement_number,
    fiscalRegime: oneOf(dto.fiscal_regime?.toUpperCase(), REGIMES, 'IT'),
    documentType: dto.document_type ?? null,
    documentNumber: dto.document_number ?? null,
    documentDate: dto.document_date ?? null,
    periodFrom: dto.period_from ?? null,
    periodTo: dto.period_to ?? null,
    currency: dto.currency,
    documentLanguage: dto.document_language ?? null,
    totalNet: toNumberOr(dto.total_net, 0),
    totalTax: toNumberOr(dto.total_tax, 0),
    totalGross: toNumberOr(dto.total_gross, 0),
    vatBreakdown: (dto.vat_breakdown ?? []).map((line) => ({
      rate: toNumberOr(line.rate, 0),
      nature: line.nature ?? null,
      legalReference: line.legal_reference ?? null,
      taxable: toNumberOr(line.taxable, 0),
      tax: toNumberOr(line.tax, 0),
    })),
    paymentReference: dto.payment_reference ?? null,
    paymentDueDate: dto.payment_due_date ?? null,
    issuedAt: dto.issued_at ?? null,
    sdiStatus: dto.sdi_status ?? null,
    hasXml: dto.downloads?.xml === true,
    hasPdf: dto.downloads?.pdf === true,
    lines: (dto.lines ?? []).map((line) => ({
      lineNumber: line.line_number,
      sourceReference: line.source_reference ?? null,
      description: line.description,
      quantity: toNumberOr(line.quantity, 0),
      uom: line.uom ?? null,
      unitPrice: toNumberOr(line.unit_price, 0),
      netAmount: toNumberOr(line.net_amount, 0),
      vatRate: toNumberOr(line.vat_rate, 0),
      performanceDate: line.performance_date ?? null,
    })),
  };
}
