import { describe, expect, it } from 'vitest';
import { WMS_ROUTES } from './wms.routes';
import { WMS_VLM_PAGE, WMS_VLM_REQUEST_STATUSES, WMS_VLM_VENDORS } from './wms-vlm.pages';

const requests = WMS_VLM_PAGE.tabs[0];
const devices = WMS_VLM_PAGE.tabs[1];

describe('WMS vertical lift modules page', () => {
  it('reads and writes inside the wms API under the wms module', () => {
    for (const tab of WMS_VLM_PAGE.tabs) {
      expect(tab.module).toBe('wms');
      expect(tab.list.path.startsWith('/wms/vlm/')).toBe(true);
      for (const action of [tab.create, ...(tab.rowActions ?? []), ...(tab.toolbar ?? [])]) {
        if (action) {
          expect(action.path.startsWith('/wms/vlm/')).toBe(true);
        }
      }
    }
  });

  it('is mounted as a lazy route of the WMS', () => {
    const route = WMS_ROUTES.find((candidate) => candidate.path === 'vlm');
    expect(route?.data?.['page']).toBe(WMS_VLM_PAGE);
    expect(route?.data?.['breadcrumb']).toBe('NAV.WMS_VLM');
  });

  it('sends the payload fields the API FormRequests validate', () => {
    expect(devices.create?.fields?.map((field) => field.key)).toEqual([
      'warehouse_id', 'warehouse_zone_id', 'code', 'name', 'vendor', 'endpoint_url', 'auth_token', 'is_active', 'notes',
    ]);
    const send = devices.rowActions?.find((action) => action.path.endsWith('/requests'));
    expect(send?.fields?.map((field) => field.key)).toEqual(['request_type', 'tray_code', 'bay', 'position_code', 'stock_item_id', 'quantity']);
    const edit = devices.rowActions?.find((action) => action.method === 'PUT' && action.prefill);
    expect(edit?.fields?.map((field) => field.key)).not.toContain('auth_token');
  });

  it('offers the vendors and the request statuses of the API', () => {
    expect([...WMS_VLM_VENDORS]).toEqual(['modula', 'kardex', 'haenel']);
    expect([...WMS_VLM_REQUEST_STATUSES]).toEqual(['queued', 'dispatched', 'in_progress', 'completed', 'failed', 'cancelled']);
  });

  it('hides the secret and the token inputs', () => {
    const token = devices.create?.fields?.find((field) => field.key === 'auth_token');
    expect(token?.secret).toBe(true);
  });

  it('offers request actions only in the states the lift flow allows', () => {
    const actions = requests.rowActions ?? [];
    const visibleFor = (status: string) =>
      actions.filter((action) => action.visible?.({ status }) ?? true).map((action) => action.path.split('/').pop());

    expect(visibleFor('queued')).toEqual(['cancel']);
    expect(visibleFor('dispatched')).toEqual(['poll', 'cancel']);
    expect(visibleFor('in_progress')).toEqual(['poll', 'cancel']);
    expect(visibleFor('failed')).toEqual(['retry']);
    expect(visibleFor('completed')).toEqual([]);
    expect(visibleFor('cancelled')).toEqual([]);
  });

  it('sends requests only to active lifts', () => {
    const send = devices.rowActions?.find((action) => action.path.endsWith('/requests'));
    expect(send?.visible?.({ is_active: true })).toBe(true);
    expect(send?.visible?.({ is_active: false })).toBe(false);
  });

  it('labels every column and field from the VLM dictionary', () => {
    for (const tab of WMS_VLM_PAGE.tabs) {
      for (const column of tab.list.columns) {
        expect(column.labelKey?.startsWith('VLM.F.')).toBe(true);
      }
      for (const field of [...(tab.list.filters ?? []), ...(tab.create?.fields ?? [])]) {
        expect(field.labelKey?.startsWith('VLM.F.')).toBe(true);
      }
    }
  });
});
