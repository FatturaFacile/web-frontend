import { TransferDiscrepanciesResourceService } from '@core/api/transfer-discrepancies-resource.service';
import { act, col, cols, ResourcePageConfig, rf, req, tagCol, whenIn } from '@shared';

const RESOLUTIONS = ['approved_write_off', 'carrier_claim', 'returned_to_origin'] as const;

/** Stock travelling between the warehouses and the shortages or damages found when it arrives. */
export const TRANSFER_DISCREPANCIES_PAGE: ResourcePageConfig = {
  titleKey: 'RES.PAGE.TRANSFER_DISCREPANCIES',
  api: TransferDiscrepanciesResourceService,
  tabs: [
    {
      id: 'discrepancies',
      titleKey: 'RES.P.transfer_discrepancies',
      module: 'inventory',
      list: {
        path: '/inventory/transfer-discrepancies',
        columns: [
          ...cols('transfer_order_id', 'stock_item_id'),
          col('discrepancy_qty', 'decimal'),
          col('shortage_qty', 'decimal'),
          col('damage_qty', 'decimal'),
          ...cols('discrepancy_reason'),
          tagCol('status'),
        ],
        filters: [rf.select('status', ['pending_approval', ...RESOLUTIONS])],
      },
      rowActions: [
        act('POST', 'RES.A.resolve_discrepancy', '/inventory/transfer-discrepancies/{id}/resolve', {
          fields: [req(rf.select('resolution', RESOLUTIONS))],
          visible: whenIn('status', 'pending_approval'),
        }),
      ],
    },
    {
      id: 'in-transit',
      titleKey: 'RES.P.stock_in_transit',
      module: 'inventory',
      list: {
        path: '/inventory/in-transit',
        columns: [
          ...cols('transfer_number', 'sku'),
          col('shipped_qty', 'decimal'),
          col('received_qty', 'decimal'),
          col('damaged_qty', 'decimal'),
          col('outstanding_qty', 'decimal'),
          col('shipped_at', 'datetime'),
          tagCol('status'),
        ],
        filters: [rf.lookup('destination_warehouse_id', 'warehouses')],
      },
    },
  ],
};
