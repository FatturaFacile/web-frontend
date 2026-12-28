import { ItalianVatSectionsResourceService } from '@core/api/italian-vat-sections-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const REGISTER_TYPES = ['sales', 'purchases'] as const;

const RECEIPTS_FIELDS = [
  req(rf.date('entry_date')),
  rf.uuid('section_id'),
  req(
    rf.lines('lines', [
      req(rf.decimal('rate', { min: 0, max: 100 })),
      req(rf.decimal('gross', { positive: true })),
      rf.text('nature', { maxLength: 6 }),
    ]),
  ),
];

const EXPORTER_PLAFOND_FIELDS = [
  rf.select('mode', ['calendar_year', 'mobile_12_months']),
  rf.date('as_of'),
];

/** Sectionals (sezionali) of the Italian VAT registers, the takings recorded in them and the plafond of the habitual exporter. */
export const ITALIAN_VAT_SECTIONS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.ITALIAN_VAT_SECTIONS',
  api: ItalianVatSectionsResourceService,
  tabs: [
    {
      id: 'sections',
      titleKey: 'RES.P.vat_sections',
      module: 'italian_vat',
      list: {
        path: '/italian-vat/sections',
        columns: [tagCol('register_type'), ...cols('code', 'name'), col('is_active', 'bool')],
        filters: [rf.select('register_type', REGISTER_TYPES)],
      },
      create: act('POST', 'RES.A.new_vat_section', '/italian-vat/sections', {
        fields: [
          req(rf.select('register_type', REGISTER_TYPES)),
          req(rf.text('code', { maxLength: 20 })),
          req(rf.text('name', { maxLength: 120 })),
          rf.bool('is_active', { defaultValue: true }),
        ],
      }),
      toolbar: [
        act('POST', 'RES.A.register_receipts_by_rate', '/italian-vat/receipts/by-rate', {
          fields: RECEIPTS_FIELDS,
          showResult: true,
        }),
        act('POST', 'RES.A.import_daily_takings', '/italian-vat/register-bridge/corrispettivi', {
          fields: [req(rf.date('from')), req(rf.date('to', { notBefore: 'from' }))],
          showResult: true,
        }),
      ],
      rowActions: [
        act('PUT', 'RES.ACTION.EDIT', '/italian-vat/sections/{id}', {
          fields: [
            req(rf.text('name', { maxLength: 120 })),
            rf.bool('is_active', { defaultValue: true }),
          ],
          prefill: true,
        }),
      ],
    },
    {
      id: 'exporter-plafond',
      titleKey: 'RES.P.exporter_plafond',
      module: 'italian_vat',
      list: {
        path: '/italian-vat/plafond/exporter',
        columns: [],
        filters: EXPORTER_PLAFOND_FIELDS,
        report: true,
      },
      toolbar: [
        act('POST', 'RES.A.evaluate_exporter_plafond', '/italian-vat/plafond/exporter/evaluate', {
          fields: EXPORTER_PLAFOND_FIELDS,
          showResult: true,
        }),
      ],
    },
  ],
};
