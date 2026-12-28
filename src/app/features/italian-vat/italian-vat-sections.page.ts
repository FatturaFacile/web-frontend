import { ItalianVatSectionsResourceService } from '@core/api/italian-vat-sections-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol } from '@shared';

const REGISTER_TYPES = ['sales', 'purchases'] as const;

/** Sectionals (sezionali) that number the documents of the Italian VAT registers. */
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
  ],
};
