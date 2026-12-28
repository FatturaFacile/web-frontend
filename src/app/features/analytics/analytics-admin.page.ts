import { AnalyticsAdminResourceService } from '@core/api/analytics-admin-resource.service';
import { act, col, cols, ResourcePageConfig, tagCol } from '@shared';

/** Pivot of the saved reports and administration of the analytical figures: reconciliation with the ledger and consolidation. */
export const ANALYTICS_ADMIN_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.ANALYTICS_ADMIN',
  api: AnalyticsAdminResourceService,
  tabs: [
    {
      id: 'saved-reports',
      titleKey: 'RES.P.designed_reports',
      module: 'analytics',
      list: {
        path: '/analytics/designed-reports',
        columns: [
          ...cols('name', 'description', 'dataset'),
          tagCol('visibility'),
          col('created_at', 'datetime'),
        ],
      },
      rowActions: [
        act('GET', 'RES.A.report_pivot', '/analytics/designed-reports/{id}/pivot', {
          showResult: true,
        }),
      ],
    },
    {
      id: 'dss-reconciliation',
      titleKey: 'RES.P.dss_reconciliation',
      module: 'bi_dss_admin',
      list: {
        path: '/analytics/dss/admin/reconciliation',
        columns: [],
        report: true,
        manual: true,
      },
      toolbar: [
        act('POST', 'RES.A.consolidate_dss', '/analytics/dss/admin/consolidate', {
          confirm: true,
          showResult: true,
        }),
      ],
    },
  ],
};
