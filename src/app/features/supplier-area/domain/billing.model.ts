export type AgreementStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'EXPIRED'
  | 'TERMINATED';

export type FiscalRegime = 'IT' | 'CH';

export interface SelfBillingAgreement {
  id: string;
  agreementNumber: string;
  status: AgreementStatus;
  fiscalRegime: FiscalRegime;
  /** `TD01` or `TD20`; null for Switzerland. */
  documentType: string | null;
  sourceType: string;
  frequency: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  currency: string;
  documentLanguage: string | null;
  paymentTermsDays: number | null;
  numberingPrefix: string | null;
  isAccepted: boolean;
  acceptedAt: string | null;
  acceptanceSignedOn: string | null;
  acceptanceReference: string | null;
  canAccept: boolean;
}

export interface VatBreakdownLine {
  rate: number;
  nature: string | null;
  legalReference: string | null;
  taxable: number;
  tax: number;
}

export interface SelfBillingDocumentLine {
  lineNumber: number;
  sourceReference: string | null;
  description: string;
  quantity: number;
  uom: string | null;
  unitPrice: number;
  netAmount: number;
  vatRate: number;
  performanceDate: string | null;
}

/** A document the buyer issued on behalf of the supplier: invoice (IT) or credit note (CH). */
export interface SelfBillingDocument {
  id: string;
  agreementId: string;
  agreementNumber: string;
  fiscalRegime: FiscalRegime;
  documentType: string | null;
  documentNumber: string | null;
  documentDate: string | null;
  periodFrom: string | null;
  periodTo: string | null;
  currency: string;
  documentLanguage: string | null;
  totalNet: number;
  totalTax: number;
  totalGross: number;
  vatBreakdown: VatBreakdownLine[];
  paymentReference: string | null;
  paymentDueDate: string | null;
  issuedAt: string | null;
  sdiStatus: string | null;
  hasXml: boolean;
  hasPdf: boolean;
  lines: SelfBillingDocumentLine[];
}

export type DocumentFormat = 'pdf' | 'xml';

export function agreementStatusColor(status: AgreementStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'green';
    case 'PENDING_APPROVAL':
      return 'blue';
    case 'SUSPENDED':
      return 'orange';
    case 'EXPIRED':
    case 'TERMINATED':
      return 'red';
    default:
      return 'default';
  }
}
