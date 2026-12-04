import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { WsFeedback, WsSnapshotPickLine } from '@core';
import { MemoryStorage } from '../../../testing/memory-storage';
import {
  apiMessage,
  bannerFromFeedback,
  bannerFromKey,
  chunk,
  cleanProfileConfig,
  describeAge,
  formatQuantity,
  formatVibration,
  generateDeviceUid,
  heartbeatAgeSeconds,
  isNetworkFailure,
  keypadPress,
  loadTerminalSettings,
  parseEpcList,
  parseVibration,
  saveTerminalSettings,
  signalColor,
  sortPickLines,
  stubPickLine,
  submitFromError,
  TERMINAL_SETTINGS_KEY,
  toNumber,
} from './ws.util';

const feedback = (overrides: Partial<WsFeedback> = {}): WsFeedback => ({
  feedback_signal: 'success',
  haptic_pattern: [80],
  audio_cue: 'chime_high',
  error_code: null,
  code: 'item_ok',
  message: 'Item accepted',
  next_expected_scan: 'location',
  details: {},
  ...overrides,
});

const line = (overrides: Partial<WsSnapshotPickLine>): WsSnapshotPickLine => ({
  ...stubPickLine('x'),
  ...overrides,
});

describe('quantities and the keypad', () => {
  it('reads the quantities of the API and prints them without trailing zeros', () => {
    expect(toNumber('12.5000')).toBe(12.5);
    expect(toNumber(null)).toBe(0);
    expect(toNumber('abc')).toBe(0);
    expect(formatQuantity('3.0000')).toBe('3');
    expect(formatQuantity('2.5000')).toBe('2.5');
    expect(formatQuantity(undefined)).toBe('0');
  });

  it('builds a number from the keys of the keypad', () => {
    let text = '';
    for (const key of ['1', '2', '.', '5', '.', '0']) {
      text = keypadPress(text, key);
    }

    expect(text).toBe('12.50');
    expect(keypadPress(text, 'back')).toBe('12.5');
    expect(keypadPress('5', 'back')).toBe('');
    expect(keypadPress(text, 'clear')).toBe('');
  });

  it('starts a decimal with a zero, drops a leading zero and caps the length', () => {
    expect(keypadPress('', '.')).toBe('0.');
    expect(keypadPress('0', '7')).toBe('7');
    expect(keypadPress('123456789', '1')).toBe('123456789');
    expect(keypadPress('4', 'x')).toBe('4');
  });
});

describe('pick lines', () => {
  it('lists the lines in route order: list, stop sequence, bin', () => {
    const sorted = sortPickLines([
      line({ pick_line_id: 'c', pick_list_number: 'PL-2', sequence: 1, bin_code: 'A-01' }),
      line({ pick_line_id: 'b', pick_list_number: 'PL-1', sequence: 2, bin_code: 'A-02' }),
      line({ pick_line_id: 'a', pick_list_number: 'PL-1', sequence: 1, bin_code: 'A-09' }),
      line({ pick_line_id: 'd', pick_list_number: 'PL-1', sequence: null, bin_code: 'A-00' }),
    ]);

    expect(sorted.map((entry) => entry.pick_line_id)).toEqual(['a', 'b', 'd', 'c']);
  });

  it('makes a line out of an id the operator typed', () => {
    expect(stubPickLine('  7f3c  ').pick_line_id).toBe('7f3c');
  });
});

describe('RFID tag lists', () => {
  it('accepts hexadecimal tags and EPC URIs, drops the repeats and reports what is not a tag', () => {
    const parsed = parseEpcList(
      '3034257BF7194E4000000001\n3034257bf7194e4000000001, urn:epc:id:sgtin:0614141.812345.6789;zzz 3034257BF7194E4000000002',
    );

    expect(parsed.tags).toEqual([
      '3034257BF7194E4000000001',
      'urn:epc:id:sgtin:0614141.812345.6789',
      '3034257BF7194E4000000002',
    ]);
    expect(parsed.duplicates).toBe(1);
    expect(parsed.invalid).toEqual(['zzz']);
  });

  it('returns nothing for an empty text', () => {
    expect(parseEpcList('  \n ')).toEqual({ tags: [], duplicates: 0, invalid: [] });
  });

  it('cuts a list into batches', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
  });
});

describe('terminal settings', () => {
  it('makes a device id the API accepts', () => {
    expect(generateDeviceUid(() => '1234abcd-5678-90ef-aaaa-bbbbccccdddd')).toBe(
      'web-1234abcd5678',
    );
  });

  it('generates and keeps the settings of the terminal', () => {
    const storage = new MemoryStorage();
    const first = loadTerminalSettings(storage, () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    expect(first.deviceUid).toBe('web-aaaaaaaabbbb');
    expect(first.workflow).toBe('lookup');

    saveTerminalSettings(storage, { ...first, warehouseId: 'w-1', workflow: 'picking' });
    const again = loadTerminalSettings(storage, () => 'zzzzzzzz-zzzz-zzzz-zzzz-zzzzzzzzzzzz');

    expect(again).toMatchObject({
      deviceUid: first.deviceUid,
      warehouseId: 'w-1',
      workflow: 'picking',
    });
  });

  it('starts again from a damaged or foreign setting', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      TERMINAL_SETTINGS_KEY,
      JSON.stringify({ deviceUid: 'has spaces!', warehouseId: 5 }),
    );

    const settings = loadTerminalSettings(storage, () => 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee');
    expect(settings.deviceUid).toBe('web-aaaaaaaabbbb');
    expect(settings.warehouseId).toBeNull();

    storage.setItem(TERMINAL_SETTINGS_KEY, '{broken');
    expect(
      loadTerminalSettings(storage, () => 'bbbbbbbb-cccc-dddd-eeee-ffffffffffff').deviceUid,
    ).toBe('web-bbbbbbbbcccc');
    expect(() => saveTerminalSettings(null, settings)).not.toThrow();
  });
});

describe('feedback and errors', () => {
  it('shows the message of the API on the banner and names the next scan', () => {
    const banner = bannerFromFeedback(feedback(), 1000);

    expect(banner).toMatchObject({
      signal: 'success',
      text: 'Item accepted',
      next: 'location',
      code: 'item_ok',
      at: 1000,
    });
  });

  it('falls back to the code when the API sent no message', () => {
    expect(bannerFromFeedback(feedback({ message: '' })).text).toBe('item_ok');
  });

  it('builds a banner out of a dictionary key', () => {
    const banner = bannerFromKey('warning', 'WMSSCAN.UI.term.queued', { count: 3 });

    expect(banner).toMatchObject({
      signal: 'warning',
      key: 'WMSSCAN.UI.term.queued',
      text: null,
      params: { count: 3 },
    });
  });

  it('colours the signals', () => {
    expect([signalColor('success'), signalColor('warning'), signalColor('error')]).toEqual([
      'green',
      'orange',
      'red',
    ]);
  });

  it('tells a lost connection from a refusal of the API', () => {
    expect(isNetworkFailure(new HttpErrorResponse({ status: 0 }))).toBe(true);
    expect(isNetworkFailure(new HttpErrorResponse({ status: 503 }))).toBe(true);
    expect(isNetworkFailure(new HttpErrorResponse({ status: 422 }))).toBe(false);
    expect(isNetworkFailure(new Error('x'))).toBe(false);
  });

  it('reads the ledger entry a refused post carries in its 422 body', () => {
    const data = {
      client_event_uuid: 'u-1',
      status: 'conflict',
      result: null,
      conflict: { code: 'wrong_bin', message: 'x' },
    };

    expect(
      submitFromError(new HttpErrorResponse({ status: 422, error: { success: false, data } }))
        ?.client_event_uuid,
    ).toBe('u-1');
    expect(
      submitFromError(new HttpErrorResponse({ status: 422, error: { errors: { scan: ['x'] } } })),
    ).toBeNull();
    expect(submitFromError(new HttpErrorResponse({ status: 500, error: { data } }))).toBeNull();
  });

  it('reads the message of a refusal, preferring the detail of a problem document', () => {
    expect(
      apiMessage(
        new HttpErrorResponse({ status: 422, error: { message: 'Bad', detail: 'Worse' } }),
      ),
    ).toBe('Worse');
    expect(apiMessage(new HttpErrorResponse({ status: 422, error: { message: 'Bad' } }))).toBe(
      'Bad',
    );
    expect(apiMessage(new HttpErrorResponse({ status: 500, error: null }))).toBeNull();
    expect(apiMessage('nope')).toBeNull();
  });
});

describe('devices and profiles', () => {
  it('measures the age of a heartbeat in the largest whole unit', () => {
    const now = Date.parse('2026-01-01T12:00:00Z');

    expect(heartbeatAgeSeconds('2026-01-01T11:59:30Z', now)).toBe(30);
    expect(heartbeatAgeSeconds(null, now)).toBeNull();
    expect(heartbeatAgeSeconds('not a date', now)).toBeNull();
    expect(describeAge(45)).toEqual({ unit: 'seconds', value: 45 });
    expect(describeAge(125)).toEqual({ unit: 'minutes', value: 2 });
    expect(describeAge(7300)).toEqual({ unit: 'hours', value: 2 });
    expect(describeAge(200_000)).toEqual({ unit: 'days', value: 2 });
  });

  it('keeps only the settings the driver knows and writes the numbers as numbers', () => {
    expect(
      cleanProfileConfig('uhf_rfid_reader', {
        antenna_power_dbm: '27',
        session: 'S1',
        action: 'ignored',
        dedup_window_ms: '',
        rssi_threshold_dbm: null,
      }),
    ).toEqual({ antenna_power_dbm: 27, session: 'S1' });

    expect(
      cleanProfileConfig('zebra_datawedge', { intent_delivery: '2', action: 'a.b.SCAN' }),
    ).toEqual({
      intent_delivery: 2,
      action: 'a.b.SCAN',
    });
    expect(cleanProfileConfig('keyboard_wedge', { action: 'x' })).toEqual({});
  });

  it('reads and writes a vibration pattern', () => {
    expect(parseVibration('400, 120;400 5 99999 abc')).toEqual([400, 120, 400]);
    expect(formatVibration([150, 80, 150])).toBe('150, 80, 150');
    expect(formatVibration(null)).toBe('');
  });
});
