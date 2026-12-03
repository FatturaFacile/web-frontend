import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_WEDGE_CONFIG,
  WedgeConfig,
  WedgeKey,
  WedgeOutcome,
  WedgeParser,
} from './keyboard-wedge.parser';

/** Types a text at a fixed rhythm from `start` (milliseconds) and returns the outcomes and the time of the last key. */
function type(
  parser: WedgeParser,
  text: string,
  start: number,
  gap: number,
  editable = false,
): { outcomes: WedgeOutcome[]; end: number } {
  const outcomes: WedgeOutcome[] = [];
  let time = start;
  for (const key of text) {
    outcomes.push(parser.handle({ key, timeStamp: time, editable }));
    time += gap;
  }
  return { outcomes, end: time - gap };
}

const press = (key: string, timeStamp: number, editable = false): WedgeKey => ({
  key,
  timeStamp,
  editable,
});

describe('WedgeParser', () => {
  let parser: WedgeParser;

  beforeEach(() => {
    parser = new WedgeParser(DEFAULT_WEDGE_CONFIG);
  });

  it('emits the code of a fast burst closed by Enter', () => {
    const { end } = type(parser, '8001234567890', 1000, 5);
    const closing = parser.handle(press('Enter', end + 5));

    expect(closing.scan).toBe('8001234567890');
    expect(closing.preventDefault).toBe(true);
    expect(parser.pending).toBe('');
  });

  it('ignores a person typing slowly in a field and lets the keys through', () => {
    const { outcomes, end } = type(parser, 'hello', 1000, 220, true);
    const closing = parser.handle(press('Enter', end + 300, true));

    expect(outcomes.every((outcome) => !outcome.preventDefault && outcome.scan === null)).toBe(
      true,
    );
    expect(closing.scan).toBeNull();
    expect(closing.preventDefault).toBe(false);
  });

  it('holds back the keys of a burst after the first one so the page does not type them', () => {
    const { outcomes } = type(parser, 'ABC123', 0, 8);

    expect(outcomes[0].preventDefault).toBe(false);
    expect(outcomes.slice(1).every((outcome) => outcome.preventDefault)).toBe(true);
  });

  it('asks to restore a field the scan leaked into', () => {
    const { end } = type(parser, 'LOT-42-A', 0, 6, true);
    const closing = parser.handle(press('Enter', end + 6, true));

    expect(closing.scan).toBe('LOT-42-A');
    expect(closing.restoreInput).toBe(true);
  });

  it('drops what was typed before a pause and keeps only the burst that follows', () => {
    parser.handle(press('x', 0));
    parser.handle(press('y', 400));
    const { end } = type(parser, '12345678', 900, 4);
    const closing = parser.handle(press('Enter', end + 4));

    expect(closing.scan).toBe('12345678');
  });

  it('refuses a burst shorter than the minimum length', () => {
    const { end } = type(parser, 'ab', 0, 5);

    expect(parser.handle(press('Enter', end + 5)).scan).toBeNull();
  });

  it('does not take a burst whose closing key comes after a pause', () => {
    const { end } = type(parser, '12345678', 0, 5);

    expect(parser.handle(press('Enter', end + 200)).scan).toBeNull();
  });

  it('strips the configured prefix and trusts a prefixed scan whose closing key comes late', () => {
    const config: WedgeConfig = { ...DEFAULT_WEDGE_CONFIG, prefix: '~', interCharMs: 40 };
    parser.configure(config);
    const { end } = type(parser, '~ITEM-9', 0, 30);

    expect(parser.handle(press('Enter', end + 30)).scan).toBe('ITEM-9');

    parser.reset();
    const slow = type(parser, '~ITEM-9', 10_000, 30);
    expect(parser.handle(press('Enter', slow.end + 500)).scan).toBe('ITEM-9');
  });

  it('rejects a burst without the prefix', () => {
    parser.configure({ ...DEFAULT_WEDGE_CONFIG, prefix: '~' });
    const { end } = type(parser, 'ITEM-9', 0, 5);

    expect(parser.handle(press('Enter', end + 5)).scan).toBeNull();
  });

  it('closes a scan with Tab when the scanner sends Tab', () => {
    parser.configure({ ...DEFAULT_WEDGE_CONFIG, suffix: 'Tab' });
    const { end } = type(parser, 'BIN-A-01', 0, 5);

    expect(parser.handle(press('Enter', end + 5)).scan).toBeNull();
    parser.reset();
    const again = type(parser, 'BIN-A-01', 0, 5);
    const closing = parser.handle(press('Tab', again.end + 5));
    expect(closing.scan).toBe('BIN-A-01');
    expect(closing.preventDefault).toBe(true);
  });

  it('closes a scan without a suffix when the keys stop', () => {
    parser.configure({ ...DEFAULT_WEDGE_CONFIG, suffix: 'none' });
    const { end } = type(parser, '4006381333931', 0, 5);

    expect(parser.flushIdle(end + 1)).toMatchObject({ scan: null });
    expect(parser.flushIdle(end + 100).scan).toBe('4006381333931');
    expect(parser.pending).toBe('');
  });

  it('ignores the modifier keys and resets on shortcuts and navigation keys', () => {
    parser.handle(press('A', 0));
    expect(parser.handle(press('Shift', 3)).scan).toBeNull();
    expect(parser.pending).toBe('A');

    parser.handle({ key: 'c', timeStamp: 6, editable: false, ctrlKey: true });
    expect(parser.pending).toBe('');

    parser.handle(press('B', 10));
    parser.handle(press('ArrowLeft', 12));
    expect(parser.pending).toBe('');
  });
});
