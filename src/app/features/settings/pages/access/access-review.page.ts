import { AccessReviewResourceService } from '@core/api/access-review-resource.service';
import { act, col, cols, ResourcePageConfig, rf, tagCol } from '@shared';

/** Periodic review of who has access, and the audit entries carried by the restored backups. */
export const ACCESS_REVIEW_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.ACCESS_REVIEW',
  api: AccessReviewResourceService,
  tabs: [
    {
      id: 'access-review',
      titleKey: 'RES.P.access_review',
      module: 'system',
      list: {
        path: '/settings/access-review',
        columns: [
          ...cols('name', 'email'),
          tagCol('role'),
          ...cols('assigned_roles'),
          col('last_login_at', 'datetime'),
          col('inactive', 'bool'),
        ],
      },
    },
    {
      id: 'audit-archive',
      titleKey: 'RES.P.audit_archive',
      module: 'audit_trail',
      list: {
        path: '/settings/audit-logs/archive',
        columns: [...cols('restore_id'), col('archived_at', 'datetime'), ...cols('entries')],
      },
      rowActions: [
        act(
          'GET',
          'RES.A.audit_archive_entries',
          '/settings/audit-logs/archive?restore_id={restore_id}',
          {
            fields: [
              rf.integer('limit', { min: 1, max: 500, defaultValue: 100 }),
              rf.integer('cursor', { min: 0, labelKey: 'RES.F.skip_entries' }),
            ],
            showResult: true,
          },
        ),
      ],
    },
  ],
};
