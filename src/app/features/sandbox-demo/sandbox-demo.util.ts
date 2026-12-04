import { HttpErrorResponse } from '@angular/common/http';
import { DemoLocale, DemoTexts } from './models/sandbox-demo.models';

export type DemoTextParams = Readonly<Record<string, string | number | null | undefined>>;

const SUPPORTED: readonly DemoLocale[] = ['it', 'en', 'de', 'fr'];

/** The API locale of the app language (`it-CH` and the like reduce to the language). */
export function toDemoLocale(language: string | null | undefined): DemoLocale {
  const base = (language ?? '').slice(0, 2).toLowerCase();
  return (SUPPORTED as readonly string[]).includes(base) ? (base as DemoLocale) : 'it';
}

/** Replaces the `{name}` placeholders of a text; a placeholder without a value is dropped. */
export function interpolate(text: string, params?: DemoTextParams): string {
  if (!params) {
    return text;
  }
  return text.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = params[name];
    return value === null || value === undefined ? '' : String(value);
  });
}

/** Looks a text up in the given dictionaries in order; an unknown key yields an empty string, never a technical key. */
export function lookupText(
  dictionaries: readonly (DemoTexts | null | undefined)[],
  key: string,
  params?: DemoTextParams,
): string {
  for (const dictionary of dictionaries) {
    const text = dictionary?.[key];
    if (typeof text === 'string' && text !== '') {
      return interpolate(text, params);
    }
  }
  return '';
}

/** `HH:MM:SS` of a countdown (days fold into the hours); negative values show zero. */
export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const two = (value: number): string => String(value).padStart(2, '0');
  return `${two(hours)}:${two(minutes)}:${two(rest)}`;
}

/** Seconds left until `expiresAt` (ISO) at `now` (ms); `null` when the sandbox does not expire. */
export function secondsUntil(expiresAt: string | null | undefined, now: number): number | null {
  if (!expiresAt) {
    return null;
  }
  const end = Date.parse(expiresAt);
  return Number.isNaN(end) ? null : Math.max(0, Math.floor((end - now) / 1000));
}

/** NG-ZORRO tag colour of a badge code. */
export function badgeColor(badgeCode: string): string {
  if (badgeCode.startsWith('STAGING_SANDBOX')) {
    return 'orange';
  }
  if (badgeCode === 'HOLDING_CH_IT') {
    return 'purple';
  }
  if (badgeCode === 'DEMO_IT') {
    return 'green';
  }
  return 'red';
}

/** Pretty JSON of a payload for the expandable row of the sink-hole table. */
export function prettyPayload(payload: unknown): string {
  if (payload === null || payload === undefined) {
    return '';
  }
  if (typeof payload === 'string') {
    try {
      return JSON.stringify(JSON.parse(payload), null, 2);
    } catch {
      return payload;
    }
  }
  return JSON.stringify(payload, null, 2);
}

/** The RFC 7807 `detail` (or `message`) the API sent with an error, when there is one. */
export function problemDetail(err: unknown): string | null {
  if (!(err instanceof HttpErrorResponse)) {
    return null;
  }
  const body: unknown = err.error;
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const record = body as Record<string, unknown>;
  for (const key of ['detail', 'message']) {
    const value = record[key];
    if (typeof value === 'string' && value !== '') {
      return value;
    }
  }
  return null;
}

export const SANDBOX_BANNER_COLLAPSED_KEY = 'ff_sandbox_banner_collapsed';
