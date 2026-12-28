import { ControllingSetupResourceService } from '@core/api/controlling-setup-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const MODULE = 'controlling';

const CENTER_TYPES = [
  'production',
  'commercial',
  'administrative',
  'auxiliary_service',
  'profit_center',
] as const;
const JOB_STATUSES = ['planned', 'in_progress', 'completed', 'closed'] as const;
const DRIVER_TYPES = [
  'fixed_percentage',
  'direct_revenue_share',
  'direct_labor_hours',
  'direct_cogs_share',
  'machine_hours',
  'headcount',
  'square_meters',
] as const;

const COST_CENTER_FIELDS = [
  req(rf.text('code', { maxLength: 40 })),
  req(rf.text('name', { maxLength: 160 })),
  req(rf.select('center_type', CENTER_TYPES)),
  rf.lookup('parent_id', 'costCenters'),
  rf.lookup('responsible_user_id', 'members'),
  rf.date('valid_from'),
  rf.date('valid_to', { notBefore: 'valid_from' }),
  rf.bool('is_active', { defaultValue: true }),
];

const JOB_FIELDS = [
  req(rf.text('code', { maxLength: 40 })),
  req(rf.text('name', { maxLength: 160 })),
  rf.uuid('customer_id'),
  rf.uuid('sales_order_id'),
  rf.lookup('cost_center_id', 'costCenters'),
  rf.select('status', JOB_STATUSES),
  rf.date('start_date'),
  rf.date('end_date', { notBefore: 'start_date' }),
  rf.decimal('contract_value', { min: 0 }),
  rf.decimal('estimated_cost_budget', { min: 0 }),
];

const ALLOCATION_RULE_FIELDS = [
  req(rf.text('name', { maxLength: 160 })),
  req(rf.lookup('source_cost_center_id', 'costCenters')),
  req(rf.select('driver_type', DRIVER_TYPES)),
  rf.integer('step_order', { min: 1 }),
  req(
    rf.lines('recipients', [
      req(rf.select('type', ['cost_center', 'job'])),
      req(rf.uuid('id', { labelKey: 'RES.F.recipient_id' })),
      rf.decimal('weight', { min: 0 }),
    ]),
  ),
  rf.bool('is_active', { defaultValue: true }),
];

/** The balances are typed in when the snapshot is manual and computed from the books otherwise. */
const MANUAL_BALANCE = { min: 0, requiredIf: { field: 'mode', value: 'manual' } } as const;

const KPI_SNAPSHOT_FIELDS = [
  req(rf.date('snapshot_date')),
  req(rf.select('mode', ['compute', 'manual'], { defaultValue: 'compute' })),
  rf.decimal('accounts_receivable_balance', MANUAL_BALANCE),
  rf.decimal('accounts_payable_balance', MANUAL_BALANCE),
  rf.decimal('inventory_valuation_balance', MANUAL_BALANCE),
  rf.decimal('overdue_receivables_balance', { min: 0 }),
  rf.decimal('cash_and_bank_balance'),
  rf.decimal('credit_sales_period', { min: 0 }),
  rf.decimal('credit_purchases_period', { min: 0 }),
  rf.decimal('cogs_period', { min: 0 }),
];

/** Master data of the controlling cockpit (cost centers, analytical jobs, overhead allocation rules) and the working capital snapshots. */
export const CONTROLLING_SETUP_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.CONTROLLING_SETUP',
  api: ControllingSetupResourceService,
  tabs: [
    {
      id: 'cost-centers',
      titleKey: 'RES.P.cost_centers',
      module: MODULE,
      list: {
        path: '/controlling/cost-centers',
        columns: [
          ...cols('code', 'name'),
          tagCol('center_type'),
          col('valid_from', 'date'),
          col('valid_to', 'date'),
          col('is_active', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_cost_center', '/controlling/cost-centers', {
        fields: COST_CENTER_FIELDS,
      }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/controlling/cost-centers/{id}', {
          fields: COST_CENTER_FIELDS,
          prefill: true,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/controlling/cost-centers/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
    {
      id: 'jobs',
      titleKey: 'RES.P.analytical_jobs',
      module: MODULE,
      list: {
        path: '/controlling/jobs',
        columns: [
          ...cols('code', 'name'),
          tagCol('status'),
          col('start_date', 'date'),
          col('end_date', 'date'),
          col('contract_value', 'decimal'),
          col('estimated_cost_budget', 'decimal'),
        ],
      },
      create: act('POST', 'RES.A.new_analytical_job', '/controlling/jobs', { fields: JOB_FIELDS }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/controlling/jobs/{id}', {
          fields: JOB_FIELDS,
          prefill: true,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/controlling/jobs/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
    {
      id: 'allocation-rules',
      titleKey: 'RES.P.allocation_rules',
      module: MODULE,
      list: {
        path: '/controlling/allocation-rules',
        columns: [...cols('step_order', 'name'), tagCol('driver_type'), col('is_active', 'bool')],
      },
      create: act('POST', 'RES.A.new_allocation_rule', '/controlling/allocation-rules', {
        fields: ALLOCATION_RULE_FIELDS,
      }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/controlling/allocation-rules/{id}', {
          fields: ALLOCATION_RULE_FIELDS,
          prefill: true,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/controlling/allocation-rules/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
    {
      id: 'financial-kpis',
      titleKey: 'RES.P.financial_kpis',
      module: MODULE,
      list: {
        path: '/analytics/financial-kpis',
        columns: [],
        filters: [rf.date('as_of')],
        report: true,
      },
      toolbar: [
        act('POST', 'RES.A.new_kpi_snapshot', '/analytics/financial-kpis/snapshots', {
          fields: KPI_SNAPSHOT_FIELDS,
          showResult: true,
        }),
      ],
    },
  ],
};
