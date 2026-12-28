import { PackingSessionsResourceService } from '@core/api/packing-sessions-resource.service';
import { col, cols, ResourcePageConfig, rf, tagCol } from '@shared';

/** Packing sessions of every station with their order, delivery note and parcels. */
export const WMS_PACKING_SESSIONS_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.WMS_PACKING_SESSIONS',
  api: PackingSessionsResourceService,
  tabs: [
    {
      id: 'sessions',
      titleKey: 'RES.P.packing_sessions',
      module: 'wms',
      detailPath: '/wms/packing/sessions/{id}',
      list: {
        path: '/wms/packing/sessions',
        columns: [
          col('started_at', 'datetime'),
          tagCol('status'),
          ...cols('sales_order_id', 'picking_wave_id', 'delivery_note_number'),
          col('closed_at', 'datetime'),
        ],
        filters: [
          rf.select('status', ['open', 'weighing', 'closed', 'cancelled']),
          rf.uuid('wave_id'),
        ],
      },
    },
  ],
};
