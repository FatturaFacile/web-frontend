/** Multi-branch module (Mod 185, issue 431): branches, sectional sequences, geographic price lists, separate VAT activities (Art. 36 DPR 633/72) and branch P&L. */

export type BranchType =
  | 'Headquarters_SedeLegale'
  | 'RegisteredBranch_SuccursaleZEFIX_UnitaLocaleREA'
  | 'RetailStore'
  | 'WarehouseHub';

export const BRANCH_TYPES: readonly BranchType[] = [
  'Headquarters_SedeLegale',
  'RegisteredBranch_SuccursaleZEFIX_UnitaLocaleREA',
  'RetailStore',
  'WarehouseHub',
];

export type BranchDocumentType =
  | 'SalesInvoice'
  | 'CreditNote'
  | 'DeliveryNote_DDT'
  | 'PosReceipt'
  | 'InternalTransferInvoice_Art36';

export const BRANCH_DOCUMENT_TYPES: readonly BranchDocumentType[] = [
  'SalesInvoice',
  'CreditNote',
  'DeliveryNote_DDT',
  'PosReceipt',
  'InternalTransferInvoice_Art36',
];

export type Art36RegimeType = 'Mandatory_Art36_Co2_4' | 'Optional_Art36_Co3';

export const ART36_REGIME_TYPES: readonly Art36RegimeType[] = [
  'Mandatory_Art36_Co2_4',
  'Optional_Art36_Co3',
];

export type SurchargeType = 'Fixed' | 'Percentage' | 'PerWeightTier';

export const SURCHARGE_TYPES: readonly SurchargeType[] = ['Fixed', 'Percentage', 'PerWeightTier'];

export type BranchCurrency = 'CHF' | 'EUR';

export const BRANCH_CURRENCIES: readonly BranchCurrency[] = ['CHF', 'EUR'];

export const BRANCH_LANGUAGES = ['it', 'de', 'fr', 'en'] as const;

/** Official languages of every canton (same table as the backend strategy). */
export const CANTON_LANGUAGES: Readonly<Record<string, readonly string[]>> = {
  AG: ['de'],
  AI: ['de'],
  AR: ['de'],
  BE: ['de', 'fr'],
  BL: ['de'],
  BS: ['de'],
  FR: ['fr', 'de'],
  GE: ['fr'],
  GL: ['de'],
  GR: ['de', 'it'],
  JU: ['fr'],
  LU: ['de'],
  NE: ['fr'],
  NW: ['de'],
  OW: ['de'],
  SG: ['de'],
  SH: ['de'],
  SO: ['de'],
  SZ: ['de'],
  TG: ['de'],
  TI: ['it'],
  UR: ['de'],
  VD: ['fr'],
  VS: ['fr', 'de'],
  ZG: ['de'],
  ZH: ['de'],
};

export const CANTON_CODES: readonly string[] = Object.keys(CANTON_LANGUAGES);

/** Sigle of the Italian provinces. */
export const IT_PROVINCES: readonly string[] = [
  'AG',
  'AL',
  'AN',
  'AO',
  'AP',
  'AQ',
  'AR',
  'AT',
  'AV',
  'BA',
  'BG',
  'BI',
  'BL',
  'BN',
  'BO',
  'BR',
  'BS',
  'BT',
  'BZ',
  'CA',
  'CB',
  'CE',
  'CH',
  'CL',
  'CN',
  'CO',
  'CR',
  'CS',
  'CT',
  'CZ',
  'EN',
  'FC',
  'FE',
  'FG',
  'FI',
  'FM',
  'FR',
  'GE',
  'GO',
  'GR',
  'IM',
  'IS',
  'KR',
  'LC',
  'LE',
  'LI',
  'LO',
  'LT',
  'LU',
  'MB',
  'MC',
  'ME',
  'MI',
  'MN',
  'MO',
  'MS',
  'MT',
  'NA',
  'NO',
  'NU',
  'OR',
  'PA',
  'PC',
  'PD',
  'PE',
  'PG',
  'PI',
  'PN',
  'PO',
  'PR',
  'PT',
  'PU',
  'PV',
  'PZ',
  'RA',
  'RC',
  'RE',
  'RG',
  'RI',
  'RM',
  'RN',
  'RO',
  'SA',
  'SI',
  'SO',
  'SP',
  'SR',
  'SS',
  'SU',
  'SV',
  'TA',
  'TE',
  'TN',
  'TO',
  'TP',
  'TR',
  'TS',
  'TV',
  'UD',
  'VA',
  'VB',
  'VC',
  'VE',
  'VI',
  'VR',
  'VT',
  'VV',
];

export interface BranchPageMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface BranchEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: BranchPageMeta;
}

export interface BranchContextBranch {
  id: string;
  branch_code: string;
  name: string;
  branch_type: BranchType;
  is_headquarters: boolean;
  address_country: string;
}

/** GET /multi-branch/context */
export interface BranchContext {
  branches: BranchContextBranch[];
  default_branch_id: string | null;
  can_view_all_branches: boolean;
  active_branch_id: string | null;
  scoping_in_use: boolean;
}

export interface CompanyBranch {
  id: string;
  branch_code: string;
  name: string;
  branch_type: BranchType;
  bur_ree_establishment_id: string | null;
  zefix_branch_uid: string | null;
  canton_code: string | null;
  default_language: string;
  qr_iban: string | null;
  bank_account_id: string | null;
  rea_office_province: string | null;
  rea_local_unit_number: string | null;
  separate_vat_activity_art36_id: string | null;
  separate_vat_activity_code: string | null;
  default_warehouse_id: string | null;
  default_bank_account_id: string | null;
  default_geo_price_list_id: string | null;
  address_street: string | null;
  address_city: string | null;
  address_postal_code: string | null;
  address_country: string;
  letterhead_header_html: string | null;
  letterhead_footer_html: string | null;
  logo_media_id: string | null;
  is_active: boolean;
  is_headquarters: boolean;
  created_at: string | null;
}

export type CompanyBranchPayload = Partial<
  Omit<CompanyBranch, 'id' | 'created_at' | 'separate_vat_activity_code'>
>;

export interface BranchFilters {
  search?: string;
  is_active?: 0 | 1;
  branch_type?: BranchType;
  per_page?: number;
}

export interface BranchLetterhead {
  header_html: string;
  footer_html: string;
  language: string;
  qr_iban: string | null;
  bank_account_id: string | null;
  registry: Record<string, string | null>;
}

export interface SectionalSequence {
  id: string;
  branch_id: string;
  branch_code: string | null;
  separate_vat_activity_art36_id: string | null;
  activity_code: string | null;
  document_type: BranchDocumentType;
  fiscal_year: number;
  prefix_pattern: string;
  padding_length: number;
  current_last_number: number;
  last_issued_document_date: string | null;
  strict_chronological_lock: boolean;
  sdi_series_code: string | null;
  last_formatted_number: string | null;
  next_formatted_number: string | null;
  created_at: string | null;
}

export interface SectionalSequencePayload {
  branch_id: string;
  separate_vat_activity_art36_id?: string | null;
  document_type: BranchDocumentType;
  fiscal_year: number;
  prefix_pattern: string;
  padding_length?: number;
  strict_chronological_lock?: boolean;
  sdi_series_code?: string | null;
}

export interface SequenceFilters {
  branch_id?: string;
  document_type?: BranchDocumentType;
  fiscal_year?: number;
  per_page?: number;
}

export interface SequencePreviewPayload {
  branch_id: string;
  separate_vat_activity_art36_id?: string | null;
  fiscal_year?: number;
  prefix_pattern: string;
  padding_length?: number;
  current_last_number?: number;
}

export interface SequencePreview {
  next_number: number;
  next_formatted: string;
  examples: string[];
}

export interface AllocateNumberPayload {
  sequence_id?: string;
  branch_id?: string;
  document_type?: BranchDocumentType;
  fiscal_year?: number;
  separate_vat_activity_art36_id?: string | null;
  document_date: string;
}

export interface AllocatedNumber {
  sequence_id: string;
  branch_id: string;
  branch_code: string;
  document_type: BranchDocumentType;
  fiscal_year: number;
  number: number;
  formatted_number: string;
  document_date: string;
  sdi_series_code: string | null;
  document_type_code: string | null;
  activity_code: string | null;
}

export interface GeoZones {
  countries: string[];
  cantons: string[];
  regions: string[];
  provinces: string[];
  branch_ids: string[];
}

export interface WeightTier {
  up_to_kg: number | null;
  amount: number;
}

export interface GeoPriceListOverride {
  id?: string;
  product_id: string;
  override_unit_price: number;
  min_quantity: number;
}

export interface GeoPriceList {
  id: string;
  code: string;
  name: string;
  currency_code: BranchCurrency;
  base_price_list_id: string | null;
  region_canton_or_branch_list: GeoZones;
  regional_markup_or_discount_pct: number;
  transport_zone_surcharge_type: SurchargeType;
  transport_zone_surcharge_value: number;
  transport_zone_weight_tiers: WeightTier[];
  priority: number;
  valid_from: string | null;
  valid_to: string | null;
  is_active: boolean;
  overrides_count: number | null;
  overrides: GeoPriceListOverride[] | null;
  created_at: string | null;
}

export interface GeoPriceListPayload {
  code: string;
  name: string;
  currency_code: BranchCurrency;
  base_price_list_id?: string | null;
  region_canton_or_branch_list?: Partial<GeoZones>;
  regional_markup_or_discount_pct?: number;
  transport_zone_surcharge_type?: SurchargeType;
  transport_zone_surcharge_value?: number;
  transport_zone_weight_tiers?: WeightTier[];
  priority?: number;
  valid_from?: string | null;
  valid_to?: string | null;
  is_active?: boolean;
  overrides?: GeoPriceListOverride[];
}

export interface GeoPriceListFilters {
  search?: string;
  is_active?: 0 | 1;
  currency_code?: BranchCurrency;
  per_page?: number;
}

export interface ResolvePricePayload {
  product_id: string;
  quantity: number;
  date?: string;
  country?: string | null;
  canton?: string | null;
  region?: string | null;
  province?: string | null;
  branch_id?: string | null;
  currency?: BranchCurrency | null;
  weight_kg?: number | null;
  price_list_id?: string | null;
}

export interface ResolvedPrice {
  price_list_id: string | null;
  price_list_code: string | null;
  source: 'item_override' | 'base_price_list_markup';
  currency: string;
  base_unit_price: number;
  markup_pct: number;
  unit_price: number;
  quantity: number;
  transport_surcharge: number;
  line_subtotal: number;
  line_total: number;
}

export interface VatActivity {
  id: string;
  activity_code: string;
  ateco_code: string | null;
  description: string;
  regime_type: Art36RegimeType;
  pro_rata_deduction_pct: number;
  is_main_activity: boolean;
  is_active: boolean;
  created_at: string | null;
}

export interface VatActivityPayload {
  activity_code: string;
  ateco_code?: string | null;
  description: string;
  regime_type: Art36RegimeType;
  pro_rata_deduction_pct?: number;
  is_main_activity?: boolean;
  is_active?: boolean;
}

export interface InternalTransfer {
  id: string;
  document_number: string;
  document_type_code: string;
  transfer_date: string;
  from_activity_id: string;
  from_activity_code: string | null;
  to_activity_id: string;
  to_activity_code: string | null;
  branch_id: string | null;
  description: string;
  taxable_amount: number;
  vat_rate: number;
  vat_amount: number;
  deduction_percentage: number;
  deductible_vat: number;
  created_at: string | null;
}

export interface InternalTransferPayload {
  from_activity_id: string;
  to_activity_id: string;
  transfer_date: string;
  taxable_amount: number;
  vat_rate: number;
  description: string;
  branch_id?: string | null;
}

export type SettlementPeriodType = 'monthly' | 'quarterly';

export interface SettlementQuery {
  year: number;
  period_type: SettlementPeriodType;
  period: number;
  opening_credit?: number;
}

export interface ActivitySettlementFigures {
  vp2_sales_taxable: number;
  vp3_purchases_taxable: number;
  vp4_output_vat: number;
  vp5_input_vat_registered: number;
  pro_rata_pct: number;
  vp5_input_vat_deducted: number;
  input_vat_not_deductible: number;
  vp6_period_balance: number;
  vp7_debit_carried_forward: number;
  vp8_credit_carried_forward: number;
  balance: number;
}

export interface ActivitySettlement {
  activity_id: string;
  activity_code: string;
  ateco_code: string | null;
  description: string;
  regime_type: Art36RegimeType;
  is_main_activity: boolean;
  settlement: ActivitySettlementFigures;
}

export interface SettlementVp {
  vp2_sales_taxable: number;
  vp3_purchases_taxable: number;
  vp4_output_vat: number;
  vp5_input_vat_deducted: number;
  vp6_period_balance: number;
  vp7_debit_carried_forward: number;
  vp8_credit_carried_forward: number;
  vp11_interest: number;
  vp14_vat_due: number;
  vp14_vat_credit: number;
}

export interface SettlementF24 {
  tax_code: string;
  period_type: SettlementPeriodType;
  period: number;
  amount_due: number;
  amount_credit: number;
  carried_forward_debit: number;
  payable: boolean;
}

export interface Art36Settlement {
  year: number;
  period_type: SettlementPeriodType;
  period: number;
  period_from: string;
  period_to: string;
  activities: ActivitySettlement[];
  consolidated: { vp: SettlementVp; f24: SettlementF24 };
}

export interface BranchPnlFigures {
  revenue: number;
  transport_surcharges: number;
  cogs: number;
  direct_expenses: number;
  gross_margin: number;
  gross_margin_pct: number;
  net_margin: number;
  net_margin_pct: number;
}

export interface BranchPnlRow extends BranchPnlFigures {
  branch_id: string | null;
  branch_code: string | null;
  name: string | null;
}

export interface BranchPnl {
  period: { from: string; to: string };
  rows: BranchPnlRow[];
  consolidated: BranchPnlFigures;
}

export interface BranchPnlQuery {
  from: string;
  to: string;
  branch_ids?: string[];
}

export interface BranchAssignment {
  id: string;
  user_id: string;
  branch_id: string | null;
  branch_code: string | null;
  is_default_branch: boolean;
  can_view_all_branches: boolean;
}

export interface BranchAssignmentPayload {
  branch_id?: string | null;
  is_default_branch?: boolean;
  can_view_all_branches?: boolean;
}
