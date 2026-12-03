/** Self-billing on behalf of the supplier: agreements, runs, billable sources and their history. */

export const FISCAL_REGIMES = ['IT', 'CH'] as const;
export type FiscalRegime = (typeof FISCAL_REGIMES)[number];

export const DOCUMENT_TYPES = ['TD01', 'TD20'] as const;
export type SbDocumentType = (typeof DOCUMENT_TYPES)[number];

export const SOURCE_TYPES = ['RECEIPTS', 'SAL'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const FREQUENCIES = ['MANUAL', 'WEEKLY', 'MONTHLY', 'QUARTERLY'] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export const AGREEMENT_STATUSES = ['DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'EXPIRED', 'TERMINATED'] as const;
export type AgreementStatus = (typeof AGREEMENT_STATUSES)[number];

export const RUN_STATUSES = ['DRAFT', 'GENERATED', 'ISSUED', 'CANCELLED'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const SDI_STATUSES = ['SENT', 'DELIVERED', 'ACCEPTED', 'REJECTED', 'FAILED'] as const;
export type SdiStatus = (typeof SDI_STATUSES)[number];

/** Outcomes a user can record for an issued Italian run. */
export const SDI_OUTCOMES = ['DELIVERED', 'ACCEPTED', 'REJECTED'] as const;
export type SdiOutcome = (typeof SDI_OUTCOMES)[number];

export const RUN_TRIGGERS = ['MANUAL', 'SCHEDULED'] as const;
export type RunTrigger = (typeof RUN_TRIGGERS)[number];

export const ACCEPTANCE_SOURCES = ['MANUAL', 'PORTAL'] as const;
export type AcceptanceSource = (typeof ACCEPTANCE_SOURCES)[number];

export const ACTOR_TYPES = ['USER', 'SUPPLIER', 'SYSTEM'] as const;
export type ActorType = (typeof ACTOR_TYPES)[number];

export const DOCUMENT_LANGUAGES = ['it', 'de', 'fr', 'en'] as const;
export type DocumentLanguage = (typeof DOCUMENT_LANGUAGES)[number];

/** Events of the history of an agreement or a run (`SELF_BILLING.EVENT.<UPPERCASE>`). */
export const HISTORY_EVENTS = [
  'agreement_created',
  'agreement_updated',
  'agreement_deleted',
  'agreement_submitted',
  'agreement_approved',
  'agreement_rejected',
  'agreement_suspended',
  'agreement_resumed',
  'agreement_terminated',
  'agreement_expired',
  'acceptance_recorded',
  'acceptance_electronic',
  'run_created',
  'run_generated',
  'run_regenerated',
  'run_issued',
  'run_cancelled',
  'sdi_failed',
  'sdi_delivered',
  'sdi_accepted',
  'sdi_rejected',
] as const;

export type DownloadFormat = 'xml' | 'pdf' | 'json';

export interface AgreementSeries {
  prefix: string;
  nextNumber: number;
  year: number | null;
  yearlyReset: boolean;
  padding: number;
}

export interface AgreementAcceptance {
  isAccepted: boolean;
  source: AcceptanceSource | null;
  signedOn: string | null;
  reference: string | null;
  hasDocument: boolean;
  acceptedAt: string | null;
  acceptedIp: string | null;
}

export interface Agreement {
  id: string;
  agreementNumber: string;
  supplierId: string;
  supplierName: string | null;
  status: AgreementStatus;
  fiscalRegime: FiscalRegime;
  documentType: SbDocumentType | null;
  sourceType: SourceType;
  frequency: Frequency;
  effectiveFrom: string;
  effectiveTo: string | null;
  series: AgreementSeries;
  currency: string;
  documentLanguage: DocumentLanguage | null;
  supplierFiscalRegime: string | null;
  defaultVatRate: number | null;
  defaultVatNature: string | null;
  vatLegalReference: string | null;
  paymentTermsDays: number;
  paymentTermsCode: string | null;
  acceptance: AgreementAcceptance;
  createdBy: string | null;
  submittedBy: string | null;
  submittedAt: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  statusReason: string | null;
  lastPeriodTo: string | null;
  nextRunOn: string | null;
  lastRunAt: string | null;
  notes: string | null;
}

/** What the agreement form sends (create and full replace of a draft). */
export interface AgreementInput {
  supplierId: string;
  agreementNumber: string | null;
  fiscalRegime: FiscalRegime;
  documentType: SbDocumentType | null;
  sourceType: SourceType;
  frequency: Frequency;
  effectiveFrom: string;
  effectiveTo: string | null;
  seriesPrefix: string;
  seriesStartNumber: number | null;
  seriesYearlyReset: boolean;
  seriesPadding: number;
  currency: string;
  documentLanguage: DocumentLanguage | null;
  supplierFiscalRegime: string | null;
  defaultVatRate: number | null;
  defaultVatNature: string | null;
  vatLegalReference: string | null;
  paymentTermsDays: number;
  paymentTermsCode: string | null;
  notes: string | null;
}

export interface AgreementQuery {
  status?: AgreementStatus | null;
  supplierId?: string | null;
  fiscalRegime?: FiscalRegime | null;
  page?: number;
  perPage?: number;
}

export interface AcceptanceInput {
  signedOn: string;
  reference: string;
  document: File | null;
}

/** A billable item: a receipt line or a certified SAL. */
export interface SourceItem {
  kind: 'RECEIPT_LINE' | 'SAL_CERTIFICATION' | string;
  sourceId: string;
  headerId: string | null;
  reference: string | null;
  description: string | null;
  quantity: number;
  uom: string | null;
  unitPrice: string;
  netAmount: string;
  vatRate: number;
  vatNature: string | null;
  performanceDate: string | null;
  currency: string;
}

export interface SourceGroup {
  agreementId: string;
  agreementNumber: string;
  supplierId: string;
  sourceType: SourceType;
  currency: string;
  items: SourceItem[];
}

export interface SourcesQuery {
  agreementId?: string | null;
  supplierId?: string | null;
  from?: string | null;
  to?: string | null;
}

export interface VatBreakdownLine {
  rate: number;
  nature: string | null;
  legalReference: string | null;
  taxable: string;
  tax: string;
}

export interface RunPreview {
  agreementId: string;
  supplierId: string;
  periodFrom: string;
  periodTo: string;
  currency: string;
  lineCount: number;
  items: SourceItem[];
  totalNet: string;
  totalTax: string;
  totalGross: string;
  vatBreakdown: VatBreakdownLine[];
}

export interface RunLine {
  lineNumber: number;
  sourceKind: string;
  sourceId: string;
  sourceReference: string | null;
  description: string | null;
  quantity: number;
  uom: string | null;
  unitPrice: string;
  netAmount: string;
  vatRate: number;
  vatNature: string | null;
  performanceDate: string | null;
}

export interface RunArtifacts {
  hasXml: boolean;
  hasPdf: boolean;
  xmlSha256: string | null;
  pdfSha256: string | null;
  generationCount: number;
}

/** State of the Italian transmission; null for the Swiss credit procedure. */
export interface RunSdi {
  fileName: string | null;
  identifier: string | null;
  status: SdiStatus | null;
  sentAt: string | null;
  outcomeAt: string | null;
  error: string | null;
}

export interface Run {
  id: string;
  agreementId: string;
  agreementNumber: string;
  supplierId: string;
  supplierName: string | null;
  status: RunStatus;
  trigger: RunTrigger;
  fiscalRegime: FiscalRegime;
  documentType: SbDocumentType | null;
  sourceType: SourceType;
  periodFrom: string;
  periodTo: string;
  currency: string;
  documentLanguage: DocumentLanguage | null;
  documentNumber: string | null;
  documentDate: string | null;
  lineCount: number;
  totalNet: string;
  totalTax: string;
  totalGross: string;
  vatBreakdown: VatBreakdownLine[];
  paymentReference: string | null;
  paymentDueDate: string | null;
  artifacts: RunArtifacts;
  sdi: RunSdi | null;
  generatedAt: string | null;
  issuedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string | null;
  lines: RunLine[];
}

export interface RunQuery {
  status?: RunStatus | null;
  agreementId?: string | null;
  supplierId?: string | null;
  page?: number;
  perPage?: number;
}

export interface RunRequest {
  agreementId: string;
  periodFrom: string;
  periodTo: string;
  /** Empty or absent: bill every source of the period. */
  sourceIds: string[];
  generate?: boolean;
}

export interface HistoryEvent {
  id: string;
  event: string;
  fromStatus: string | null;
  toStatus: string | null;
  actorId: string | null;
  actorType: ActorType | null;
  payload: Record<string, unknown> | null;
  createdAt: string | null;
}

/** Actions the buyer can run on an agreement, by its status. */
export type AgreementAction = 'edit' | 'delete' | 'submit' | 'approve' | 'reject' | 'suspend' | 'resume' | 'terminate' | 'acceptance';

export function agreementActions(agreement: Agreement): AgreementAction[] {
  switch (agreement.status) {
    case 'DRAFT':
      return ['edit', 'delete', 'acceptance', 'submit'];
    case 'PENDING_APPROVAL':
      return ['acceptance', 'approve', 'reject'];
    case 'ACTIVE':
      return ['suspend', 'terminate'];
    case 'SUSPENDED':
      return ['resume', 'terminate'];
    default:
      return [];
  }
}

/** Actions the buyer can run on a run, by its status and the SDI state. */
export type RunAction = 'generate' | 'regenerate' | 'issue' | 'cancel' | 'sdiOutcome';

/** The cancel button is hidden once SDI has the invoice (SENT, DELIVERED, ACCEPTED): only a credit note can correct it. */
export function runActions(run: Run): RunAction[] {
  const actions: RunAction[] = [];
  if (run.status === 'DRAFT') {
    actions.push('generate');
  }
  if (run.status === 'GENERATED') {
    actions.push('regenerate', 'issue');
  }
  if (run.status === 'ISSUED' && run.fiscalRegime === 'IT') {
    actions.push('sdiOutcome');
  }
  if (run.status !== 'CANCELLED' && !isLockedBySdi(run)) {
    actions.push('cancel');
  }
  return actions;
}

export function isLockedBySdi(run: Run): boolean {
  const status = run.sdi?.status ?? null;
  return run.status === 'ISSUED' && (status === 'SENT' || status === 'DELIVERED' || status === 'ACCEPTED');
}
