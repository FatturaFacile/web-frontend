import { PrintLogosResourceService } from '@core/api/print-logos-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req } from '@shared';

/** Logo files the letterhead profiles can use. */
export const PRINT_LOGOS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.PRINT_LOGOS',
  api: PrintLogosResourceService,
  tabs: [
    {
      id: 'print-logos',
      titleKey: 'RES.P.print_logos',
      module: 'print_designer',
      list: {
        path: '/print-templates/letterhead-profiles/logos',
        columns: [
          ...cols('name', 'content_type', 'size_bytes'),
          col('in_use', 'bool'),
          col('uploaded_at', 'datetime'),
        ],
      },
      create: act('POST', 'RES.A.upload_print_logo', '/print-templates/letterhead-profiles/logos', {
        fields: [req(rf.file('file'))],
      }),
      rowActions: [
        act('DELETE', 'RES.ACTION.DELETE', '/print-templates/letterhead-profiles/logos/{name}', {
          confirm: true,
          danger: true,
          // The API refuses (409 logo_in_use) a logo that a letterhead profile still uses.
          visible: (row) => row['in_use'] === false,
        }),
      ],
    },
  ],
};
