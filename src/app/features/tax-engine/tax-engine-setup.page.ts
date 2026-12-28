import { TaxEngineSetupResourceService } from '@core/api/tax-engine-setup-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const MODULE = 'tax_engine';

const CATEGORY_CODES = ['S', 'Z', 'E', 'AE', 'K', 'G', 'O'] as const;
const MATRIX_BUYER_TYPES = ['ANY', 'B2B', 'B2C', 'PA'] as const;
const SUPPLY_CATEGORIES = [
  'GOODS',
  'DIGITAL_SERVICES',
  'PHYSICAL_SERVICES',
  'TRIANGULATION',
] as const;
const LINE_BUYER_TYPES = [
  'B2B_ValidViesOrUid',
  'B2C_PrivateConsumer',
  'PublicAdmin_SplitPayment',
  'HabitualExporter_LetteraIntento',
] as const;
const PRODUCT_TAX_GROUPS = [
  'StandardGoods',
  'FoodBooks_Reduced',
  'HotelAccommodation',
  'DigitalServices_TBE',
  'ConstructionSubcontract',
  'ExemptServices',
] as const;

const EXEMPTION_FIELDS = [
  rf.text('natura_iva_code', { maxLength: 10 }),
  rf.text('vatex_code', { maxLength: 30 }),
];

/** The jurisdiction id is the first column of the list: the API reads it from the body. */
const RATE_VERSION_FIELDS = [
  req(rf.uuid('jurisdiction_id')),
  req(rf.text('rate_type', { maxLength: 30 })),
  req(rf.decimal('rate_percentage', { min: 0, max: 100 })),
  req(rf.select('uncl5305_category_code', CATEGORY_CODES)),
  ...EXEMPTION_FIELDS,
  req(rf.date('valid_from')),
  rf.date('valid_to', { notBefore: 'valid_from' }),
  req(rf.text('description_key', { maxLength: 150 })),
  rf.text('legal_reference', { maxLength: 255 }),
];

const EXCHANGE_RATE_FIELDS = [
  req(
    rf.lines('rates', [
      req(rf.date('rate_date')),
      req(rf.text('currency', { maxLength: 3 })),
      req(rf.decimal('rate_per_eur', { positive: true })),
    ]),
  ),
];

const VALIDATE_VAT_FIELDS = [
  req(rf.text('country_code', { maxLength: 2 })),
  req(rf.text('vat_number', { maxLength: 40 })),
];

const RULE_FIELDS = [
  req(rf.text('rule_code', { maxLength: 60 })),
  req(rf.integer('priority', { min: 1, max: 1000 })),
  req(rf.text('seller_country', { maxLength: 2 })),
  rf.text('buyer_country', { maxLength: 2 }),
  rf.select('buyer_country_group', ['DOMESTIC', 'EU', 'EXTRA_EU', 'CH']),
  req(rf.select('buyer_type', MATRIX_BUYER_TYPES, { defaultValue: 'ANY' })),
  req(
    rf.select('vat_validation_status', ['ANY', 'VALID', 'INVALID', 'NOT_APPLICABLE'], {
      defaultValue: 'ANY',
    }),
  ),
  req(rf.select('product_category', ['ANY', ...SUPPLY_CATEGORIES], { defaultValue: 'ANY' })),
  req(rf.text('regime', { maxLength: 40 })),
  req(rf.text('rate_type', { maxLength: 30 })),
  req(rf.select('uncl5305_category_code', CATEGORY_CODES)),
  ...EXEMPTION_FIELDS,
  rf.text('exemption_reason_key', { maxLength: 150 }),
  rf.text('legal_notice_key', { maxLength: 150 }),
  rf.decimal('threshold_amount', { min: 0 }),
  rf.text('threshold_currency', { maxLength: 3 }),
  req(rf.date('valid_from')),
  rf.date('valid_to', { notBefore: 'valid_from' }),
];

const TRANSACTION_FIELDS = [
  req(rf.text('document_number', { maxLength: 60 })),
  rf.select('document_type', ['invoice', 'credit_note']),
  rf.uuid('invoice_id'),
  req(rf.date('invoice_date')),
  req(rf.text('seller_country', { maxLength: 2 })),
  rf.text('ship_from_country', { maxLength: 2 }),
  req(rf.text('ship_to_country', { maxLength: 2 })),
  req(rf.select('buyer_type', LINE_BUYER_TYPES)),
  rf.text('buyer_vat_number', { maxLength: 30 }),
  req(rf.select('product_tax_group', PRODUCT_TAX_GROUPS)),
  req(rf.decimal('net_amount', { min: 0 })),
  req(rf.text('currency', { maxLength: 3 })),
  rf.date('service_period_start_date'),
  rf.date('service_period_end_date', { notBefore: 'service_period_start_date' }),
  rf.decimal('consignment_value_eur', { min: 0 }),
  rf.decimal('consignment_tax_chf', { min: 0 }),
  rf.select('allocation_method', ['day_count', 'month_30']),
];

const PEPPOL_FIELDS = [
  rf.text('invoice_number', { maxLength: 60 }),
  rf.date('issue_date'),
  req(rf.date('supply_date')),
  req(rf.text('seller_country', { maxLength: 2 })),
  req(rf.text('buyer_country', { maxLength: 2 })),
  req(rf.select('buyer_type', ['B2B', 'B2C', 'PA'])),
  rf.text('buyer_vat_number', { maxLength: 40 }),
  req(rf.select('product_category', SUPPLY_CATEGORIES)),
  req(rf.decimal('net_amount', { min: 0 })),
  rf.text('currency_code', { maxLength: 3 }),
  rf.text('rate_type', { maxLength: 30 }),
];

/** Setup of the tax engine: jurisdictions with the rates of the company, exchange rates, decision matrix and cross-border ledger entries. */
export const TAX_ENGINE_SETUP_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.TAX_ENGINE_SETUP',
  api: TaxEngineSetupResourceService,
  tabs: [
    {
      id: 'jurisdictions',
      titleKey: 'RES.P.tax_jurisdictions',
      module: MODULE,
      list: {
        path: '/tax-engine/jurisdictions',
        columns: [
          ...cols('id', 'country_code', 'region_code', 'currency_code'),
          col('is_eu_member', 'bool'),
          col('oss_supported', 'bool'),
          col('ioss_supported', 'bool'),
          ...cols('peppol_scheme_id'),
          col('is_active', 'bool'),
        ],
      },
      toolbar: [
        act('POST', 'RES.A.new_tax_rate_version', '/tax-engine/rate-versions', {
          fields: RATE_VERSION_FIELDS,
        }),
        act('POST', 'RES.A.store_exchange_rates', '/tax-engine/exchange-rates', {
          fields: EXCHANGE_RATE_FIELDS,
          showResult: true,
        }),
        act('POST', 'RES.A.validate_vat_number', '/tax-engine/validate-vat', {
          fields: VALIDATE_VAT_FIELDS,
          showResult: true,
        }),
      ],
    },
    {
      id: 'rules-matrix',
      titleKey: 'RES.P.tax_rules_matrix',
      module: MODULE,
      list: {
        path: '/tax-engine/rules-matrix',
        columns: [
          ...cols('priority', 'rule_code', 'seller_country', 'buyer_country'),
          tagCol('buyer_country_group'),
          tagCol('buyer_type'),
          tagCol('product_category'),
          ...cols('regime', 'rate_type', 'uncl5305_category_code'),
          col('valid_from', 'date'),
          col('valid_to', 'date'),
          col('is_active', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_tax_rule', '/tax-engine/rules-matrix', {
        fields: RULE_FIELDS,
      }),
      toolbar: [
        act('POST', 'RES.A.record_tax_transaction', '/tax-engine/transactions', {
          fields: TRANSACTION_FIELDS,
          showResult: true,
        }),
        act('POST', 'RES.A.build_peppol_xml', '/tax-engine/peppol-xml', {
          fields: PEPPOL_FIELDS,
          showResult: true,
        }),
      ],
    },
  ],
};
