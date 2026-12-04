import {
  ACCEPTANCE_SOURCES,
  ACTOR_TYPES,
  Agreement,
  AGREEMENT_STATUSES,
  AgreementInput,
  DOCUMENT_LANGUAGES,
  DOCUMENT_TYPES,
  FISCAL_REGIMES,
  FREQUENCIES,
  HistoryEvent,
  Run,
  RUN_STATUSES,
  RUN_TRIGGERS,
  RunLine,
  RunPreview,
  RunRequest,
  SDI_STATUSES,
  SOURCE_TYPES,
  SourceGroup,
  SourceItem,
  VatBreakdownLine,
} from '@domain/supplier-portal/self-billing.models';
import { oneOf } from './qualification.mapper';
import {
  AgreementBody,
  AgreementDto,
  HistoryEventDto,
  RunBody,
  RunDto,
  RunLineDto,
  RunPreviewDto,
  SourceGroupDto,
  SourceItemDto,
  VatBreakdownDto,
} from './self-billing.dto';
import { num, numOrNull, text } from './wire.utils';

function optional<T extends string>(known: readonly T[], value: string | null | undefined): T | null {
  return known.find((candidate) => candidate === value) ?? null;
}

export function mapAgreement(dto: AgreementDto): Agreement {
  return {
    id: dto.id,
    agreementNumber: dto.agreement_number,
    supplierId: dto.supplier_id,
    supplierName: dto.supplier_name ?? null,
    status: oneOf(AGREEMENT_STATUSES, dto.status, 'DRAFT'),
    fiscalRegime: oneOf(FISCAL_REGIMES, dto.fiscal_regime, 'IT'),
    documentType: optional(DOCUMENT_TYPES, dto.document_type),
    sourceType: oneOf(SOURCE_TYPES, dto.source_type, 'RECEIPTS'),
    frequency: oneOf(FREQUENCIES, dto.frequency, 'MANUAL'),
    effectiveFrom: dto.effective_from,
    effectiveTo: dto.effective_to ?? null,
    series: {
      prefix: dto.series.prefix,
      nextNumber: dto.series.next_number,
      year: dto.series.year ?? null,
      yearlyReset: dto.series.yearly_reset,
      padding: dto.series.padding,
    },
    currency: dto.currency,
    documentLanguage: optional(DOCUMENT_LANGUAGES, dto.document_language),
    supplierFiscalRegime: dto.supplier_fiscal_regime ?? null,
    defaultVatRate: numOrNull(dto.default_vat_rate),
    defaultVatNature: dto.default_vat_nature ?? null,
    vatLegalReference: dto.vat_legal_reference ?? null,
    paymentTermsDays: dto.payment_terms_days ?? 0,
    paymentTermsCode: dto.payment_terms_code ?? null,
    acceptance: {
      isAccepted: dto.acceptance?.is_accepted ?? false,
      source: optional(ACCEPTANCE_SOURCES, dto.acceptance?.source),
      signedOn: dto.acceptance?.signed_on ?? null,
      reference: dto.acceptance?.reference ?? null,
      hasDocument: dto.acceptance?.has_document ?? false,
      acceptedAt: dto.acceptance?.accepted_at ?? null,
      acceptedIp: dto.acceptance?.accepted_ip ?? null,
    },
    createdBy: dto.created_by ?? null,
    submittedBy: dto.submitted_by ?? null,
    submittedAt: dto.submitted_at ?? null,
    decidedBy: dto.decided_by ?? null,
    decidedAt: dto.decided_at ?? null,
    statusReason: dto.status_reason ?? null,
    lastPeriodTo: dto.last_period_to ?? null,
    nextRunOn: dto.next_run_on ?? null,
    lastRunAt: dto.last_run_at ?? null,
    notes: dto.notes ?? null,
  };
}

/** Body of a create or a full replace: only what the regime allows is sent (no document type for Switzerland). */
export function toAgreementBody(input: AgreementInput): AgreementBody {
  const body: AgreementBody = {
    supplier_id: input.supplierId,
    fiscal_regime: input.fiscalRegime,
    source_type: input.sourceType,
    frequency: input.frequency,
    effective_from: input.effectiveFrom,
    effective_to: input.effectiveTo || null,
    series_prefix: input.seriesPrefix.trim(),
    series_yearly_reset: input.seriesYearlyReset,
    series_padding: input.seriesPadding,
    currency: input.currency.trim().toUpperCase(),
    document_language: input.documentLanguage,
    payment_terms_days: input.paymentTermsDays,
  };
  if (input.agreementNumber?.trim()) {
    body.agreement_number = input.agreementNumber.trim();
  }
  if (input.fiscalRegime === 'IT' && input.documentType) {
    body.document_type = input.documentType;
  }
  if (input.seriesStartNumber !== null) {
    body.series_start_number = input.seriesStartNumber;
  }
  if (input.supplierFiscalRegime?.trim()) {
    body.supplier_fiscal_regime = input.supplierFiscalRegime.trim();
  }
  if (input.defaultVatRate !== null) {
    body.default_vat_rate = input.defaultVatRate;
  }
  if (input.defaultVatNature?.trim()) {
    body.default_vat_nature = input.defaultVatNature.trim();
  }
  if (input.vatLegalReference?.trim()) {
    body.vat_legal_reference = input.vatLegalReference.trim();
  }
  if (input.paymentTermsCode?.trim()) {
    body.payment_terms_code = input.paymentTermsCode.trim();
  }
  if (input.notes?.trim()) {
    body.notes = input.notes.trim();
  }
  return body;
}

export function mapSourceItem(dto: SourceItemDto): SourceItem {
  return {
    kind: dto.kind,
    sourceId: dto.source_id,
    headerId: dto.header_id ?? null,
    reference: dto.reference ?? null,
    description: dto.description ?? null,
    quantity: num(dto.quantity),
    uom: dto.uom ?? null,
    unitPrice: text(dto.unit_price),
    netAmount: text(dto.net_amount),
    vatRate: num(dto.vat_rate),
    vatNature: dto.vat_nature ?? null,
    performanceDate: dto.performance_date ?? null,
    currency: dto.currency,
  };
}

export function mapSourceGroup(dto: SourceGroupDto): SourceGroup {
  return {
    agreementId: dto.agreement_id,
    agreementNumber: dto.agreement_number,
    supplierId: dto.supplier_id,
    sourceType: oneOf(SOURCE_TYPES, dto.source_type, 'RECEIPTS'),
    currency: dto.currency,
    items: (dto.items ?? []).map(mapSourceItem),
  };
}

function mapVat(dto: VatBreakdownDto): VatBreakdownLine {
  return {
    rate: num(dto.rate),
    nature: dto.nature ?? null,
    legalReference: dto.legal_reference ?? null,
    taxable: text(dto.taxable),
    tax: text(dto.tax),
  };
}

export function mapPreview(dto: RunPreviewDto): RunPreview {
  return {
    agreementId: dto.agreement_id,
    supplierId: dto.supplier_id,
    periodFrom: dto.period_from,
    periodTo: dto.period_to,
    currency: dto.currency,
    lineCount: dto.line_count ?? 0,
    items: (dto.items ?? []).map(mapSourceItem),
    totalNet: text(dto.total_net),
    totalTax: text(dto.total_tax),
    totalGross: text(dto.total_gross),
    vatBreakdown: (dto.vat_breakdown ?? []).map(mapVat),
  };
}

function mapRunLine(dto: RunLineDto): RunLine {
  return {
    lineNumber: dto.line_number,
    sourceKind: dto.source_kind,
    sourceId: dto.source_id,
    sourceReference: dto.source_reference ?? null,
    description: dto.description ?? null,
    quantity: num(dto.quantity),
    uom: dto.uom ?? null,
    unitPrice: text(dto.unit_price),
    netAmount: text(dto.net_amount),
    vatRate: num(dto.vat_rate),
    vatNature: dto.vat_nature ?? null,
    performanceDate: dto.performance_date ?? null,
  };
}

export function mapRun(dto: RunDto): Run {
  return {
    id: dto.id,
    agreementId: dto.agreement_id,
    agreementNumber: dto.agreement_number,
    supplierId: dto.supplier_id,
    supplierName: dto.supplier_name ?? null,
    status: oneOf(RUN_STATUSES, dto.status, 'DRAFT'),
    trigger: oneOf(RUN_TRIGGERS, dto.trigger, 'MANUAL'),
    fiscalRegime: oneOf(FISCAL_REGIMES, dto.fiscal_regime, 'IT'),
    documentType: optional(DOCUMENT_TYPES, dto.document_type),
    sourceType: oneOf(SOURCE_TYPES, dto.source_type, 'RECEIPTS'),
    periodFrom: dto.period_from,
    periodTo: dto.period_to,
    currency: dto.currency,
    documentLanguage: optional(DOCUMENT_LANGUAGES, dto.document_language),
    documentNumber: dto.document_number ?? null,
    documentDate: dto.document_date ?? null,
    lineCount: dto.line_count ?? 0,
    totalNet: text(dto.total_net),
    totalTax: text(dto.total_tax),
    totalGross: text(dto.total_gross),
    vatBreakdown: (dto.vat_breakdown ?? []).map(mapVat),
    paymentReference: dto.payment_reference ?? null,
    paymentDueDate: dto.payment_due_date ?? null,
    artifacts: {
      hasXml: dto.artifacts?.has_xml ?? false,
      hasPdf: dto.artifacts?.has_pdf ?? false,
      xmlSha256: dto.artifacts?.xml_sha256 ?? null,
      pdfSha256: dto.artifacts?.pdf_sha256 ?? null,
      generationCount: dto.artifacts?.generation_count ?? 0,
    },
    sdi: dto.sdi
      ? {
          fileName: dto.sdi.file_name ?? null,
          identifier: dto.sdi.identifier ?? null,
          status: optional(SDI_STATUSES, dto.sdi.status),
          sentAt: dto.sdi.sent_at ?? null,
          outcomeAt: dto.sdi.outcome_at ?? null,
          error: dto.sdi.error ?? null,
        }
      : null,
    generatedAt: dto.generated_at ?? null,
    issuedAt: dto.issued_at ?? null,
    cancelledAt: dto.cancelled_at ?? null,
    cancelReason: dto.cancel_reason ?? null,
    createdAt: dto.created_at ?? null,
    lines: (dto.lines ?? []).map(mapRunLine),
  };
}

export function toRunBody(request: RunRequest): RunBody {
  const body: RunBody = { agreement_id: request.agreementId, period_from: request.periodFrom, period_to: request.periodTo };
  if (request.sourceIds.length > 0) {
    body.source_ids = request.sourceIds;
  }
  if (request.generate !== undefined) {
    body.generate = request.generate;
  }
  return body;
}

export function mapHistoryEvent(dto: HistoryEventDto): HistoryEvent {
  return {
    id: dto.id,
    event: dto.event,
    fromStatus: dto.from_status ?? null,
    toStatus: dto.to_status ?? null,
    actorId: dto.actor_id ?? null,
    actorType: optional(ACTOR_TYPES, dto.actor_type),
    payload: dto.payload ?? null,
    createdAt: dto.created_at ?? null,
  };
}
