import { SfpJurisdiction, SfpOpening, SfpOpeningField, SfpOpeningSource, SfpPlanPayload } from '@core';

/** The state of the plan creation wizard. */
export interface PlanForm {
  name: string;
  description: string;
  /** Null lets the API detect the regime from the company. */
  jurisdiction: SfpJurisdiction | null;
  currency: 'EUR' | 'CHF';
  fxChfEur: number | null;
  horizon: number;
  /** `YYYY-MM` as an input of type month yields it. */
  startMonth: string;
  openingSource: SfpOpeningSource;
  openingAsOf: string;
  opening: Partial<Record<SfpOpeningField, number | null>>;
}

export function emptyPlanForm(startMonth: string, horizon = 36): PlanForm {
  return {
    name: '',
    description: '',
    jurisdiction: null,
    currency: 'EUR',
    fxChfEur: null,
    horizon,
    startMonth,
    openingSource: 'ledger',
    openingAsOf: '',
    opening: {},
  };
}

export function isHorizonValid(horizon: number | null, min = 12, max = 60): boolean {
  return horizon !== null && Number.isInteger(horizon) && horizon >= min && horizon <= max;
}

export function isBasicsValid(form: PlanForm): boolean {
  return form.name.trim() !== '' && isHorizonValid(form.horizon) && /^\d{4}-\d{2}/.test(form.startMonth);
}

/** The manual entry needs at least one opening amount; the API rebalances the equity. */
export function isOpeningValid(form: PlanForm): boolean {
  if (form.openingSource === 'ledger') {
    return true;
  }

  return Object.values(form.opening).some((value) => typeof value === 'number');
}

/** `YYYY-MM` or `YYYY-MM-DD` as the first day of the month. */
export function monthStart(value: string): string {
  return `${value.slice(0, 7)}-01`;
}

function cleanOpening(opening: PlanForm['opening']): SfpOpening {
  const out: SfpOpening = {};
  for (const [key, value] of Object.entries(opening)) {
    if (typeof value === 'number') {
      out[key as SfpOpeningField] = value;
    }
  }

  return out;
}

export function buildPlanPayload(form: PlanForm): SfpPlanPayload {
  const payload: SfpPlanPayload = {
    name: form.name.trim(),
    description: form.description.trim() === '' ? null : form.description.trim(),
    currency: form.currency,
    horizon_months: form.horizon,
    start_month: monthStart(form.startMonth),
    opening_source: form.openingSource,
  };
  if (form.jurisdiction !== null) {
    payload.jurisdiction = form.jurisdiction;
  }
  if (form.fxChfEur !== null) {
    payload.fx_chf_eur = form.fxChfEur;
  }
  if (form.openingSource === 'ledger') {
    if (form.openingAsOf !== '') {
      payload.opening_as_of = form.openingAsOf;
    }
  } else {
    payload.opening = cleanOpening(form.opening);
    if (form.openingAsOf !== '') {
      payload.opening_as_of = form.openingAsOf;
    }
  }

  return payload;
}
