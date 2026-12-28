import { PayablesLedgerResourceService } from '@core/api/payables-ledger-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol, whenIn } from '@shared';
import { PAYABLES_APPROVAL_MODULE, PAYABLES_MODULE } from './payables.util';

const OPEN_ITEM_STATUSES = [
  'open',
  'in_proposal',
  'authorized',
  'paid',
  'disputed',
  'blocked',
] as const;
const RUN_STATUSES = [
  'draft',
  'pending_cfo_approval',
  'authorized',
  'rejected',
  'executed',
  'cancelled',
] as const;
const ITEM_KINDS = ['invoice', 'credit_note'] as const;

const REASON_FIELDS = [req(rf.textarea('reason', { maxLength: 1000 }))];

const SKONTO_FIELDS = [
  rf.decimal('skonto_percentage', { min: 0, max: 100 }),
  rf.integer('skonto_days', { min: 0, max: 365 }),
];

const OPEN_ITEM_FIELDS = [
  req(rf.lookup('supplier_id', 'suppliers')),
  req(rf.select('kind', ITEM_KINDS, { defaultValue: 'invoice' })),
  req(rf.text('document_number', { maxLength: 100 })),
  req(rf.date('document_date')),
  req(rf.date('due_date', { notBefore: 'document_date' })),
  req(rf.text('currency', { maxLength: 3, defaultValue: 'CHF' })),
  req(rf.decimal('amount', { positive: true })),
  rf.text('creditor_iban', { maxLength: 40 }),
  ...SKONTO_FIELDS,
  rf.textarea('notes', { maxLength: 2000 }),
];

const RUN_FIELDS = [
  req(rf.text('currency', { maxLength: 3, defaultValue: 'CHF' })),
  req(rf.date('cutoff_date')),
  req(rf.date('execution_date', { notBeforeToday: true })),
  rf.lookup('bank_account_id', 'bankAccounts'),
  rf.bool('include_skonto', { defaultValue: true }),
  rf.bool('net_credit_notes', { defaultValue: true }),
  rf.multiLookup('supplier_ids', 'suppliers'),
  rf.textarea('notes', { maxLength: 2000 }),
];

const AGING_FIELDS = [
  rf.date('as_of'),
  rf.lookup('supplier_id', 'suppliers'),
  rf.text('currency', { maxLength: 3 }),
];

const TERM_FIELDS = [
  req(rf.lookup('supplier_id', 'suppliers')),
  rf.text('clause', { maxLength: 255 }),
  ...SKONTO_FIELDS,
  rf.integer('net_days', { min: 0, max: 730 }),
  rf.text('reference', { maxLength: 100 }),
  rf.date('valid_from'),
  rf.date('valid_to', { notBefore: 'valid_from' }),
  rf.bool('is_active', { defaultValue: true }),
  rf.textarea('notes', { maxLength: 2000 }),
];

/** Supplier open items with their holds, Skonto payment runs, aging report and Skonto terms of the accounts payable ledger. */
export const PAYABLES_LEDGER_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.PAYABLES_LEDGER',
  api: PayablesLedgerResourceService,
  tabs: [
    {
      id: 'open-items',
      titleKey: 'RES.P.ap_open_items',
      module: PAYABLES_MODULE,
      detailPath: '/accounts-payable/open-items/{id}',
      list: {
        path: '/accounts-payable/open-items',
        columns: [
          ...cols('supplier_name', 'document_number'),
          tagCol('kind'),
          col('due_date', 'date'),
          ...cols('currency'),
          col('original_amount', 'decimal'),
          col('open_amount', 'decimal'),
          ...cols('days_past_due'),
          col('skonto_deadline_date', 'date'),
          col('net_payable_with_skonto', 'decimal'),
          tagCol('status'),
        ],
        filters: [
          rf.select('status', OPEN_ITEM_STATUSES),
          rf.select('kind', ITEM_KINDS),
          rf.date('due_from'),
          rf.date('due_to'),
        ],
      },
      create: act('POST', 'RES.A.new_ap_open_item', '/accounts-payable/open-items', {
        fields: OPEN_ITEM_FIELDS,
      }),
      rowActions: [
        act('GET', 'RES.A.ap_item_history', '/accounts-payable/open-items/{id}/history', {
          showResult: true,
        }),
        act('PUT', 'RES.A.edit_skonto_terms', '/accounts-payable/open-items/{id}/skonto-terms', {
          fields: SKONTO_FIELDS,
          prefill: true,
          visible: whenIn('status', 'open', 'blocked', 'disputed'),
        }),
        act('POST', 'RES.A.block_ap_item', '/accounts-payable/open-items/{id}/block', {
          fields: REASON_FIELDS,
          visible: whenIn('status', 'open'),
        }),
        act('POST', 'RES.A.dispute_ap_item', '/accounts-payable/open-items/{id}/dispute', {
          fields: REASON_FIELDS,
          visible: whenIn('status', 'open'),
        }),
        act('POST', 'RES.A.release_ap_item', '/accounts-payable/open-items/{id}/release', {
          fields: REASON_FIELDS,
          visible: whenIn('status', 'blocked', 'disputed'),
        }),
      ],
    },
    {
      id: 'payment-runs',
      titleKey: 'RES.P.ap_payment_runs',
      module: PAYABLES_MODULE,
      detailPath: '/accounts-payable/payment-runs/{id}',
      list: {
        path: '/accounts-payable/payment-runs',
        columns: [
          ...cols('run_number', 'currency'),
          col('cutoff_date', 'date'),
          col('execution_date', 'date'),
          col('totals.net_total', 'decimal'),
          ...cols('totals.items_count'),
          tagCol('status'),
        ],
        filters: [rf.select('status', RUN_STATUSES), rf.lookup('supplier_id', 'suppliers')],
      },
      create: act('POST', 'RES.A.new_payment_run', '/accounts-payable/payment-runs', {
        fields: RUN_FIELDS,
      }),
      toolbar: [
        act('POST', 'RES.A.preview_payment_run', '/accounts-payable/payment-runs/preview', {
          fields: RUN_FIELDS,
          showResult: true,
        }),
      ],
      rowActions: [
        act('POST', 'RES.A.submit_payment_run', '/accounts-payable/payment-runs/{id}/submit', {
          confirm: true,
          visible: whenIn('status', 'draft', 'rejected'),
        }),
        act('POST', 'RES.A.recall_payment_run', '/accounts-payable/payment-runs/{id}/recall', {
          confirm: true,
          visible: whenIn('status', 'pending_cfo_approval'),
        }),
        act(
          'DELETE',
          'RES.A.remove_run_item',
          '/accounts-payable/payment-runs/{id}/items/{itemId}',
          {
            fields: [req(rf.uuid('itemId', { labelKey: 'RES.F.payment_run_item_id' }))],
            confirm: true,
            danger: true,
            visible: whenIn('status', 'draft'),
          },
        ),
        act('POST', 'RES.ACTION.CANCEL', '/accounts-payable/payment-runs/{id}/cancel', {
          fields: [rf.textarea('reason', { maxLength: 1000 })],
          danger: true,
          visible: whenIn('status', 'draft', 'pending_cfo_approval', 'authorized', 'rejected'),
        }),
      ],
    },
    {
      id: 'payment-run-approvals',
      titleKey: 'RES.P.ap_payment_run_approvals',
      module: PAYABLES_APPROVAL_MODULE,
      detailPath: '/accounts-payable/payment-runs/{id}',
      list: {
        path: '/accounts-payable/payment-runs',
        columns: [
          ...cols('run_number', 'currency'),
          col('execution_date', 'date'),
          col('totals.net_total', 'decimal'),
          tagCol('status'),
        ],
        filters: [rf.select('status', RUN_STATUSES)],
      },
      rowActions: [
        act('POST', 'RES.A.approve', '/accounts-payable/payment-runs/{id}/approve', {
          confirm: true,
          visible: whenIn('status', 'pending_cfo_approval'),
        }),
        act('POST', 'RES.A.reject_payment_run', '/accounts-payable/payment-runs/{id}/reject', {
          fields: REASON_FIELDS,
          danger: true,
          visible: whenIn('status', 'pending_cfo_approval'),
        }),
        act('POST', 'RES.A.execute_payment_run', '/accounts-payable/payment-runs/{id}/execute', {
          confirm: true,
          visible: whenIn('status', 'authorized'),
        }),
      ],
    },
    {
      id: 'aging',
      titleKey: 'RES.P.ap_aging',
      module: PAYABLES_MODULE,
      list: {
        path: '/accounts-payable/aging',
        columns: [],
        filters: AGING_FIELDS,
        report: true,
      },
      toolbar: [
        act('GET', 'RES.A.export_pdf', '/accounts-payable/aging/export/pdf', {
          fields: AGING_FIELDS,
          download: true,
        }),
        act('GET', 'RES.A.export_xlsx', '/accounts-payable/aging/export/xlsx', {
          fields: AGING_FIELDS,
          download: true,
        }),
      ],
    },
    {
      id: 'supplier-terms',
      titleKey: 'RES.P.ap_supplier_terms',
      module: PAYABLES_MODULE,
      list: {
        path: '/accounts-payable/supplier-terms',
        columns: [
          ...cols('supplier_id', 'clause'),
          col('skonto_percentage', 'decimal'),
          ...cols('skonto_days', 'net_days'),
          col('valid_from', 'date'),
          col('valid_to', 'date'),
          col('is_active', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_supplier_term', '/accounts-payable/supplier-terms', {
        fields: TERM_FIELDS,
      }),
      toolbar: [
        act('POST', 'RES.A.parse_skonto_clause', '/accounts-payable/supplier-terms/parse', {
          fields: [req(rf.text('clause', { maxLength: 255 }))],
          showResult: true,
        }),
      ],
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/accounts-payable/supplier-terms/{id}', {
          fields: TERM_FIELDS,
          prefill: true,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/accounts-payable/supplier-terms/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
  ],
};
