import { ResourcePageQuery } from './resource.model';

/** DTOs of the `VERRECHNUNGSSTEUER_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface DeclarationsQuery extends ResourcePageQuery {
  status?: 'draft' | 'declared' | 'paid';
  tax_year?: number;
}

export interface TaxVstDeclaration {
  id?: string;
  form_code?: string;
  tax_year?: number;
  benefit_type?: string;
  beneficiary_name?: string | null;
  beneficiary_country?: string | null;
  resolution_date?: string | null;
  due_date?: string;
  gross_amount?: number;
  rate_percent?: number;
  tax_amount?: number;
  net_amount?: number;
  payment_deadline?: string;
  days_remaining?: number | null;
  overdue?: boolean;
  paid_late?: boolean;
  status?: string;
  declared_at?: string | null;
  paid_on?: string | null;
  paid_amount?: number | null;
  payment_reference?: string | null;
  form_data?: unknown | null;
  notes?: string | null;
}

export interface CreateDeclarationRequest {
  form_code: '103' | '102';
  tax_year?: number;
  benefit_type?: 'dividend' | 'liquidation_surplus' | 'hidden_distribution' | 'interest' | 'other';
  beneficiary_name?: string;
  beneficiary_country?: string;
  resolution_date?: string;
  due_date: string;
  gross_amount: number | string;
  notes?: string;
}

export interface RecordDeclarationPaymentRequest {
  paid_on: string;
  amount: number | string;
  payment_reference?: string;
}

export interface PreviewRequest {
  gross_amount: number | string;
  due_date: string;
}

export interface TaxVstPreview {
  gross?: number;
  rate?: number;
  tax?: number;
  net?: number;
  due_date?: string;
  payment_deadline?: string;
  claim_deadline?: string;
}

export interface RefundClaimsQuery extends ResourcePageQuery {
  status?: 'draft' | 'filed' | 'refunded';
}

export interface TaxVstRefundClaim {
  id?: string;
  declaration_id?: string | null;
  claimant_name?: string | null;
  claim_year?: number;
  due_date?: string;
  gross_income?: number;
  rate_percent?: number;
  withheld_amount?: number;
  refund_amount?: number;
  claim_deadline?: string;
  days_remaining?: number | null;
  expired?: boolean;
  status?: string;
  filed_at?: string | null;
  refunded_on?: string | null;
  refunded_amount?: number | null;
  form_data?: unknown | null;
  notes?: string | null;
}

export interface CreateRefundClaimRequest {
  declaration_id?: string;
  due_date?: string;
  gross_income?: number | string;
  claimant_name?: string;
  claim_year?: number;
  withheld_amount?: number | string;
  notes?: string;
}

export interface TaxVstDeadline {
  kind?: string;
  id?: string;
  deadline?: string;
  amount?: number;
  status?: string;
  days_remaining?: number;
  overdue?: boolean;
}
