import { SelfInvoiceRulesResourceService } from '@core/api/self-invoice-rules-resource.service';
import { act, col, cols, ResourcePageConfig, ResourceRow, rf, req, tagCol } from '@shared';

const DOCUMENT_TYPES = ['TD16', 'TD17', 'TD18', 'TD19', 'TD20', 'TD21', 'TD27', 'TD28'] as const;
const SUPPLIER_REGIONS = ['IT', 'EU', 'EXTRA_EU', 'SM', 'ANY'] as const;
const TRANSACTION_NATURES = [
  'DOMESTIC_RC',
  'SERVICES',
  'GOODS',
  'GOODS_IN_ITALY',
  'REGULARIZATION',
  'SAN_MARINO',
  'SPLAFONAMENTO',
  'SELF_CONSUMPTION',
] as const;

const RULE_FIELDS = [
  req(rf.text('code', { maxLength: 60 })),
  req(rf.text('name', { maxLength: 160 })),
  req(rf.select('document_type', DOCUMENT_TYPES)),
  req(rf.select('supplier_region', SUPPLIER_REGIONS)),
  rf.text('supplier_country_code', { maxLength: 2 }),
  req(rf.select('transaction_nature', TRANSACTION_NATURES)),
  rf.text('source_vat_nature_prefix', { maxLength: 10 }),
  rf.decimal('default_vat_rate', { min: 0, max: 100 }),
  rf.text('default_vat_nature', { maxLength: 10 }),
  rf.decimal('default_deductibility_percent', { min: 0, max: 100 }),
  rf.select('soggetto_emittente', ['CC', 'TZ']),
  rf.integer('priority', { min: 1, max: 9999 }),
  rf.text('legal_reference', { maxLength: 255 }),
  rf.bool('is_active', { defaultValue: true }),
];

/** Shared rules (`is_global`) belong to the platform and are read-only. */
const isOwnRule = (row: ResourceRow): boolean => row['is_global'] !== true;

/** Classification rules that choose the TD16-TD28 self-invoice type of the cross-border and reverse-charge purchases. */
export const SELF_INVOICE_RULES_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.SELF_INVOICE_RULES',
  api: SelfInvoiceRulesResourceService,
  tabs: [
    {
      id: 'rules',
      titleKey: 'RES.P.self_invoice_rules',
      module: 'esterometro',
      list: {
        path: '/esterometro/rules',
        columns: [
          ...cols('priority', 'code', 'name'),
          tagCol('document_type'),
          tagCol('supplier_region'),
          tagCol('transaction_nature'),
          col('default_vat_rate', 'decimal'),
          col('is_global', 'bool'),
          col('is_active', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_self_invoice_rule', '/esterometro/rules', {
        fields: RULE_FIELDS,
      }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/esterometro/rules/{id}', {
          fields: RULE_FIELDS,
          prefill: true,
          visible: isOwnRule,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/esterometro/rules/{id}', {
          confirm: true,
          danger: true,
          visible: isOwnRule,
        }),
      ],
    },
  ],
};
