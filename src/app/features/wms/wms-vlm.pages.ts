import { act, col, ResourceColumn, ResourceField, ResourcePageConfig, rf, req, whenIn } from '@shared';

/** Makers of vertical lift modules the WMS has a gateway driver for (`Modules\Wms\Vlm\Enums\VlmVendor`). */
export const WMS_VLM_VENDORS = ['modula', 'kardex', 'haenel'] as const;
export const WMS_VLM_DEVICE_STATUSES = ['offline', 'idle', 'busy', 'error'] as const;
export const WMS_VLM_REQUEST_TYPES = ['pick', 'put_away', 'inventory'] as const;
export const WMS_VLM_REQUEST_STATUSES = ['queued', 'dispatched', 'in_progress', 'completed', 'failed', 'cancelled'] as const;

const OPEN_STATUSES = ['queued', 'dispatched', 'in_progress'];

const label = (key: string): string => `VLM.F.${key}`;
const field = (f: ResourceField, key: string): ResourceField => ({ ...f, labelKey: label(key) });
const column = (key: string, labelName: string, type?: ResourceColumn['type']): ResourceColumn => col(key, type, label(labelName));

const WAREHOUSE_FILTER = field(rf.lookup('warehouse_id', 'warehouses'), 'WAREHOUSE');

function deviceFields(create: boolean): ResourceField[] {
  return [
    ...(create ? [field(req(rf.lookup('warehouse_id', 'warehouses')), 'WAREHOUSE')] : []),
    field(rf.lookup('warehouse_zone_id', 'zones', { dependsOn: 'warehouse_id' }), 'ZONE'),
    field(req(rf.text('code', { maxLength: 40 })), 'CODE'),
    field(req(rf.text('name', { maxLength: 120 })), 'NAME'),
    field(req(rf.select('vendor', WMS_VLM_VENDORS)), 'VENDOR'),
    ...(create
      ? [field(rf.text('endpoint_url', { maxLength: 255 }), 'ENDPOINT_URL'), field(rf.text('auth_token', { maxLength: 500, secret: true }), 'AUTH_TOKEN')]
      : [field(rf.text('endpoint_url', { maxLength: 255 }), 'ENDPOINT_URL')]),
    field(rf.bool('is_active', { defaultValue: true }), 'ACTIVE'),
    field(rf.textarea('notes', { maxLength: 5000 }), 'NOTES'),
  ];
}

const requestFields: ResourceField[] = [
  field(req(rf.select('request_type', WMS_VLM_REQUEST_TYPES)), 'REQUEST_TYPE'),
  field(req(rf.text('tray_code', { maxLength: 60 })), 'TRAY'),
  field(rf.integer('bay', { min: 1, max: 99, defaultValue: 1 }), 'BAY'),
  field(rf.text('position_code', { maxLength: 60 }), 'POSITION'),
  field(rf.lookup('stock_item_id', 'stockItems'), 'ITEM'),
  field(rf.decimal('quantity', { positive: true }), 'QUANTITY'),
];

/** Vertical lift modules (Modula, Kardex, Haenel): the registered lifts and the tray requests sent to them. */
export const WMS_VLM_PAGE: ResourcePageConfig = {
  titleKey: 'VLM.PAGE',
  tabs: [
    {
      id: 'vlm-requests',
      titleKey: 'VLM.TAB_REQUESTS',
      module: 'wms',
      list: {
        path: '/wms/vlm/requests',
        columns: [
          column('device.code', 'DEVICE'),
          column('request_type', 'REQUEST_TYPE', 'tag'),
          column('tray_code', 'TRAY'),
          column('bay', 'BAY'),
          column('stock_item.sku', 'ITEM'),
          column('quantity', 'QUANTITY', 'decimal'),
          column('quantity_confirmed', 'QUANTITY_CONFIRMED', 'decimal'),
          column('status', 'STATUS', 'tag'),
          column('attempts', 'ATTEMPTS'),
          column('dispatched_at', 'DISPATCHED_AT', 'datetime'),
          column('error_message', 'ERROR'),
        ],
        filters: [
          field(rf.select('status', WMS_VLM_REQUEST_STATUSES), 'STATUS'),
          field(rf.select('request_type', WMS_VLM_REQUEST_TYPES), 'REQUEST_TYPE'),
          field(rf.uuid('picking_task_id'), 'TASK'),
        ],
      },
      detailPath: '/wms/vlm/requests/{id}',
      rowActions: [
        act('POST', 'VLM.ACTION_POLL', '/wms/vlm/requests/{id}/poll', { visible: whenIn('status', 'dispatched', 'in_progress') }),
        act('POST', 'VLM.ACTION_RETRY', '/wms/vlm/requests/{id}/retry', { visible: whenIn('status', 'failed') }),
        act('POST', 'VLM.ACTION_CANCEL', '/wms/vlm/requests/{id}/cancel', { confirm: true, danger: true, visible: whenIn('status', ...OPEN_STATUSES) }),
      ],
    },
    {
      id: 'vlm-devices',
      titleKey: 'VLM.TAB_DEVICES',
      module: 'wms',
      list: {
        path: '/wms/vlm/devices',
        columns: [
          column('code', 'CODE'),
          column('name', 'NAME'),
          column('vendor', 'VENDOR', 'tag'),
          column('status', 'STATUS', 'tag'),
          column('zone.code', 'ZONE'),
          column('warehouse.code', 'WAREHOUSE'),
          column('endpoint_url', 'ENDPOINT_URL'),
          column('last_seen_at', 'LAST_SEEN', 'datetime'),
          column('last_error', 'LAST_ERROR'),
          column('is_active', 'ACTIVE', 'bool'),
        ],
        filters: [WAREHOUSE_FILTER, field(rf.select('vendor', WMS_VLM_VENDORS), 'VENDOR'), field(rf.select('status', WMS_VLM_DEVICE_STATUSES), 'STATUS')],
      },
      create: act('POST', 'VLM.ACTION_NEW_DEVICE', '/wms/vlm/devices', { fields: deviceFields(true), showResult: true }),
      detailPath: '/wms/vlm/devices/{id}',
      rowActions: [
        act('POST', 'VLM.ACTION_SEND_REQUEST', '/wms/vlm/devices/{id}/requests', { fields: requestFields, visible: (row) => row['is_active'] === true }),
        act('POST', 'VLM.ACTION_PING', '/wms/vlm/devices/{id}/ping'),
        act('PUT', 'RES.ACTION.EDIT', '/wms/vlm/devices/{id}', { prefill: true, fields: deviceFields(false) }),
        act('PUT', 'VLM.ACTION_SET_TOKEN', '/wms/vlm/devices/{id}', { fields: [field(req(rf.text('auth_token', { maxLength: 500, secret: true })), 'AUTH_TOKEN')] }),
        act('POST', 'VLM.ACTION_ROTATE_SECRET', '/wms/vlm/devices/{id}/rotate-secret', { confirm: true, showResult: true }),
        act('DELETE', 'RES.ACTION.DELETE', '/wms/vlm/devices/{id}', { confirm: true, danger: true }),
      ],
    },
  ],
};
