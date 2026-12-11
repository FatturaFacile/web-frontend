import { Service } from '@angular/core';

/** One keystroke as the detector sees it (decoupled from the DOM so it is easy to test). */
export interface ScannerKeyEvent {
  key: string;
  /** Time of the keystroke in milliseconds (`KeyboardEvent.timeStamp`). */
  timeStamp: number;
  /** The key was pressed in a real text field (input, textarea, select, contenteditable). */
  inTextField: boolean;
  /** Ctrl, Alt or Meta is held: a shortcut, never scanner input. */
  hasModifier?: boolean;
}

export interface BarcodeBurstOptions {
  /** Longest pause between two keystrokes of one scan; humans type slower than this. */
  maxGapMs: number;
  /** Shortest code that counts as a scan. */
  minLength: number;
}

export const DEFAULT_BURST_OPTIONS: BarcodeBurstOptions = { maxGapMs: 50, minLength: 4 };

/**
 * Tells a hardware barcode scanner from a person typing: a scanner "types" the whole code in a rapid burst (a few
 * milliseconds per character) and ends it with Enter. Keystrokes in a text field are ignored, so scanning never
 * interferes with a form (the dedicated barcode bar handles its own Enter).
 */
export class BarcodeBurstDetector {
  private buffer = '';
  private lastAt = 0;

  constructor(private readonly options: BarcodeBurstOptions = DEFAULT_BURST_OPTIONS) {}

  /** Feeds one keystroke; returns the scanned code when this keystroke is the Enter that ends a valid burst. */
  push(event: ScannerKeyEvent): string | null {
    if (event.inTextField || event.hasModifier) {
      this.reset();
      return null;
    }

    if (event.key === 'Enter') {
      const fast = event.timeStamp - this.lastAt <= this.options.maxGapMs;
      const code = this.buffer.length >= this.options.minLength && fast ? this.buffer : null;
      this.reset();
      return code;
    }

    if (event.key.length !== 1) {
      // Shift and friends are part of typing a capital letter; anything else (Tab, Escape, arrows) breaks the burst.
      if (!['Shift', 'CapsLock', 'AltGraph'].includes(event.key)) {
        this.reset();
      }
      return null;
    }

    if (this.buffer !== '' && event.timeStamp - this.lastAt > this.options.maxGapMs) {
      // A pause inside the burst: it was a person, start over with this character.
      this.buffer = '';
    }

    this.buffer += event.key;
    this.lastAt = event.timeStamp;
    return null;
  }

  reset(): void {
    this.buffer = '';
    this.lastAt = 0;
  }
}

/** True for the elements a person types text into. */
export function isTextField(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  return Boolean(
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable,
  );
}

/** Global listener that turns scanner bursts anywhere on the page into a callback with the scanned code. */
@Service()
export class PosBarcodeScannerService {
  /** Starts listening on the document; returns the function that stops it. */
  listen(
    onScan: (code: string) => void,
    options: BarcodeBurstOptions = DEFAULT_BURST_OPTIONS,
  ): () => void {
    const detector = new BarcodeBurstDetector(options);

    const handler = (event: KeyboardEvent): void => {
      const code = detector.push({
        key: event.key,
        timeStamp: event.timeStamp,
        inTextField: isTextField(event.target),
        hasModifier: event.ctrlKey || event.altKey || event.metaKey,
      });

      if (code !== null) {
        // The Enter of the scanner must not press the focused button.
        event.preventDefault();
        onScan(code);
      }
    };

    document.addEventListener('keydown', handler, true);
    return () => document.removeEventListener('keydown', handler, true);
  }
}
