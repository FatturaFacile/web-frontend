import { VerrechnungssteuerResourceService } from '@core/api/verrechnungssteuer-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol, whenIn } from '@shared';

const MODULE = 'tax_payments';
const BASE = '/tax-payments/swiss/verrechnungssteuer';

const BENEFIT_TYPES = [
  'dividend',
  'liquidation_surplus',
  'hidden_distribution',
  'interest',
  'other',
] as const;

const SETTLEMENT_FIELDS = [
  req(rf.date('paid_on')),
  req(rf.decimal('amount', { positive: true })),
  rf.text('payment_reference', { maxLength: 100 }),
];

const DECLARATION_FIELDS = [
  req(rf.select('form_code', ['103', '102'])),
  rf.integer('tax_year', { min: 1990, max: 2100 }),
  rf.select('benefit_type', BENEFIT_TYPES),
  rf.text('beneficiary_name', { maxLength: 190 }),
  rf.text('beneficiary_country', { maxLength: 2 }),
  rf.date('resolution_date'),
  req(rf.date('due_date')),
  req(rf.decimal('gross_amount', { positive: true })),
  rf.textarea('notes', { maxLength: 255 }),
];

const CLAIM_FIELDS = [
  rf.uuid('declaration_id'),
  rf.date('due_date'),
  rf.decimal('gross_income', { min: 0 }),
  rf.text('claimant_name', { maxLength: 190 }),
  rf.integer('claim_year', { min: 1990, max: 2100 }),
  rf.decimal('withheld_amount', { min: 0 }),
  rf.textarea('notes', { maxLength: 255 }),
];

const LATE_COST_FIELDS = [
  req(rf.integer('tax_year', { min: 2000, max: 2100 })),
  req(
    rf.select('authority_level', [
      'federal_direct_tax_ifd',
      'cantonal_and_municipal_tax',
      'estv_mwst',
      'withholding_tax_verrechnungssteuer_35',
    ]),
  ),
  rf.text('canton_code', { maxLength: 2 }),
  rf.select('vat_method', [
    'effective_quarterly',
    'saldo_net_tax_rate_semi_annual',
    'not_applicable',
  ]),
  req(rf.decimal('amount', { positive: true })),
  req(rf.date('due_date')),
  req(rf.date('payment_date', { notBefore: 'due_date', strictlyAfter: true })),
];

/** Swiss withholding tax (Verrechnungssteuer): declarations 103/102, refund claims, their statutory deadlines and the cost of a late payment. */
export const VERRECHNUNGSSTEUER_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.VERRECHNUNGSSTEUER',
  api: VerrechnungssteuerResourceService,
  tabs: [
    {
      id: 'declarations',
      titleKey: 'RES.P.vst_declarations',
      module: MODULE,
      detailPath: `${BASE}/declarations/{id}`,
      list: {
        path: `${BASE}/declarations`,
        columns: [
          ...cols('form_code', 'tax_year', 'beneficiary_name'),
          tagCol('benefit_type'),
          col('due_date', 'date'),
          col('gross_amount', 'decimal'),
          col('tax_amount', 'decimal'),
          col('net_amount', 'decimal'),
          col('payment_deadline', 'date'),
          ...cols('days_remaining'),
          tagCol('status'),
        ],
        filters: [
          rf.select('status', ['draft', 'declared', 'paid']),
          rf.integer('tax_year', { min: 1990, max: 2100 }),
        ],
      },
      create: act('POST', 'RES.A.new_vst_declaration', `${BASE}/declarations`, {
        fields: DECLARATION_FIELDS,
      }),
      toolbar: [
        act('POST', 'RES.A.preview_vst', `${BASE}/preview`, {
          fields: [req(rf.decimal('gross_amount', { positive: true })), req(rf.date('due_date'))],
          showResult: true,
        }),
      ],
      rowActions: [
        act('POST', 'RES.A.declare_vst', `${BASE}/declarations/{id}/declare`, {
          confirm: true,
          visible: whenIn('status', 'draft'),
        }),
        act('POST', 'RES.A.record_vst_payment', `${BASE}/declarations/{id}/payment`, {
          fields: SETTLEMENT_FIELDS,
          visible: whenIn('status', 'declared'),
        }),
      ],
    },
    {
      id: 'refund-claims',
      titleKey: 'RES.P.vst_refund_claims',
      module: MODULE,
      detailPath: `${BASE}/refund-claims/{id}`,
      list: {
        path: `${BASE}/refund-claims`,
        columns: [
          ...cols('claimant_name', 'claim_year'),
          col('due_date', 'date'),
          col('gross_income', 'decimal'),
          col('withheld_amount', 'decimal'),
          col('refund_amount', 'decimal'),
          col('claim_deadline', 'date'),
          ...cols('days_remaining'),
          tagCol('status'),
        ],
        filters: [rf.select('status', ['draft', 'filed', 'refunded'])],
      },
      create: act('POST', 'RES.A.new_vst_refund_claim', `${BASE}/refund-claims`, {
        fields: CLAIM_FIELDS,
      }),
      rowActions: [
        act('POST', 'RES.A.file_vst_claim', `${BASE}/refund-claims/{id}/file`, {
          confirm: true,
          visible: whenIn('status', 'draft'),
        }),
        act('POST', 'RES.A.record_vst_refund', `${BASE}/refund-claims/{id}/refund`, {
          fields: SETTLEMENT_FIELDS,
          visible: whenIn('status', 'filed'),
        }),
      ],
    },
    {
      id: 'deadlines',
      titleKey: 'RES.P.vst_deadlines',
      module: MODULE,
      list: {
        path: `${BASE}/deadlines`,
        columns: [
          tagCol('kind'),
          col('deadline', 'date'),
          col('amount', 'decimal'),
          ...cols('days_remaining'),
          col('overdue', 'bool'),
          tagCol('status'),
        ],
      },
      toolbar: [
        act('POST', 'RES.A.late_payment_cost', '/tax-payments/swiss/late-payment-cost', {
          fields: LATE_COST_FIELDS,
          showResult: true,
        }),
      ],
    },
  ],
};
