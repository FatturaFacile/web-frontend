import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { siemPackage } from '../../../../testing/siem-fixtures';
import {
  anomalyKey,
  barPercent,
  componentKey,
  countryFlag,
  describeDevice,
  eventColor,
  eventKey,
  failureKey,
  isoDay,
  isTraceId,
  packageDocument,
  platformKey,
  projectPoint,
  seriesMax,
  severityColor,
  severityKey,
  shortHash,
  snakeUpper,
} from './siem.util';

describe('siem.util', () => {
  it('turns the values of the enumerations into the keys of the seeded dictionary', () => {
    expect(snakeUpper('LoginSuccess')).toBe('LOGIN_SUCCESS');
    expect(eventKey('ImpossibleTravelAlert')).toBe('SIEM.EVENT.IMPOSSIBLE_TRAVEL_ALERT');
    expect(platformKey('WpfDesktop')).toBe('SIEM.PLATFORM.WPF_DESKTOP');
    expect(platformKey('FlutterMobile')).toBe('SIEM.PLATFORM.FLUTTER_MOBILE');
    expect(componentKey('DotNetMicroservice')).toBe('SIEM.COMPONENT.DOT_NET_MICROSERVICE');
    expect(anomalyKey('BruteForce')).toBe('SIEM.ANOMALY.BRUTE_FORCE');
    expect(severityKey('Critical')).toBe('SIEM.SEVERITY.CRITICAL');
  });

  it('maps a failed call to a translation key', () => {
    expect(failureKey(new HttpErrorResponse({ status: 403 }))).toBe('SIEM.ERROR.FORBIDDEN');
    expect(failureKey(new HttpErrorResponse({ status: 401 }))).toBe('SIEM.ERROR.FORBIDDEN');
    expect(failureKey(new HttpErrorResponse({ status: 422 }))).toBe('SIEM.ERROR.VALIDATION');
    expect(failureKey(new HttpErrorResponse({ status: 500 }))).toBe('SIEM.ERROR.GENERIC');
    expect(failureKey(new Error('boom'))).toBe('SIEM.ERROR.GENERIC');
  });

  it('colours the events and the severities', () => {
    expect(eventColor('LoginSuccess')).toBe('green');
    expect(eventColor('LoginFailed')).toBe('orange');
    expect(eventColor('ImpossibleTravelAlert')).toBe('red');
    expect(eventColor('Logout')).toBe('default');
    expect(severityColor('Critical')).toBe('red');
    expect(severityColor('Error')).toBe('volcano');
    expect(severityColor('Warning')).toBe('gold');
  });

  it('describes a device from its user agent', () => {
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36')).toBe(
      'Chrome · Windows',
    );
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Edg/130.0')).toBe(
      'Edge · Windows',
    );
    expect(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17) Safari/604.1')).toBe(
      'Safari · iOS',
    );
    expect(describeDevice('Dart/3.5 (dart:io) Android')).toBe('Flutter · Android');
    expect(describeDevice(null)).toBe('—');
    expect(describeDevice('curl/8.4')).toBe('curl/8.4');
  });

  it('builds the flag of a country and refuses anything else', () => {
    expect(countryFlag('ch')).toBe('🇨🇭');
    expect(countryFlag('IT')).toBe('🇮🇹');
    expect(countryFlag('CHE')).toBe('');
    expect(countryFlag(null)).toBe('');
  });

  it('shortens a hash', () => {
    expect(shortHash('a'.repeat(64))).toBe('aaaaaaaa…aaaaaa');
    expect(shortHash(null)).toBe('—');
  });

  it('projects a coordinate on the plot', () => {
    expect(projectPoint(0, 0, 720, 360)).toEqual({ x: 360, y: 180 });
    expect(projectPoint(90, -180, 720, 360)).toEqual({ x: 0, y: 0 });
    expect(projectPoint(-90, 180, 720, 360)).toEqual({ x: 720, y: 360 });
    const zurich = projectPoint(47.3769, 8.5417, 720, 360);
    const tokyo = projectPoint(35.6762, 139.6503, 720, 360);
    expect(tokyo.x).toBeGreaterThan(zurich.x);
  });

  it('scales the bars of the trend', () => {
    const series = [
      { bucket: 'a', http_4xx: 1, http_5xx: 3, slow_queries: 2, failed_jobs: 0 },
      { bucket: 'b', http_4xx: 0, http_5xx: 0, slow_queries: 10, failed_jobs: 5 },
    ];

    expect(seriesMax(series)).toBe(10);
    expect(seriesMax([])).toBe(1);
    expect(barPercent(5, 10)).toBe(50);
    expect(barPercent(0, 10)).toBe(0);
    expect(barPercent(3, 0)).toBe(0);
  });

  it('recognises a W3C trace id', () => {
    expect(isTraceId('abcdef0123456789abcdef0123456789')).toBe(true);
    expect(isTraceId('ABCDEF0123456789ABCDEF0123456789')).toBe(true);
    expect(isTraceId('0'.repeat(32))).toBe(false);
    expect(isTraceId('abc')).toBe(false);
    expect(isTraceId('g'.repeat(32))).toBe(false);
  });

  it('formats a day and the package of an inspection', () => {
    expect(isoDay(new Date(2027, 0, 5))).toBe('2027-01-05');
    expect(isoDay(null)).toBeUndefined();

    const document = JSON.parse(packageDocument(siemPackage())) as {
      manifest: unknown;
      files: Record<string, string>;
    };
    expect(Object.keys(document)).toEqual(['manifest', 'files']);
    expect(document.files['access-log.json']).toBe('[]');
  });
});
