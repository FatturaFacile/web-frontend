import { describe, expect, it } from 'vitest';
import { buildPlanPayload, emptyPlanForm, isBasicsValid, isHorizonValid, isOpeningValid, monthStart } from './plan-form';

describe('plan form', () => {
  const form = () => ({ ...emptyPlanForm('2027-01'), name: ' Plan 2027 ' });

  it('requires a name, a horizon of 12 to 60 months and a start month', () => {
    expect(isBasicsValid(form())).toBe(true);
    expect(isBasicsValid({ ...form(), name: '  ' })).toBe(false);
    expect(isBasicsValid({ ...form(), horizon: 11 })).toBe(false);
    expect(isBasicsValid({ ...form(), horizon: 61 })).toBe(false);
    expect(isBasicsValid({ ...form(), startMonth: '' })).toBe(false);
    expect(isHorizonValid(48)).toBe(true);
    expect(isHorizonValid(36.5)).toBe(false);
    expect(isHorizonValid(null)).toBe(false);
  });

  it('accepts the ledger import as is and the manual entry once an amount is typed', () => {
    expect(isOpeningValid(form())).toBe(true);
    expect(isOpeningValid({ ...form(), openingSource: 'manual' })).toBe(false);
    expect(isOpeningValid({ ...form(), openingSource: 'manual', opening: { cash: null, receivables: 10 } })).toBe(true);
  });

  it('builds the ledger payload and lets the API detect the regime', () => {
    expect(buildPlanPayload({ ...form(), openingAsOf: '2026-12-31' })).toEqual({
      name: 'Plan 2027',
      description: null,
      currency: 'EUR',
      horizon_months: 36,
      start_month: '2027-01-01',
      opening_source: 'ledger',
      opening_as_of: '2026-12-31',
    });
  });

  it('builds the manual payload with the typed amounts only and the chosen regime', () => {
    const payload = buildPlanPayload({
      ...form(),
      jurisdiction: 'CH_FER',
      currency: 'CHF',
      fxChfEur: 1.05,
      horizon: 60,
      openingSource: 'manual',
      opening: { cash: 50000, receivables: null, inventory: 0 },
    });
    expect(payload.jurisdiction).toBe('CH_FER');
    expect(payload.fx_chf_eur).toBe(1.05);
    expect(payload.horizon_months).toBe(60);
    expect(payload.opening).toEqual({ cash: 50000, inventory: 0 });
    expect(payload.opening_as_of).toBeUndefined();
  });

  it('takes the first day of the month', () => {
    expect(monthStart('2027-03')).toBe('2027-03-01');
    expect(monthStart('2027-03-15')).toBe('2027-03-01');
  });
});
