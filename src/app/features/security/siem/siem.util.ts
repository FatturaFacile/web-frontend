import { HttpErrorResponse } from '@angular/common/http';
import {
  SiemAnomaly,
  SiemComponent,
  SiemEventType,
  SiemExportPackage,
  SiemPlatform,
  SiemSeriesPoint,
  SiemSeverity,
} from '../../../core/models/siem.model';

/** `LoginSuccess` -> `LOGIN_SUCCESS`: the form of a value in the translation keys. */
export function snakeUpper(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[-\s]+/g, '_')
    .toUpperCase();
}

export const eventKey = (event: SiemEventType): string => `SIEM.EVENT.${snakeUpper(event)}`;
export const platformKey = (platform: SiemPlatform): string =>
  `SIEM.PLATFORM.${snakeUpper(platform)}`;
export const anomalyKey = (anomaly: SiemAnomaly): string => `SIEM.ANOMALY.${snakeUpper(anomaly)}`;
export const componentKey = (component: SiemComponent): string =>
  `SIEM.COMPONENT.${snakeUpper(component)}`;
export const severityKey = (severity: SiemSeverity): string =>
  `SIEM.SEVERITY.${snakeUpper(severity)}`;
export const journalActionKey = (action: string): string =>
  `SIEM.JOURNAL_ACTION.${snakeUpper(action)}`;

/** Translation key of the error of a failed call: 401 / 403 mean the user lacks the SIEM permission. */
export function failureKey(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 401 || error.status === 403) {
      return 'SIEM.ERROR.FORBIDDEN';
    }
    if (error.status === 422) {
      return 'SIEM.ERROR.VALIDATION';
    }
  }
  return 'SIEM.ERROR.GENERIC';
}

const PLATFORM_COLORS: Record<SiemPlatform, string> = {
  Web: 'blue',
  WpfDesktop: 'purple',
  FlutterMobile: 'cyan',
  PublicApi: 'geekblue',
};

export const platformColor = (platform: SiemPlatform): string =>
  PLATFORM_COLORS[platform] ?? 'default';

export function eventColor(event: SiemEventType): string {
  switch (event) {
    case 'LoginSuccess':
    case 'TokenRefreshed':
      return 'green';
    case 'LoginFailed':
    case 'MfaChallengeFailed':
      return 'orange';
    case 'ImpossibleTravelAlert':
      return 'red';
    case 'SessionRevoked':
      return 'volcano';
    default:
      return 'default';
  }
}

export function severityColor(severity: SiemSeverity): string {
  return severity === 'Critical' ? 'red' : severity === 'Error' ? 'volcano' : 'gold';
}

/** A short, human description of a user agent: `Chrome · Windows`; the raw string when it is not a known browser. */
export function describeDevice(userAgent: string | null | undefined): string {
  if (!userAgent) {
    return '—';
  }
  const agent = userAgent.toLowerCase();
  const browser = agent.includes('edg/')
    ? 'Edge'
    : agent.includes('chrome/')
      ? 'Chrome'
      : agent.includes('firefox/')
        ? 'Firefox'
        : agent.includes('safari/')
          ? 'Safari'
          : agent.includes('dart/')
            ? 'Flutter'
            : agent.includes('wpf')
              ? 'WPF'
              : null;
  const system = agent.includes('windows')
    ? 'Windows'
    : agent.includes('android')
      ? 'Android'
      : agent.includes('iphone') || agent.includes('ipad') || agent.includes('ios')
        ? 'iOS'
        : agent.includes('mac os')
          ? 'macOS'
          : agent.includes('linux')
            ? 'Linux'
            : null;
  const parts = [browser, system].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : userAgent.slice(0, 60);
}

/** The regional indicator flag of an ISO 3166-1 alpha-2 country code, empty when the code is not two letters. */
export function countryFlag(code: string | null | undefined): string {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) {
    return '';
  }
  return String.fromCodePoint(
    ...[...code.toUpperCase()].map((char) => 127397 + char.charCodeAt(0)),
  );
}

/** First and last characters of a SHA-256 hash for the tables. */
export function shortHash(hash: string | null | undefined): string {
  return hash ? `${hash.slice(0, 8)}…${hash.slice(-6)}` : '—';
}

export interface MapPoint {
  x: number;
  y: number;
}

/** Equirectangular projection of a coordinate on a `width` x `height` canvas (longitude -180..180, latitude 90..-90). */
export function projectPoint(
  latitude: number,
  longitude: number,
  width: number,
  height: number,
): MapPoint {
  return {
    x: ((longitude + 180) / 360) * width,
    y: ((90 - latitude) / 180) * height,
  };
}

/** Highest value of the three plotted series (at least 1, so a bar never divides by zero). */
export function seriesMax(series: readonly SiemSeriesPoint[]): number {
  return Math.max(
    1,
    ...series.map((point) =>
      Math.max(point.http_4xx + point.http_5xx, point.slow_queries, point.failed_jobs),
    ),
  );
}

/** Height of a bar in percent of the chart. */
export function barPercent(value: number, max: number): number {
  return max <= 0 ? 0 : Math.round((Math.max(0, value) / max) * 100);
}

/** Whether the string is a W3C trace id: 32 hex digits, not all zeros. */
export function isTraceId(value: string): boolean {
  return /^[0-9a-f]{32}$/i.test(value) && !/^0+$/.test(value);
}

/** The package as one JSON document an inspector can keep: the signed manifest and every file. */
export function packageDocument(pkg: SiemExportPackage): string {
  return JSON.stringify({ manifest: pkg.manifest, files: pkg.files }, null, 2);
}

/** Saves the inspection package in the browser. */
export function downloadPackage(pkg: SiemExportPackage): void {
  const blob = new Blob([packageDocument(pkg)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = pkg.filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** The date a filter sends: `YYYY-MM-DD` of a Date, or undefined. */
export function isoDay(date: Date | null | undefined): string | undefined {
  if (!date) {
    return undefined;
  }
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
