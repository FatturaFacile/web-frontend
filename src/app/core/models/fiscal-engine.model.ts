/** Scope of a fiscal rule: statutory global rows are read-only, company rows can be modified. */
export type FiscalRuleScope = 'global' | 'company';

/** Query parameters for fiscal engine rate/duty/withholding lookups. */
export interface FiscalEngineLookupParams {
  on?: string;
  amount?: string;
  code?: string;
}

/** VAT rates in force for a country on a given supply date. */
export interface FiscalVatRates {
  country: string;
  on: string;
  rates: Record<string, string>;
}

/** Calculated stamp duty for a document without VAT. */
export interface FiscalStampDuty {
  due: boolean;
  amount: string;
  threshold: string | null;
  country: string;
  on: string;
}

/** Calculated tax withheld at source on a gross amount. */
export interface FiscalWithholding {
  code: string;
  rate: string;
  gross: string;
  withheld: string;
  net: string;
  country: string;
  on: string;
}

/** XML schema supported by the preventive preflight validator. */
export interface XmlSchema {
  schema: string;
  version: string;
}

/** Request body for preventive XML schema validation. */
export interface XmlPreflightRequest {
  xml: string;
  schema?: string;
}

/** Result of preventive XML schema validation. */
export interface XmlPreflightReport {
  schema: string;
  version: string;
  checked: boolean;
  valid: boolean;
  errors: string[];
}

/** Effective-dated fiscal rule entry returned by the API. */
export interface FiscalRule {
  id: string;
  scope: FiscalRuleScope;
  country: string;
  rule_type: string;
  code: string;
  value_decimal: string | null;
  value: unknown;
  valid_from: string;
  valid_to: string | null;
  is_active: boolean;
  legal_reference: string | null;
  notes: string | null;
}

/** Query filters for listing fiscal rules. */
export interface FiscalRuleFilters {
  country?: string;
  rule_type?: string;
  code?: string;
  on?: string;
  page?: number;
  per_page?: number;
}

/** Request payload for creating a company fiscal rule. */
export interface CreateFiscalRulePayload {
  country: string;
  rule_type: string;
  code: string;
  value_decimal?: string | null;
  value?: unknown;
  valid_from: string;
  valid_to?: string | null;
  is_active: boolean;
  legal_reference?: string | null;
  notes?: string | null;
}

/** Request payload for updating a company fiscal rule. */
export interface UpdateFiscalRulePayload {
  value_decimal?: string | null;
  value?: unknown;
  valid_from?: string;
  valid_to?: string | null;
  is_active?: boolean;
  legal_reference?: string | null;
  notes?: string | null;
}
