import { AnalyticalDriversResourceService } from '@core/api/analytical-drivers-resource.service';
import { act, col, cols, ResourcePageConfig, ResourceRow, rf, req, tagCol } from '@shared';

const DRIVER_TYPES = [
  'AREA_SQM',
  'HEADCOUNT_FTE',
  'MACHINE_HOURS',
  'REVENUE_VOLUME',
  'FIXED_PERCENTAGE',
  'CUSTOM',
] as const;

const DRIVER_FIELDS = [
  req(rf.text('code', { maxLength: 40 })),
  req(rf.text('name', { maxLength: 160 })),
  req(rf.select('driver_type', DRIVER_TYPES)),
  rf.text('unit', { maxLength: 24 }),
  rf.bool('is_active', { defaultValue: true }),
];

const VALUES_FIELDS = [
  req(rf.text('period_key', { maxLength: 7 })),
  req(
    rf.lines('values', [
      req(rf.lookup('analytical_center_id', 'analyticalCenters')),
      req(rf.decimal('value', { min: 0 })),
    ]),
  ),
];

const isOwnDriver = (row: ResourceRow): boolean => row['is_system'] !== true;

/** Statistical drivers (square metres, headcount...) that apportion the shared costs, with their monthly values, and the tree position of the centers. */
export const ANALYTICAL_DRIVERS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.ANALYTICAL_DRIVERS',
  api: AnalyticalDriversResourceService,
  tabs: [
    {
      id: 'drivers',
      titleKey: 'RES.P.analytical_drivers',
      module: 'analytical_accounting',
      list: {
        path: '/analytical/drivers',
        columns: [
          ...cols('code', 'name'),
          tagCol('driver_type'),
          ...cols('unit'),
          col('is_system', 'bool'),
          col('is_active', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_analytical_driver', '/analytical/drivers', {
        fields: DRIVER_FIELDS,
      }),
      rowActions: [
        act('GET', 'RES.A.driver_values', '/analytical/drivers/{id}/values', { showResult: true }),
        act('PUT', 'RES.A.edit_driver_values', '/analytical/drivers/{id}/values', {
          fields: VALUES_FIELDS,
        }),
        act('PUT', 'RES.ACTION.EDIT', '/analytical/drivers/{id}', {
          fields: DRIVER_FIELDS,
          prefill: true,
          visible: isOwnDriver,
        }),
        act('DELETE', 'RES.ACTION.DELETE', '/analytical/drivers/{id}', {
          confirm: true,
          danger: true,
          visible: isOwnDriver,
        }),
      ],
    },
    {
      id: 'centers',
      titleKey: 'RES.P.analytical_centers',
      module: 'analytical_accounting',
      list: {
        path: '/analytical/centers',
        columns: [
          ...cols('code', 'name'),
          tagCol('center_type'),
          tagCol('category'),
          ...cols('depth', 'manager_name'),
          col('is_active', 'bool'),
        ],
      },
      rowActions: [
        act('GET', 'RES.A.center_ancestors', '/analytical/centers/{id}/ancestors', {
          showResult: true,
        }),
        act('GET', 'RES.A.center_descendants', '/analytical/centers/{id}/descendants', {
          showResult: true,
        }),
      ],
    },
  ],
};
