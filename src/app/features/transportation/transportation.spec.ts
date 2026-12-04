import { describe, expect, it } from 'vitest';
import { TMS_AUDIT_PAGE, TMS_CARRIERS_PAGE, TMS_ORDERS_PAGE, TMS_QUOTES_PAGE, TMS_TRIPS_PAGE } from './transportation.pages';
import { TRANSPORTATION_ROUTES } from './transportation.routes';

const PAGES = [TMS_CARRIERS_PAGE, TMS_ORDERS_PAGE, TMS_TRIPS_PAGE, TMS_QUOTES_PAGE, TMS_AUDIT_PAGE];

describe('Transportation screens', () => {
  it('every panel works inside the transportation API under the transportation module', () => {
    for (const page of PAGES) {
      for (const tab of page.tabs) {
        expect(tab.module).toBe('transportation');
        expect(tab.list.path === '' || tab.list.path.startsWith('/transportation/')).toBe(true);
        for (const action of [tab.create, ...(tab.rowActions ?? []), ...(tab.toolbar ?? [])]) {
          if (action) {
            expect(action.path.startsWith('/transportation/')).toBe(true);
          }
        }
      }
    }
  });

  it('sends the payload fields the API FormRequests validate', () => {
    const keys = (fields?: readonly { key: string }[]) => fields?.map((field) => field.key);
    expect(keys(TMS_CARRIERS_PAGE.tabs[0].create?.fields)).toEqual(['code', 'name', 'mode', 'service_level', 'currency', 'is_active', 'volumetric_kg_per_cbm', 'ldm_weight_kg', 'weight_tolerance_percent', 'notes']);
    expect(keys(TMS_AUDIT_PAGE.tabs[0].create?.fields)).toEqual(['carrier_id', 'invoice_number', 'invoice_date', 'currency', 'notes', 'lines']);
    const lines = TMS_AUDIT_PAGE.tabs[0].create?.fields?.find((field) => field.key === 'lines');
    expect(keys(lines?.fields)).toEqual(['transport_order_id', 'description', 'billed_amount', 'billed_weight_kg', 'purchase_order_id', 'delivery_note_reference']);
  });

  it('offers the dispute only for an audited invoice that is contested, and the resolution only while it is open', () => {
    const actions = TMS_AUDIT_PAGE.tabs[0].rowActions ?? [];
    const dispute = actions.find((action) => action.path.endsWith('/dispute'));
    const resolve = actions.find((action) => action.path.endsWith('/resolve-dispute'));
    expect(dispute?.visible?.({ dispute_status: 'none', audit_status: 'over_billed' })).toBe(true);
    expect(dispute?.visible?.({ dispute_status: 'none', audit_status: 'matched' })).toBe(false);
    expect(dispute?.visible?.({ dispute_status: 'open', audit_status: 'over_billed' })).toBe(false);
    expect(resolve?.visible?.({ dispute_status: 'open' })).toBe(true);
    expect(resolve?.visible?.({ dispute_status: 'none' })).toBe(false);
  });

  it('offers typed surcharges and zones with their postcode prefixes on the carriers page, global zones read only', () => {
    const tabs = TMS_CARRIERS_PAGE.tabs;
    const keys = (fields?: readonly { key: string }[]) => fields?.map((field) => field.key);
    const surcharges = tabs.find((tab) => tab.id === 'surcharges');
    const zones = tabs.find((tab) => tab.id === 'zones');
    const prefixes = tabs.find((tab) => tab.id === 'zone-prefixes');
    expect(keys(surcharges?.create?.fields)).toEqual(['carrier_id', 'surcharge_type', 'calc_mode', 'value', 'label', 'tariff_table_id', 'is_active']);
    expect(keys(zones?.create?.fields)).toEqual(['country', 'code', 'name', 'is_active']);
    expect(keys(prefixes?.create?.fields)).toEqual(['zone_id', 'postcode_prefix']);
    const editZone = zones?.rowActions?.find((action) => action.method === 'PUT');
    expect(editZone?.visible?.({ is_global: true })).toBe(false);
    expect(editZone?.visible?.({ is_global: false })).toBe(true);
    expect(prefixes?.rowActions?.every((action) => action.visible?.({ is_global: true }) === false)).toBe(true);
  });

  it('lets the rate calculator and the orders ask for zones by postcode and for surcharges', () => {
    const keys = (fields?: readonly { key: string }[]) => fields?.map((field) => field.key);
    const rate = TMS_CARRIERS_PAGE.tabs.find((tab) => tab.id === 'rate')?.toolbar?.[0];
    expect(keys(rate?.fields)).toEqual(expect.arrayContaining(['volume_cbm', 'loading_meters', 'origin_postcode', 'destination_postcode', 'surcharges']));
    expect(keys(TMS_ORDERS_PAGE.tabs[0].create?.fields)).toEqual(expect.arrayContaining(['origin_postcode', 'destination_postcode', 'loading_meters', 'surcharge_types']));
  });

  it('opens the audit lines of an invoice and lets a weight discrepancy be disputed', () => {
    const tab = TMS_AUDIT_PAGE.tabs[0];
    expect(tab.rowLink?.route).toBe('/transportation/audit/{id}');
    const dispute = (tab.rowActions ?? []).find((action) => action.path.endsWith('/dispute'));
    expect(dispute?.visible?.({ dispute_status: 'none', audit_status: 'weight_discrepancy' })).toBe(true);
  });

  it('lazy routes cover the dashboard and the five pages', () => {
    expect(TRANSPORTATION_ROUTES.filter((route) => !route.path?.includes(':')).map((route) => route.path)).toEqual(['', 'carriers', 'orders', 'trips', 'quotes', 'audit']);
  });
});
