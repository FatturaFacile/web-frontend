import { DOCUMENT } from '@angular/common';
import { inject, Service, signal } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import {
  DEFAULT_WEDGE_CONFIG,
  WedgeConfig,
  WedgeOutcome,
  WedgeParser,
  WedgeSuffix,
} from './keyboard-wedge.parser';
import { readJson, WS_STORAGE, writeJson } from './ws.storage';

export const WEDGE_SETTINGS_KEY = 'ff.wms.scan.wedge';

/** Where a scan came from: the scanner typing as a keyboard, the manual entry bar, or a tag list pasted by the operator. */
export type ScanSource = 'wedge' | 'manual' | 'paste';

export interface ScanInput {
  value: string;
  source: ScanSource;
  at: number;
}

function isWedgeConfig(value: unknown): value is WedgeConfig {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const config = value as Partial<WedgeConfig>;
  return (
    typeof config.prefix === 'string' &&
    (config.suffix === 'Enter' || config.suffix === 'Tab' || config.suffix === 'none') &&
    typeof config.interCharMs === 'number' &&
    typeof config.minLength === 'number'
  );
}

/** Elements where a person types: a scan that lands there is taken out of the field again. */
function isEditable(target: EventTarget | null): target is HTMLInputElement | HTMLTextAreaElement {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

/**
 * Captures a barcode scanner that works as a keyboard (the "keyboard wedge") on the whole page, with or without a focused
 * field. A burst of fast keys closed by the suffix is a scan; slow typing in a field is left alone. The entry bar of the
 * terminal marks itself with `data-wedge-ignore` and sends its text through `submitManual`.
 */
@Service()
export class KeyboardWedgeService {
  private readonly document = inject(DOCUMENT);
  private readonly storage = inject(WS_STORAGE);
  private readonly parser = new WedgeParser();
  private readonly subject = new Subject<ScanInput>();
  private detach: (() => void) | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private editableTarget: HTMLInputElement | HTMLTextAreaElement | null = null;
  private valueBeforeBurst = '';

  /** Every complete scan, from the scanner and from the manual entry. */
  readonly scans$: Observable<ScanInput> = this.subject.asObservable();
  readonly config = signal<WedgeConfig>(
    readJson(this.storage, WEDGE_SETTINGS_KEY, DEFAULT_WEDGE_CONFIG, isWedgeConfig),
  );
  readonly listening = signal(false);
  readonly lastScan = signal<ScanInput | null>(null);

  constructor() {
    this.parser.configure(this.config());
  }

  /** Starts listening on the page; returns the function that stops it. Calling it twice listens once. */
  attach(): () => void {
    if (this.detach === null) {
      const listener = (event: Event): void => {
        this.handleKey(event as KeyboardEvent);
      };
      this.document.addEventListener('keydown', listener, true);
      this.listening.set(true);
      this.detach = () => {
        this.document.removeEventListener('keydown', listener, true);
        this.clearIdleTimer();
        this.parser.reset();
        this.listening.set(false);
        this.detach = null;
      };
    }
    return () => this.detach?.();
  }

  updateConfig(patch: Partial<WedgeConfig>): void {
    const next: WedgeConfig = {
      ...this.config(),
      ...patch,
      interCharMs: Math.min(
        500,
        Math.max(5, Math.round(patch.interCharMs ?? this.config().interCharMs)),
      ),
      minLength: Math.min(50, Math.max(1, Math.round(patch.minLength ?? this.config().minLength))),
      suffix: (patch.suffix ?? this.config().suffix) as WedgeSuffix,
    };
    this.config.set(next);
    this.parser.configure(next);
    writeJson(this.storage, WEDGE_SETTINGS_KEY, next);
  }

  resetConfig(): void {
    this.updateConfig(DEFAULT_WEDGE_CONFIG);
  }

  /** A code typed or pasted in the entry bar: the scan of the operator. */
  submitManual(text: string, source: ScanSource = 'manual'): boolean {
    const value = text.trim();
    if (value === '') {
      return false;
    }
    this.emit({ value, source, at: Date.now() });
    return true;
  }

  /** Feeds one key press to the parser; public so a test can drive the service without the DOM. */
  handleKey(event: KeyboardEvent): WedgeOutcome {
    const target = event.target;
    const editable = isEditable(target);
    if (editable && this.isIgnored(target)) {
      return { scan: null, preventDefault: false, restoreInput: false };
    }
    if (editable && this.parser.pending === '') {
      this.editableTarget = target;
      this.valueBeforeBurst = target.value;
    } else if (!editable) {
      this.editableTarget = null;
    }

    const outcome = this.parser.handle({
      key: event.key,
      timeStamp: event.timeStamp,
      editable,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
    });

    if (outcome.preventDefault) {
      event.preventDefault();
    }
    if (outcome.scan !== null) {
      this.finish(outcome);
    }
    this.scheduleIdleFlush();
    return outcome;
  }

  private isIgnored(target: HTMLElement): boolean {
    return target.closest('[data-wedge-ignore]') !== null;
  }

  private finish(outcome: WedgeOutcome): void {
    if (outcome.restoreInput && this.editableTarget !== null) {
      const field = this.editableTarget;
      field.value = this.valueBeforeBurst;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    this.editableTarget = null;
    this.clearIdleTimer();
    this.emit({ value: outcome.scan ?? '', source: 'wedge', at: Date.now() });
  }

  private emit(scan: ScanInput): void {
    this.lastScan.set(scan);
    this.subject.next(scan);
  }

  /** A scanner without suffix ends its code by stopping: close it once the keys were quiet for a moment. */
  private scheduleIdleFlush(): void {
    this.clearIdleTimer();
    if (this.config().suffix !== 'none' || this.parser.pending === '') {
      return;
    }
    const wait = this.config().interCharMs * 2;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      const outcome = this.parser.flushIdle(performance.now());
      if (outcome.scan !== null) {
        this.finish(outcome);
      }
    }, wait);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }
}
