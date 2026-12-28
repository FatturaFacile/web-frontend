import { act, col, cols, ResourcePageConfig, ResourcePanelConfig, rf, req, tagCol } from '@shared';

const COST_CATEGORIES = ['labour', 'material', 'supplier', 'fleet', 'expense', 'equipment'] as const;
const DEPENDENCY_TYPES = ['finish_to_start', 'start_to_start', 'finish_to_finish', 'start_to_finish'] as const;

const WIP_METHODS = ['cost_to_cost_percentage_of_completion', 'completed_contract', 'milestone_progress'] as const;
const PO_COST_CATEGORIES = ['Materials', 'ExternalServices', 'InternalLabor', 'Rentals', 'Travel'] as const;
/** Link types of the portfolio plans: finish and start of the two nodes. */
const PLAN_LINK_TYPES = ['FS', 'SS', 'FF', 'SF'] as const;
const PLAN_STATUSES = ['Planning', 'Active', 'OnHold', 'Completed', 'Cancelled'] as const;
const PLAN_TYPES = ['ClientBillable', 'InternalRAndD', 'CapexInvestment'] as const;

const COST_FIELDS = [
  req(rf.select('cost_category', COST_CATEGORIES)),
  req(rf.text('cost_source_type', { maxLength: 100 })),
  req(rf.uuid('cost_source_id')),
  rf.text('description'),
  req(rf.decimal('quantity', { positive: true })),
  req(rf.decimal('unit_cost', { min: 0 })),
  rf.decimal('total_cost', { min: 0 }),
  req(rf.date('incurred_date')),
  rf.uuid('phase_id'),
  rf.uuid('task_id'),
  rf.text('uom'),
  rf.bool('is_billable'),
];

/**
 * Per-project panels (the project id fills `{project_id}` through the panel context): billing events, forecast,
 * EVM and financial snapshots, cost ledger, audit trail, critical path with task dependencies and assignments, direct cost entries.
 */
export const PROJECT_TOOL_PANELS: readonly ResourcePanelConfig[] = [
  {
    id: 'billing-events',
    titleKey: 'RES.P.billing_events',
    module: 'projects',
    list: {
      path: '/projects/{project_id}/billing-events',
      columns: [...cols('type', 'description'), col('amount', 'decimal'), col('created_at', 'datetime')],
    },
    toolbar: [
      act('POST', 'RES.A.run_wip_valuation', '/projects/{project_id}/wip-valuations', {
        fields: [req(rf.date('period_end_date')), rf.select('valuation_method', WIP_METHODS)],
        showResult: true,
      }),
    ],
  },
  {
    id: 'forecast',
    titleKey: 'RES.P.project_forecast',
    module: 'projects',
    list: { path: '/projects/{project_id}/forecast', columns: [], report: true },
  },
  {
    id: 'evm-snapshots',
    titleKey: 'RES.P.evm_snapshots',
    module: 'projects',
    list: { path: '/projects/{project_id}/evm-snapshots', columns: [col('snapshot_date', 'date'), ...cols('pv', 'ev', 'ac', 'cpi', 'spi')] },
  },
  {
    id: 'financial-snapshots',
    titleKey: 'RES.P.financial_snapshots',
    module: 'projects',
    list: {
      path: '/projects/{project_id}/evm/snapshots',
      columns: [
        col('snapshot_date', 'date'),
        ...cols('currency_code'),
        col('budget_at_completion_bac', 'decimal'),
        col('planned_value_pv', 'decimal'),
        col('earned_value_ev', 'decimal'),
        col('actual_cost_ac', 'decimal'),
        col('committed_cost', 'decimal'),
        col('cost_performance_index_cpi', 'decimal'),
        col('schedule_performance_index_spi', 'decimal'),
        col('estimate_at_completion_eac', 'decimal'),
        col('gross_margin_percent', 'decimal'),
        tagCol('snapshot_trigger'),
      ],
    },
  },
  {
    id: 'cost-ledger',
    titleKey: 'RES.P.project_cost_ledger',
    module: 'projects',
    list: {
      path: '/projects/{project_id}/evm/ledger',
      columns: [
        col('posting_date', 'date'),
        tagCol('source_type'),
        ...cols('source_document_reference'),
        col('committed_amount', 'decimal'),
        col('actual_amount', 'decimal'),
        ...cols('currency_code'),
        col('is_reconciled', 'bool'),
      ],
    },
    toolbar: [
      // An order over the tolerance answers 422 and opens a derogation request.
      act('POST', 'RES.A.check_po_budget', '/projects/{project_id}/po-budget-check', {
        fields: [
          req(rf.uuid('wbs_node_id')),
          req(rf.uuid('purchase_order_id')),
          req(rf.select('cost_category', PO_COST_CATEGORIES)),
          req(rf.decimal('amount', { min: 0 })),
        ],
        showResult: true,
      }),
    ],
  },
  {
    id: 'audit-trail',
    titleKey: 'RES.P.audit_trail',
    module: 'projects',
    list: { path: '/projects/{project_id}/audit-trail', columns: [...cols('action', 'entity_type', 'user_id'), col('created_at', 'datetime')] },
  },
  {
    id: 'costs-direct',
    titleKey: 'RES.P.direct_costs',
    module: 'projects',
    list: {
      path: '/projects/{project_id}/costs',
      columns: [tagCol('cost_category'), ...cols('description'), col('quantity', 'decimal'), col('total_cost', 'decimal'), col('incurred_date', 'date')],
    },
    create: act('POST', 'RES.A.new_cost', '/projects/{project_id}/costs', { fields: COST_FIELDS }),
  },
  {
    id: 'critical-path',
    titleKey: 'RES.P.critical_path',
    module: 'projects',
    list: { path: '/projects/{project_id}/critical-path', columns: [], report: true },
    toolbar: [
      act('POST', 'RES.A.add_dependency', '/projects/tasks/{task_id}/dependencies', {
        fields: [
          req(rf.uuid('task_id')),
          req(rf.uuid('predecessor_task_id', { differentFrom: 'task_id' })),
          rf.select('dependency_type', DEPENDENCY_TYPES),
          rf.integer('lag_days'),
        ],
      }),
      act('DELETE', 'RES.A.remove_dependency', '/projects/task-dependencies/{dependency_id}', {
        fields: [req(rf.uuid('dependency_id'))],
        confirm: true,
      }),
      act('POST', 'RES.A.assign_task', '/projects/tasks/{task_id}/assignments', {
        fields: [req(rf.uuid('task_id')), req(rf.uuid('user_id')), req(rf.decimal('allocated_hours', { positive: true })), rf.text('role_description')],
      }),
      act('DELETE', 'RES.A.remove_assignment', '/projects/task-assignments/{assignment_id}', {
        fields: [req(rf.uuid('assignment_id'))],
        confirm: true,
      }),
    ],
  },
];

/** Company-wide planning: rate cards, resource capacity, templates, weekly timesheets, unbilled hours and portfolio plans. */
export const PROJECT_PLANNING_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.PROJECT_PLANNING',
  tabs: [
    {
      id: 'rate-cards',
      titleKey: 'RES.P.rate_cards',
      module: 'projects',
      list: {
        path: '/projects/rate-cards',
        columns: [
          ...cols('project_id', 'user_id', 'role'),
          col('cost_rate', 'decimal'),
          col('bill_rate', 'decimal'),
          col('valid_from', 'date'),
          col('valid_to', 'date'),
        ],
      },
      create: act('POST', 'RES.A.new_rate_card', '/projects/rate-cards', {
        fields: [
          rf.uuid('project_id'),
          rf.uuid('user_id'),
          rf.text('role'),
          req(rf.decimal('cost_rate', { min: 0 })),
          req(rf.decimal('bill_rate', { min: 0 })),
          rf.date('valid_from'),
          rf.date('valid_to', { notBefore: 'valid_from' }),
        ],
      }),
      rowActions: [act('DELETE', 'RES.ACTION.DELETE', '/projects/rate-cards/{id}', { confirm: true, danger: true })],
    },
    {
      id: 'resource-capacity',
      titleKey: 'RES.P.resource_capacity',
      module: 'projects',
      list: {
        path: '/projects/resource-capacity',
        columns: [],
        filters: [req(rf.date('from')), req(rf.date('to', { notBefore: 'from' })), rf.uuid('user_id')],
        report: true,
        manual: true,
      },
    },
    {
      id: 'templates',
      titleKey: 'RES.P.project_templates',
      module: 'projects',
      list: {
        path: '/projects/templates',
        columns: [...cols('code', 'name', 'description', 'node_count', 'dependency_count'), col('is_active', 'bool')],
      },
      rowActions: [act('DELETE', 'RES.ACTION.DELETE', '/projects/templates/{id}', { confirm: true, danger: true })],
    },
    {
      id: 'timesheet-weeks',
      titleKey: 'RES.P.timesheet_weeks',
      module: 'projects',
      list: {
        path: '/projects/timesheets/matrix',
        columns: [],
        filters: [rf.lookup('employee_id', 'members'), rf.text('week', { labelKey: 'RES.F.week_iso' })],
        report: true,
        manual: true,
      },
      toolbar: [
        // Managers only: an approved week can no longer be changed once it is locked.
        act('POST', 'RES.A.lock_timesheet', '/projects/timesheets/periods/{period_id}/lock', {
          fields: [req(rf.uuid('period_id', { labelKey: 'RES.F.timesheet_period_id' }))],
          danger: true,
          confirm: true,
          showResult: true,
        }),
      ],
    },
    {
      id: 'unbilled-hours',
      titleKey: 'RES.P.unbilled_hours',
      module: 'projects',
      list: {
        path: '/projects/timesheets/unbilled',
        columns: [],
        filters: [rf.uuid('project_id'), rf.date('up_to')],
        report: true,
      },
    },
    {
      id: 'portfolio-plans',
      titleKey: 'RES.P.portfolio_plans',
      module: 'projects',
      list: {
        path: '/project-portfolio',
        columns: [],
        filters: [rf.text('search'), rf.select('status', PLAN_STATUSES), rf.select('project_type', PLAN_TYPES)],
        report: true,
      },
      toolbar: [
        act('GET', 'RES.A.view_plan', '/project-portfolio/{plan_id}', { fields: [req(rf.uuid('plan_id'))], showResult: true }),
        act('PUT', 'RES.A.edit_plan_dependency', '/project-portfolio/{plan_id}/dependencies/{dependency_id}', {
          fields: [
            req(rf.uuid('plan_id')),
            req(rf.uuid('dependency_id')),
            rf.select('dependency_type', PLAN_LINK_TYPES),
            rf.integer('lag_days', { min: -365, max: 365 }),
          ],
          showResult: true,
        }),
        act('DELETE', 'RES.A.delete_plan', '/project-portfolio/{plan_id}', {
          fields: [req(rf.uuid('plan_id'))],
          confirm: true,
          danger: true,
        }),
      ],
    },
  ],
};
