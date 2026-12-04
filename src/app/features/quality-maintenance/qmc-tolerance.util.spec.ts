import { describe, expect, it } from 'vitest';
import {
  evaluateAttribute,
  evaluateCharacteristic,
  evaluateQuantitative,
  toleranceBar,
} from './qmc-tolerance.util';

describe('tolerance evaluation (same rule as the API ToleranceEvaluator)', () => {
  it('passes without any limit', () => {
    expect(evaluateQuantitative(5, null, null)).toBe('pass');
  });

  it('fails outside the band and passes inside it', () => {
    expect(evaluateQuantitative(9.4, 9.5, 10.5)).toBe('fail');
    expect(evaluateQuantitative(10.6, 9.5, 10.5)).toBe('fail');
    expect(evaluateQuantitative(10, 9.5, 10.5)).toBe('pass');
  });

  it('accepts the limits themselves, within the epsilon, but flags them as near limit', () => {
    expect(evaluateQuantitative(9.5, 9.5, 10.5)).toBe('warning_near_limit');
    expect(evaluateQuantitative(10.5, 9.5, 10.5)).toBe('warning_near_limit');
    expect(evaluateQuantitative(10.5 + 1e-12, 9.5, 10.5)).toBe('warning_near_limit');
  });

  it('flags the margin of the band width as near limit (10 percent by default)', () => {
    // Band width 1: the near-limit zone is 0.1 wide at each side.
    expect(evaluateQuantitative(9.55, 9.5, 10.5)).toBe('warning_near_limit');
    expect(evaluateQuantitative(10.45, 9.5, 10.5)).toBe('warning_near_limit');
    expect(evaluateQuantitative(9.6, 9.5, 10.5)).toBe('pass');
    expect(evaluateQuantitative(9.55, 9.5, 10.5, 2)).toBe('pass');
    expect(evaluateQuantitative(9.55, 9.5, 10.5, 0)).toBe('pass');
  });

  it('uses the distance from the nominal for a single limit', () => {
    // Upper limit 10 with nominal 8: reference width 2, buffer 0.2.
    expect(evaluateQuantitative(9.9, null, 10, 10, 8)).toBe('warning_near_limit');
    expect(evaluateQuantitative(9.7, null, 10, 10, 8)).toBe('pass');
    expect(evaluateQuantitative(10.1, null, 10, 10, 8)).toBe('fail');
    // Without nominal the absolute limit is the reference: buffer 1.
    expect(evaluateQuantitative(9.5, null, 10)).toBe('warning_near_limit');
    expect(evaluateQuantitative(5, 4, null, 10, null)).toBe('pass');
  });

  it('fails an attribute above the allowed defects and allows none by default', () => {
    expect(evaluateAttribute(0, null)).toBe('pass');
    expect(evaluateAttribute(1, null)).toBe('fail');
    expect(evaluateAttribute(2, 2)).toBe('pass');
    expect(evaluateAttribute(3, 2)).toBe('fail');
  });

  it('evaluates by inspection type and returns null while the value is missing', () => {
    const spec = { lsl: 1, usl: 3, nominal: 2, warning_margin_pct: 10, max_defects: 1 };

    expect(evaluateCharacteristic('quantitative', spec, null, null, null)).toBeNull();
    expect(evaluateCharacteristic('quantitative', spec, 2, null, null)).toBe('pass');
    expect(evaluateCharacteristic('quantitative', spec, 3.2, null, null)).toBe('fail');
    expect(evaluateCharacteristic('qualitative', spec, null, null, null)).toBeNull();
    expect(evaluateCharacteristic('qualitative', spec, null, null, 'pass')).toBe('pass');
    expect(evaluateCharacteristic('qualitative', spec, null, null, 'fail')).toBe('fail');
    expect(evaluateCharacteristic('attribute', spec, null, null, null)).toBeNull();
    expect(evaluateCharacteristic('attribute', spec, null, 2, null)).toBe('fail');
  });

  it('uses the default margin when the specification has none', () => {
    expect(evaluateCharacteristic('quantitative', { lsl: 0, usl: 100 }, 5, null, null)).toBe(
      'warning_near_limit',
    );
    expect(
      evaluateCharacteristic(
        'quantitative',
        { lsl: 0, usl: 100, warning_margin_pct: 1 },
        5,
        null,
        null,
      ),
    ).toBe('pass');
  });
});

describe('tolerance bar', () => {
  it('has nothing to draw without a limit', () => {
    expect(toleranceBar({}, 3)).toBeNull();
  });

  it('places the band, the near-limit zones and the marker in percent of the bar', () => {
    const bar = toleranceBar({ lsl: 0, usl: 10, nominal: 5, warning_margin_pct: 10 }, 5);

    expect(bar).not.toBeNull();
    expect(bar?.bandStart).toBeCloseTo((2.5 / 15) * 100, 5);
    expect(bar?.bandEnd).toBeCloseTo((12.5 / 15) * 100, 5);
    expect(bar?.warnLowEnd).toBeCloseTo((3.5 / 15) * 100, 5);
    expect(bar?.warnHighStart).toBeCloseTo((11.5 / 15) * 100, 5);
    expect(bar?.marker).toBeCloseTo(50, 5);
    expect(bar?.nominal).toBeCloseTo(50, 5);
  });

  it('widens the bar to show a value outside the band and keeps every position in 0..100', () => {
    const bar = toleranceBar({ lsl: 0, usl: 10 }, 30);

    expect(bar?.marker).toBeGreaterThan(bar?.bandEnd ?? 100);
    for (const value of [
      bar?.bandStart,
      bar?.bandEnd,
      bar?.warnLowEnd,
      bar?.warnHighStart,
      bar?.marker,
    ]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
  });

  it('has no marker while the value is not typed', () => {
    expect(toleranceBar({ lsl: 0, usl: 10 }, null)?.marker).toBeNull();
  });
});
