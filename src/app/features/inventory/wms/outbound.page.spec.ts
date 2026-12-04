import { describe, expect, it } from 'vitest';
import { OUTBOUND_PAGE } from './outbound.page';

const carriers = OUTBOUND_PAGE.tabs.find((tab) => tab.id === 'carriers');

describe('OUTBOUND_PAGE carriers tab', () => {
  it('offers the creation of a carrier for every driver of the API', () => {
    const driver = carriers?.create?.fields?.find((field) => field.key === 'driver');

    expect(driver?.options).toEqual([
      'local',
      'dpd_ch',
      'swiss_post',
      'dhl',
      'ups',
      'fedex',
      'brt',
      'gls',
      'sda',
    ]);
  });

  it('tests the connection and quotes the rates of a carrier from its row', () => {
    const paths = carriers?.rowActions?.map((action) => `${action.method} ${action.path}`);

    expect(paths).toEqual([
      'POST /inventory/carriers/{id}/test-connection',
      'POST /inventory/carriers/{id}/rates',
    ]);
    expect(carriers?.rowActions?.[1].fields?.map((field) => field.key)).not.toContain('id');
  });

  it('books a shipment with a label format and a service, then cancels it with confirmation', () => {
    const book = carriers?.toolbar?.find((action) => action.path === '/inventory/shipments');
    const cancel = carriers?.toolbar?.find((action) => action.path.endsWith('/cancel'));

    expect(book?.fields?.find((field) => field.key === 'label_format')?.options).toEqual([
      'pdf',
      'zpl',
      'png',
    ]);
    expect(book?.fields?.map((field) => field.key)).toContain('service_code');
    expect(cancel).toMatchObject({
      method: 'POST',
      path: '/inventory/shipments/{id}/cancel',
      danger: true,
      confirmKey: 'RES.CONFIRM.GENERIC',
    });
  });

  it('can record a cancelled status by hand like the others', () => {
    const tracking = carriers?.toolbar?.find((action) => action.path.endsWith('/tracking'));

    expect(tracking?.fields?.find((field) => field.key === 'status')?.options).toContain('cancelled');
  });
});
