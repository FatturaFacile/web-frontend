import { IndustrialDriversResourceService } from '@core/api/industrial-drivers-resource.service';
import { act, col, cols, ResourcePageConfig, ResourceRow, rf, req, tagCol } from '@shared';

const SOURCE_MODULES = [
  'MANUAL',
  'MES_MOD061',
  'WMS_MOD051',
  'PAYROLL_MOD075',
  'GL_ACCOUNTS',
] as const;
const DRIVER_TYPES = ['FIXED', 'VARIABLE', 'STATISTICAL'] as const;

const DRIVER_FIELDS = [
  req(rf.text('code', { maxLength: 40 })),
  req(rf.text('name', { maxLength: 160 })),
  req(rf.text('unit_of_measure', { maxLength: 40 })),
  rf.select('source_module', SOURCE_MODULES),
  rf.select('driver_type', DRIVER_TYPES),
];

/** Allocation drivers of the industrial accounting: the shared ones (`is_global`) are read-only. */
export const INDUSTRIAL_DRIVERS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.INDUSTRIAL_DRIVERS',
  api: IndustrialDriversResourceService,
  tabs: [
    {
      id: 'drivers',
      titleKey: 'RES.P.allocation_drivers',
      module: 'industrial_costing',
      list: {
        path: '/industrial-accounting/drivers',
        columns: [
          ...cols('code', 'name', 'unit_of_measure'),
          tagCol('source_module'),
          tagCol('driver_type'),
          col('is_global', 'bool'),
        ],
      },
      create: act('POST', 'RES.A.new_allocation_driver', '/industrial-accounting/drivers', {
        fields: DRIVER_FIELDS,
      }),
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/industrial-accounting/drivers/{id}', {
          fields: DRIVER_FIELDS,
          prefill: true,
          visible: (row: ResourceRow) => row['is_global'] !== true,
        }),
      ],
    },
  ],
};
