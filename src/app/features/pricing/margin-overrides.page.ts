import { MarginOverridesResourceService } from '@core/api/margin-overrides-resource.service';
import { col, cols, ResourcePageConfig, rf, tagCol } from '@shared';

/** Register of the approved sales below the margin threshold: document, margin, threshold, approver and reason. */
export const MARGIN_OVERRIDES_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.MARGIN_OVERRIDES',
  api: MarginOverridesResourceService,
  tabs: [
    {
      id: 'margin-overrides',
      titleKey: 'RES.P.margin_overrides',
      module: 'pricing',
      list: {
        path: '/pricing/margin-overrides',
        columns: [
          col('approved_at', 'datetime'),
          tagCol('document_type'),
          ...cols('document_id'),
          col('calculated_margin_percent', 'decimal'),
          col('threshold_percent', 'decimal'),
          ...cols('approved_by_user_id', 'notes'),
        ],
        filters: [rf.uuid('document_id')],
      },
    },
  ],
};
