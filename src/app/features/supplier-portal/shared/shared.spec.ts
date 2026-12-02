import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TrendPoint } from '@domain/supplier-portal/vendor-rating.models';
import { beforeEach, describe, expect, it } from 'vitest';
import { problemOf, problemText } from './problem.util';
import { ProblemAlertComponent } from './problem-alert.component';
import { hasTranslation, interpolate, SpTranslator, translateWith } from './sp-i18n';
import { TIER_HEX } from './sp-labels';
import { TrendChartComponent, trendDots } from './trend-chart.component';

/** A dictionary of the API: `{{name}}` and `{name}` placeholders both occur in it. */
function dictionary(entries: Record<string, string>): SpTranslator {
  return { translate: (key: string) => entries[key] ?? key };
}

describe('sp-i18n', () => {
  it('fills both placeholder styles of the dictionaries of the supplier portal', () => {
    expect(interpolate('Expires in {{days}} days', { days: 3 })).toBe('Expires in 3 days');
    expect(interpolate('Expires in {{ days }} days', { days: 3 })).toBe('Expires in 3 days');
    expect(interpolate('Total weight: {total}', { total: '100' })).toBe('Total weight: 100');
    expect(interpolate('Used {{count}} times by {name}', { count: 2 })).toBe('Used 2 times by {name}');
  });

  it('translates with parameters and knows when a key has no text', () => {
    const i18n = dictionary({ 'A.B': 'Hello {{who}}' });

    expect(translateWith(i18n, 'A.B', { who: 'Mia' })).toBe('Hello Mia');
    expect(translateWith(i18n, 'A.B')).toBe('Hello {{who}}');
    expect(hasTranslation(i18n, 'A.B')).toBe(true);
    expect(hasTranslation(i18n, 'A.MISSING')).toBe(false);
  });
});

describe('problemOf and problemText', () => {
  const i18n = dictionary({
    'SUPPLIER_ORDERS.ERROR.ASN_QUANTITY_EXCEEDS_OPEN': 'Line {{line}} exceeds {{allowed}}',
    'VENDOR_RATING.ERROR.WEIGHTS_MUST_SUM_TO_100': 'Weights must add up to 100.',
    'VENDOR_RATING.ERROR.WINDOW_OUT_OF_RANGE': 'Window between 1 and 60.',
    'SUPPLIER_QUALIFICATION.ERROR.override_expiry_too_far': 'Max {{days}} days.',
    'SUPPLIER_PORTAL.ACTION_ERROR': 'The operation could not be completed',
  });

  it('reads the stable code and its params of a problem+json business error', () => {
    const error = new HttpErrorResponse({ status: 422, error: { code: 'ASN_QUANTITY_EXCEEDS_OPEN', params: { line: 2, allowed: '100.0000', skip: { a: 1 } }, detail: 'Translated by the API' } });

    const problem = problemOf(error);

    expect(problem).toMatchObject({ status: 422, code: 'ASN_QUANTITY_EXCEEDS_OPEN', params: { line: 2, allowed: '100.0000' }, detail: 'Translated by the API' });
    expect(problemText(i18n, problem, { prefix: 'SUPPLIER_ORDERS.ERROR.', upperCase: true, fallbackKey: 'SUPPLIER_PORTAL.ACTION_ERROR' })).toBe('Line 2 exceeds 100.0000');
  });

  it('finds the code in invalid_params and keeps it lower case for the qualification dictionary', () => {
    const problem = problemOf(new HttpErrorResponse({ status: 422, error: { invalid_params: [{ code: 'override_expiry_too_far', params: { days: 90 } }] } }));

    expect(problem.code).toBe('override_expiry_too_far');
    expect(problemText(i18n, problem, { prefix: 'SUPPLIER_QUALIFICATION.ERROR.', upperCase: false, fallbackKey: 'SUPPLIER_PORTAL.ACTION_ERROR' })).toBe('Max 90 days.');
  });

  it('shows every code of the profile errors, upper-cased for the vendor rating dictionary', () => {
    const problem = problemOf(new HttpErrorResponse({ status: 422, error: { code: 'weights_must_sum_to_100', codes: ['weights_must_sum_to_100', 'window_out_of_range'] } }));

    expect(problem.codes).toEqual(['weights_must_sum_to_100', 'window_out_of_range']);
    expect(problemText(i18n, problem, { prefix: 'VENDOR_RATING.ERROR.', upperCase: true, fallbackKey: 'SUPPLIER_PORTAL.ACTION_ERROR' })).toBe('Weights must add up to 100. Window between 1 and 60.');
  });

  it('falls back on the translated detail of the API, then on the first field error, then on the generic text', () => {
    const options = { prefix: 'SELF_BILLING.ERROR.', upperCase: true, fallbackKey: 'SUPPLIER_PORTAL.ACTION_ERROR' };

    expect(problemText(i18n, problemOf(new HttpErrorResponse({ status: 422, error: { title: 'Business Rule Violation', detail: 'Maker-checker: another user must approve.' } })), options)).toBe('Maker-checker: another user must approve.');
    expect(problemText(i18n, problemOf(new HttpErrorResponse({ status: 422, error: { errors: { reason: ['The reason is required.'] } } })), options)).toBe('The reason is required.');
    expect(problemText(i18n, problemOf(new HttpErrorResponse({ status: 500 })), options)).toBe('The operation could not be completed');
  });

  it('survives something that is not an HTTP error', () => {
    expect(problemOf(new Error('boom'))).toMatchObject({ status: 0, code: null, codes: [] });
    expect(problemOf(null).detail).toBeNull();
  });

  it('shows a code without a dictionary text through the detail of the API', () => {
    const problem = problemOf(new HttpErrorResponse({ status: 422, error: { code: 'NEW_CODE', detail: 'New rule' } }));

    expect(problemText(i18n, problem, { prefix: 'SUPPLIER_ORDERS.ERROR.', upperCase: true, fallbackKey: 'SUPPLIER_PORTAL.ACTION_ERROR' })).toBe('New rule');
  });
});

describe('ProblemAlertComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));

  it('renders nothing without a problem and the translated text with one', () => {
    const fixture = TestBed.createComponent(ProblemAlertComponent);
    fixture.componentRef.setInput('prefix', 'SUPPLIER_ORDERS.ERROR.');
    fixture.componentRef.setInput('problem', null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="problem-alert"]')).toBeNull();

    fixture.componentRef.setInput('problem', { status: 422, code: null, codes: [], params: {}, detail: 'Order not receivable', fieldErrors: {} });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="problem-alert"]')?.textContent).toContain('Order not receivable');
  });
});

describe('trend chart', () => {
  const point = (id: string, score: number | null, tier: TrendPoint['tier']): TrendPoint => ({ snapshotId: id, periodTo: '2028-01-01', computedAt: null, trigger: 'SCHEDULED', totalScore: score, tier });

  it('places the rated points oldest first, higher scores higher up, coloured by tier', () => {
    const dots = trendDots([point('a', 50, 'C'), point('b', 100, 'A'), point('c', null, null), point('d', 0, 'BLOCKED')]);

    expect(dots.map((dot) => dot.snapshotId)).toEqual(['a', 'b', 'd']);
    expect(dots[0].x).toBeLessThan(dots[1].x);
    expect(dots[1].y).toBeLessThan(dots[0].y);
    expect(dots[2].y).toBeGreaterThan(dots[0].y);
    expect(dots.map((dot) => dot.color)).toEqual([TIER_HEX.C, TIER_HEX.A, TIER_HEX.BLOCKED]);
  });

  it('centres a single point and draws no line for it', () => {
    const fixture = TestBed.createComponent(TrendChartComponent);
    fixture.componentRef.setInput('points', [point('a', 80, 'B')]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[data-testid="trend-dot"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('polyline')).toBeNull();
  });

  it('draws the line through several points and the guides of the thresholds', () => {
    const fixture = TestBed.createComponent(TrendChartComponent);
    fixture.componentRef.setInput('points', [point('a', 60, 'C'), point('b', 90, 'A')]);
    fixture.componentRef.setInput('thresholds', { a: 85, b: 70, c: 50 });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('polyline')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.guide')).toHaveLength(3);
  });
});
