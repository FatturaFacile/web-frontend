import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryStorage } from '../../../testing/memory-storage';
import { DEFAULT_WEDGE_CONFIG } from './keyboard-wedge.parser';
import { KeyboardWedgeService, ScanInput, WEDGE_SETTINGS_KEY } from './keyboard-wedge.service';
import { WS_STORAGE } from './ws.storage';

function keyEvent(key: string, timeStamp: number, target: HTMLElement): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  Object.defineProperty(event, 'target', { value: target });
  return event;
}

describe('KeyboardWedgeService', () => {
  let service: KeyboardWedgeService;
  let storage: MemoryStorage;
  let scans: ScanInput[];

  beforeEach(() => {
    storage = new MemoryStorage();
    TestBed.configureTestingModule({ providers: [{ provide: WS_STORAGE, useValue: storage }] });
    service = TestBed.inject(KeyboardWedgeService);
    scans = [];
    service.scans$.subscribe((scan) => scans.push(scan));
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  /** Sends a scan as the keys of a scanner (5 ms apart) to a target, as the browser would deliver them. */
  function scanKeys(text: string, target: HTMLElement, follow?: (key: string) => void): void {
    let time = 100;
    for (const key of [...text, 'Enter']) {
      const event = keyEvent(key, time, target);
      service.handleKey(event);
      if (!event.defaultPrevented) {
        follow?.(key);
      }
      time += 5;
    }
  }

  it('emits the scan of a keyboard wedge scanner without any field in focus', () => {
    scanKeys('4006381333931', document.body);

    expect(scans.map((scan) => scan.value)).toEqual(['4006381333931']);
    expect(scans[0].source).toBe('wedge');
    expect(service.lastScan()?.value).toBe('4006381333931');
  });

  it('takes a scan out of a field it leaked into and restores what was typed before', () => {
    const field = document.createElement('input');
    field.value = 'abc';
    document.body.append(field);

    scanKeys('LOT-9981', field, (key) => {
      if (key.length === 1) {
        field.value += key;
      }
    });

    expect(scans.map((scan) => scan.value)).toEqual(['LOT-9981']);
    expect(field.value).toBe('abc');
  });

  it('leaves the entry bar alone: its text goes through submitManual', () => {
    const bar = document.createElement('form');
    bar.setAttribute('data-wedge-ignore', '');
    const field = document.createElement('input');
    bar.append(field);
    document.body.append(bar);

    scanKeys('4006381333931', field);

    expect(scans).toEqual([]);
  });

  it('does not take slow typing in a field for a scan', () => {
    const field = document.createElement('input');
    document.body.append(field);

    let time = 0;
    for (const key of ['n', 'o', 't', 'e', 's', 'Enter']) {
      service.handleKey(keyEvent(key, time, field));
      time += 300;
    }

    expect(scans).toEqual([]);
  });

  it('emits the text of the manual entry, trimmed, and refuses an empty one', () => {
    expect(service.submitManual('  SKU-77  ')).toBe(true);
    expect(service.submitManual('   ')).toBe(false);

    expect(scans.map((scan) => [scan.value, scan.source])).toEqual([['SKU-77', 'manual']]);
  });

  it('listens on the page once and stops when detached', () => {
    const detach = service.attach();
    service.attach();
    expect(service.listening()).toBe(true);

    for (const key of [...'12345678', 'Enter']) {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
    }
    expect(scans.map((scan) => scan.value)).toEqual(['12345678']);

    detach();
    expect(service.listening()).toBe(false);
    for (const key of [...'87654321', 'Enter']) {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
    }
    expect(scans).toHaveLength(1);
  });

  it('keeps the settings within their limits and remembers them', () => {
    service.updateConfig({ interCharMs: 9000, minLength: 0, suffix: 'Tab', prefix: '#' });

    expect(service.config()).toEqual({
      prefix: '#',
      suffix: 'Tab',
      interCharMs: 500,
      minLength: 1,
    });
    expect(JSON.parse(storage.getItem(WEDGE_SETTINGS_KEY) ?? '{}')).toMatchObject({
      suffix: 'Tab',
    });

    service.resetConfig();
    expect(service.config()).toEqual(DEFAULT_WEDGE_CONFIG);
  });

  it('starts from the settings kept in the storage', () => {
    storage.setItem(
      WEDGE_SETTINGS_KEY,
      JSON.stringify({ prefix: '', suffix: 'none', interCharMs: 60, minLength: 3 }),
    );
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: WS_STORAGE, useValue: storage }] });

    expect(TestBed.inject(KeyboardWedgeService).config().suffix).toBe('none');
  });
});
