/** The key that ends a scan: the suffix the scanner sends, or none (the scan ends when the keys stop). */
export type WedgeSuffix = 'Enter' | 'Tab' | 'none';

export interface WedgeConfig {
  /** Characters the scanner sends before the code (empty when it sends none). */
  prefix: string;
  suffix: WedgeSuffix;
  /** Longest gap between two keys of one scan: a scanner types a character every few milliseconds, a person does not. */
  interCharMs: number;
  /** Shortest code that counts as a scan. */
  minLength: number;
}

export const DEFAULT_WEDGE_CONFIG: WedgeConfig = {
  prefix: '',
  suffix: 'Enter',
  interCharMs: 35,
  minLength: 4,
};

/** One key press as the parser needs it (the service reads it from the DOM event). */
export interface WedgeKey {
  key: string;
  /** `KeyboardEvent.timeStamp` in milliseconds. */
  timeStamp: number;
  /** The key went to a text field, where a person may be typing. */
  editable: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

export interface WedgeOutcome {
  /** The complete scan, once the suffix (or the idle timeout) closed it. */
  scan: string | null;
  /** The key belongs to a scan: the page must not act on it (no typing, no focus change). */
  preventDefault: boolean;
  /** The characters of the scan leaked into a text field: put its value back to what it was before the scan. */
  restoreInput: boolean;
}

const NOTHING: WedgeOutcome = { scan: null, preventDefault: false, restoreInput: false };

/** Keys that change how a character is typed and say nothing about the rhythm of the typing. */
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock']);

/**
 * Tells the keys of a barcode scanner that works as a keyboard from the typing of a person: a scanner sends the characters of a
 * code a few milliseconds apart and ends them with a suffix key. The parser is pure (it gets the time with every key), so it
 * runs the same with fake timestamps in a test and with the events of a browser.
 */
export class WedgeParser {
  private buffer = '';
  private lastTime: number | null = null;

  constructor(private config: WedgeConfig = DEFAULT_WEDGE_CONFIG) {}

  configure(config: WedgeConfig): void {
    this.config = config;
    this.reset();
  }

  /** What has been typed since the last scan or pause (for tests and for the idle timer). */
  get pending(): string {
    return this.buffer;
  }

  reset(): void {
    this.buffer = '';
    this.lastTime = null;
  }

  handle(input: WedgeKey): WedgeOutcome {
    if (input.ctrlKey === true || input.metaKey === true || input.altKey === true) {
      this.reset();
      return NOTHING;
    }
    if (MODIFIER_KEYS.has(input.key)) {
      return NOTHING;
    }
    if (this.config.suffix !== 'none' && input.key === this.config.suffix) {
      return this.close(input);
    }
    if (input.key.length !== 1) {
      this.reset();
      return NOTHING;
    }

    const gap = this.lastTime === null ? Number.POSITIVE_INFINITY : input.timeStamp - this.lastTime;
    if (this.buffer !== '' && gap > this.config.interCharMs) {
      // A pause: what came before was somebody typing, not a scan.
      this.buffer = '';
    }
    this.buffer += input.key;
    this.lastTime = input.timeStamp;

    // From the second character at the scanner rhythm the keys are a scan: the page must not type them. The first one was already
    // delivered to the field, which is why the service restores the value at the end.
    return { scan: null, preventDefault: this.buffer.length >= 2, restoreInput: false };
  }

  /**
   * Closes a scan that has no suffix once the keys stopped for twice the threshold. The service calls it from its idle timer.
   */
  flushIdle(now: number): WedgeOutcome {
    if (this.config.suffix !== 'none' || this.buffer === '' || this.lastTime === null) {
      return NOTHING;
    }
    if (now - this.lastTime < this.config.interCharMs) {
      return NOTHING;
    }
    const scan = this.extract(this.buffer);
    const leaked = this.buffer.length >= 2;
    this.reset();
    return scan === null ? NOTHING : { scan, preventDefault: false, restoreInput: leaked };
  }

  private close(input: WedgeKey): WedgeOutcome {
    const gap = this.lastTime === null ? Number.POSITIVE_INFINITY : input.timeStamp - this.lastTime;
    const typed = this.buffer;
    const hasPrefix = this.config.prefix !== '' && typed.startsWith(this.config.prefix);
    // A scan arrives as a fast burst; a prefix is a deliberate marker, so it is trusted even at a slower rhythm.
    const burst = typed.length >= 2 && gap <= this.config.interCharMs;
    this.reset();

    if (!burst && !hasPrefix) {
      return NOTHING;
    }
    const scan = this.extract(typed);
    if (scan === null) {
      return NOTHING;
    }
    return { scan, preventDefault: true, restoreInput: input.editable };
  }

  /** The code of a typed burst: without the prefix, and at least as long as the minimum. */
  private extract(typed: string): string | null {
    let code = typed;
    if (this.config.prefix !== '') {
      if (!typed.startsWith(this.config.prefix)) {
        return null;
      }
      code = typed.slice(this.config.prefix.length);
    }
    return code.length >= this.config.minLength ? code : null;
  }
}
