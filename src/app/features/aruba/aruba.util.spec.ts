import { describe, expect, it } from 'vitest';
import type { ArubaTransmission } from '@core';
import {
  arubaCanSendEsito,
  arubaDownloadName,
  arubaErrorKey,
  arubaErrorOf,
  arubaGaugeColor,
  arubaIsPending,
  arubaKnownStatus,
  arubaNotificationKey,
  arubaPreflightKey,
  arubaQuotaPercent,
  arubaSortNotifications,
  arubaSpacePercent,
  arubaStatusColor,
} from './aruba.util';

const received = (patch: Partial<ArubaTransmission> = {}): ArubaTransmission =>
  ({
    direction: 'in',
    sdi_id: '123',
    invoice_type: 'FPA12',
    esiti: [],
    aruba_created_at: '2027-01-18T09:00:00Z',
    last_synced_at: null,
    ...patch,
  }) as unknown as ArubaTransmission;

describe('aruba util', () => {
  it('colours known states and falls back for unknown ones', () => {
    expect(arubaStatusColor('delivered')).not.toBe('default');
    expect(arubaStatusColor('nonsense')).toBe('default');
    expect(arubaKnownStatus('accepted')).toBe('accepted');
    expect(arubaKnownStatus('nonsense')).toBe('processing');
  });

  it('only sent invoices that are not final are pending', () => {
    expect(arubaIsPending({ direction: 'out', is_final: false })).toBe(true);
    expect(arubaIsPending({ direction: 'out', is_final: true })).toBe(false);
    expect(arubaIsPending({ direction: 'in', is_final: false })).toBe(false);
  });

  it('reads an error whatever the field names Aruba used', () => {
    expect(arubaErrorOf({ code: '00305', description: 'x' })).toEqual({
      code: '00305',
      description: 'x',
    });
    expect(arubaErrorOf({ errorCode: '0033', errorDescription: 'y' })).toEqual({
      code: '0033',
      description: 'y',
    });
    expect(arubaErrorOf({})).toEqual({ code: '', description: '' });
  });

  it('picks the error key by origin and shape of the code', () => {
    expect(arubaErrorKey('0033', 'sync')).toBe('ARUBA.ERR.SYNC');
    expect(arubaErrorKey('00305', 'async')).toBe('ARUBA.ERR.SDI');
    expect(arubaErrorKey('X1', 'async')).toBe('ARUBA.ERR.ASYNC');
  });

  it('sorts notifications by date then file name without touching the input', () => {
    const input = [
      { notified_at: '2027-01-20', filename: 'b' },
      { notified_at: null, filename: 'z' },
      { notified_at: '2027-01-20', filename: 'a' },
    ];
    expect(arubaSortNotifications(input).map((n) => n.filename)).toEqual(['z', 'a', 'b']);
    expect(input[0].filename).toBe('b');
  });

  it('labels the buyer outcome notification with its outcome', () => {
    expect(arubaNotificationKey('NE', 'EC01')).toBe('ARUBA.NOTIFY.NE_EC01');
    expect(arubaNotificationKey('NE', 'EC02')).toBe('ARUBA.NOTIFY.NE_EC02');
    expect(arubaNotificationKey('NE', null)).toBe('ARUBA.NOTIFY.NE');
    expect(arubaNotificationKey('RC', null)).toBe('ARUBA.NOTIFY.RC');
  });

  it('allows the buyer outcome only for a young, unanswered FatturaPA received invoice', () => {
    const now = new Date('2027-01-20T09:00:00Z');
    expect(arubaCanSendEsito(received(), now)).toBe(true);
    expect(arubaCanSendEsito(received({ direction: 'out' }), now)).toBe(false);
    expect(arubaCanSendEsito(received({ sdi_id: null }), now)).toBe(false);
    expect(arubaCanSendEsito(received({ invoice_type: 'FPR12' }), now)).toBe(false);
    expect(arubaCanSendEsito(received({ aruba_created_at: '2027-01-01T09:00:00Z' }), now)).toBe(
      false,
    );
    expect(
      arubaCanSendEsito(
        received({ esiti: [{ status: 'processing' }] as ArubaTransmission['esiti'] }),
        now,
      ),
    ).toBe(false);
  });

  it('names preflight keys and download files', () => {
    expect(arubaPreflightKey({ code: 'invalid_file_name', detail: null })).toBe(
      'ARUBA.PREFLIGHT.invalid_file_name',
    );
    expect(arubaDownloadName({ filename: 'IT 1.xml' }, 'xml')).toBe('IT_1.xml');
    expect(arubaDownloadName({ filename: 'IT1.xml' }, 'zip')).toBe('IT1.xml.zip');
    expect(arubaDownloadName({ filename: 'IT1.xml' }, 'pdd')).toBe('IT1.xml-pdd.zip');
  });

  it('computes the gauges', () => {
    expect(arubaSpacePercent(512, 1024)).toBe(50);
    expect(arubaSpacePercent(null, 1024)).toBe(0);
    expect(arubaSpacePercent(5000, 1024)).toBe(100);
    expect(arubaQuotaPercent(3, 0)).toBe(0);
    expect(arubaQuotaPercent(30, 60)).toBe(50);
    expect(arubaGaugeColor(10)).toBe('#52c41a');
    expect(arubaGaugeColor(75)).toBe('#faad14');
    expect(arubaGaugeColor(95)).toBe('#ff4d4f');
  });
});
