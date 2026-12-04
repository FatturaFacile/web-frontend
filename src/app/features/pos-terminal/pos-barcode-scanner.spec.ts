import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BarcodeBurstDetector,
  isTextField,
  PosBarcodeScannerService,
  ScannerKeyEvent,
} from './pos-barcode-scanner';

/** Types `text` then Enter with `gapMs` between the keystrokes; returns what the detector reports at the Enter. */
function type(
  detector: BarcodeBurstDetector,
  text: string,
  gapMs: number,
  start = 1000,
  extra: Partial<ScannerKeyEvent> = {},
): string | null {
  let now = start;
  for (const key of text) {
    detector.push({ key, timeStamp: now, inTextField: false, ...extra });
    now += gapMs;
  }
  return detector.push({ key: 'Enter', timeStamp: now, inTextField: false, ...extra });
}

describe('BarcodeBurstDetector', () => {
  it('reports a rapid burst ended by Enter as a scan', () => {
    expect(type(new BarcodeBurstDetector(), '8000000000011', 8)).toBe('8000000000011');
  });

  it('ignores human typing, whose keystrokes are slower than the burst gap', () => {
    expect(type(new BarcodeBurstDetector(), '8000000000011', 140)).toBeNull();
  });

  it('ignores a code that is too short', () => {
    expect(type(new BarcodeBurstDetector(), '123', 5)).toBeNull();
  });

  it('ignores an Enter that comes long after the last character', () => {
    const detector = new BarcodeBurstDetector();
    for (const [index, key] of [...'12345678'].entries()) {
      detector.push({ key, timeStamp: 100 + index * 5, inTextField: false });
    }
    expect(detector.push({ key: 'Enter', timeStamp: 2000, inTextField: false })).toBeNull();
  });

  it('keeps only the fast tail when a person pauses and then a scan follows', () => {
    const detector = new BarcodeBurstDetector();
    detector.push({ key: 'x', timeStamp: 100, inTextField: false });
    expect(type(detector, '9780201379624', 6, 1000)).toBe('9780201379624');
  });

  it('never reports keystrokes made in a text field', () => {
    expect(
      type(new BarcodeBurstDetector(), '8000000000011', 5, 1000, { inTextField: true }),
    ).toBeNull();
  });

  it('ignores shortcuts with a modifier key', () => {
    expect(
      type(new BarcodeBurstDetector(), '8000000000011', 5, 1000, { hasModifier: true }),
    ).toBeNull();
  });

  it('keeps a burst alive across Shift (capital letters) but breaks it on other control keys', () => {
    const detector = new BarcodeBurstDetector();
    detector.push({ key: 'A', timeStamp: 100, inTextField: false });
    detector.push({ key: 'Shift', timeStamp: 104, inTextField: false });
    for (const [index, key] of [...'BCD1'].entries()) {
      detector.push({ key, timeStamp: 108 + index * 4, inTextField: false });
    }
    expect(detector.push({ key: 'Enter', timeStamp: 128, inTextField: false })).toBe('ABCD1');

    detector.push({ key: 'A', timeStamp: 200, inTextField: false });
    detector.push({ key: 'Tab', timeStamp: 204, inTextField: false });
    expect(detector.push({ key: 'Enter', timeStamp: 208, inTextField: false })).toBeNull();
  });

  it('can scan twice in a row', () => {
    const detector = new BarcodeBurstDetector();
    expect(type(detector, '11112222', 5, 100)).toBe('11112222');
    expect(type(detector, '33334444', 5, 300)).toBe('33334444');
  });
});

describe('PosBarcodeScannerService', () => {
  let stop: (() => void) | null = null;

  afterEach(() => {
    stop?.();
    stop = null;
    document.body.innerHTML = '';
  });

  function press(target: EventTarget, key: string, timeStamp: number): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    target.dispatchEvent(event);
    return event;
  }

  it('emits the scanned code from anywhere on the page and swallows the Enter', () => {
    const onScan = vi.fn();
    stop = new PosBarcodeScannerService().listen(onScan);

    let now = 500;
    for (const key of '4006381333931') {
      press(document.body, key, (now += 6));
    }
    const enter = press(document.body, 'Enter', (now += 6));

    expect(onScan).toHaveBeenCalledWith('4006381333931');
    expect(enter.defaultPrevented).toBe(true);
  });

  it('ignores a burst typed into a real text field', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    expect(isTextField(input)).toBe(true);
    expect(isTextField(document.body)).toBe(false);
    expect(isTextField(null)).toBe(false);

    const onScan = vi.fn();
    stop = new PosBarcodeScannerService().listen(onScan);

    let now = 500;
    for (const key of '4006381333931') {
      press(input, key, (now += 6));
    }
    press(input, 'Enter', (now += 6));

    expect(onScan).not.toHaveBeenCalled();
  });

  it('stops listening after the returned function is called', () => {
    const onScan = vi.fn();
    const detach = new PosBarcodeScannerService().listen(onScan);
    detach();

    let now = 500;
    for (const key of '4006381333931') {
      press(document.body, key, (now += 6));
    }
    press(document.body, 'Enter', (now += 6));

    expect(onScan).not.toHaveBeenCalled();
  });
});
