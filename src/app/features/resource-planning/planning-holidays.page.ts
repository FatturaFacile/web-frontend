import { PlanningHolidaysResourceService } from '@core/api/planning-holidays-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const MODULE = 'resource_planning';
const COUNTRIES = ['CH', 'IT'] as const;
const BOOKING_TYPES = ['SoftTentative', 'HardCommitted'] as const;

/** Public and local holidays that reduce the planned capacity, the weekly capacity snapshots and the actuals of the allocations. */
export const PLANNING_HOLIDAYS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.PLANNING_HOLIDAYS',
  api: PlanningHolidaysResourceService,
  tabs: [
    {
      id: 'holidays',
      titleKey: 'RES.P.planning_holidays',
      module: MODULE,
      list: {
        path: '/resource-planning/holidays',
        columns: [col('date', 'date'), ...cols('name', 'day_fraction')],
        filters: [
          req(rf.select('country', COUNTRIES)),
          rf.text('region', { maxLength: 10 }),
          rf.text('municipality', { maxLength: 120 }),
          rf.integer('year', { min: 2000, max: 2100 }),
        ],
        manual: true,
      },
    },
    {
      id: 'local-holidays',
      titleKey: 'RES.P.local_holidays',
      module: MODULE,
      list: {
        path: '/resource-planning/local-holidays',
        columns: cols(
          'country',
          'region_code',
          'municipality',
          'day',
          'month',
          'year',
          'name',
          'day_fraction',
        ),
      },
      create: act('POST', 'RES.A.new_local_holiday', '/resource-planning/local-holidays', {
        fields: [
          req(rf.select('country', COUNTRIES)),
          rf.text('region_code', { maxLength: 10 }),
          rf.text('municipality', { maxLength: 120 }),
          req(rf.integer('month', { min: 1, max: 12 })),
          req(rf.integer('day', { min: 1, max: 31 })),
          rf.integer('year', { min: 2000, max: 2100 }),
          req(rf.text('name', { maxLength: 150 })),
          rf.decimal('day_fraction', { min: 0, max: 1 }),
        ],
      }),
      rowActions: [
        act('DELETE', 'RES.ACTION.DELETE', '/resource-planning/local-holidays/{id}', {
          confirm: true,
          danger: true,
        }),
      ],
    },
    {
      id: 'capacity-snapshots',
      titleKey: 'RES.P.capacity_snapshots',
      module: MODULE,
      list: {
        path: '/resource-planning/capacity/snapshots',
        columns: [
          ...cols('employee_id'),
          col('week_start_date', 'date'),
          col('contractual_hours', 'decimal'),
          col('leave_and_holiday_hours', 'decimal'),
          col('net_available_hours', 'decimal'),
          col('billable_booked_hours', 'decimal'),
          col('internal_booked_hours', 'decimal'),
          col('utilization_rate_percent', 'decimal'),
        ],
      },
      toolbar: [
        act(
          'POST',
          'RES.A.recalculate_capacity',
          '/resource-planning/capacity/snapshots/recalculate',
          {
            fields: [req(rf.date('from')), req(rf.date('to', { notBefore: 'from' }))],
            showResult: true,
          },
        ),
      ],
    },
    {
      id: 'allocation-actuals',
      titleKey: 'RES.P.allocation_actuals',
      module: MODULE,
      list: {
        path: '/resource-planning/allocations',
        columns: [
          ...cols('employee_name', 'project_name', 'wbs_node_title'),
          tagCol('booking_type'),
          col('start_date', 'date'),
          col('end_date', 'date'),
          col('total_allocated_hours', 'decimal'),
        ],
        filters: [
          req(rf.date('from')),
          req(rf.date('to', { notBefore: 'from' })),
          rf.lookup('employee_id', 'employees'),
          rf.uuid('project_id'),
          rf.select('booking_type', BOOKING_TYPES),
        ],
        manual: true,
      },
      rowActions: [
        act('GET', 'RES.A.view_actuals', '/resource-planning/allocations/{id}/actuals', {
          showResult: true,
        }),
      ],
    },
  ],
};
