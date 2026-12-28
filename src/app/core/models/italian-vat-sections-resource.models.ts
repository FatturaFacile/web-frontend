import { ResourcePageQuery } from './resource.model';

/** DTOs of the `ITALIAN_VAT_SECTIONS_PAGE` screen: responses follow the API contract, requests the fields the API accepts. */

export interface SectionsQuery extends ResourcePageQuery {
  register_type?: 'sales' | 'purchases';
}

export interface ItalianVatSection {
  id: string;
  register_type: string;
  code: string;
  name: string;
  document_kind: string | null;
  is_active: boolean;
}

export interface CreateSectionRequest {
  register_type: 'sales' | 'purchases';
  code: string;
  name: string;
  is_active?: boolean;
}

export interface UpdateSectionRequest {
  name: string;
  is_active?: boolean;
}

export interface RegisterReceiptsByRateRequest {
  entry_date: string;
  section_id?: string;
  lines: { rate: number | string; gross: number | string; nature?: string }[];
}

export interface ItalianVatRegisterEntry {
  id: string;
  section_id: string;
  register_type: string;
  year: number;
  protocol_number: number;
  entry_date: string;
  document_date: string | null;
  document_number: string | null;
  document_kind: string;
  document_type_code: string | null;
  contact_id: string | null;
  counterparty_name: string | null;
  counterparty_vat: string | null;
  taxable_amount: number;
  vat_rate: number;
  vat_amount: number;
  vat_nature: string | null;
  gross_amount: number;
  deduction_percentage: number;
  deductible_vat: number;
  non_deductible_vat: number;
  non_deductible_reason: string | null;
  print_id: string | null;
  notes: string | null;
  source_type: string | null;
  source_id: string | null;
  is_locked: boolean;
}

export interface BridgeCorrispettiviRequest {
  from: string;
  to: string;
}

export interface ItalianVatBridgeResult {
  recorded: number;
  existing: number;
  skipped: ItalianVatBridgeSkip[];
}

export interface ItalianVatBridgeSkip {
  code: string;
  params: ItalianVatBridgeSkipParameters;
}

export interface ItalianVatBridgeSkipParameters {
  source: string;
  id: string;
  rate: string;
}

export interface PlafondExporterQuery {
  mode?: 'calendar_year' | 'mobile_12_months';
  as_of?: string;
}

export interface ItalianVatExporterPlafond {
  mode: string;
  as_of: string;
  reference_period: ItalianVatDateRange;
  usage_period: ItalianVatDateRange;
  export_turnover: number;
  plafond: number;
  used: number;
  residual: number;
  usage_percentage: number;
  status: string;
  exceeded: boolean;
  excess: number;
  regularization_deadline: string | null;
  period_key: string;
}

export interface ItalianVatDateRange {
  from: string;
  to: string;
}
