import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it, vi } from 'vitest';
import {
  alertColor,
  attempt,
  blankPriceListForm,
  blankProfileForm,
  blankTier,
  canPreviewRounding,
  corridorColor,
  corridorFormOf,
  corridorFormValid,
  corridorPayloadOf,
  corridorPosition,
  dateInputOf,
  documentRefreshKey,
  duplicateProfileForm,
  errorKey,
  errorText,
  failureOf,
  FXP_OK,
  hasConversion,
  isBlocked,
  isDecimalText,
  isLineBlocked,
  isMarginRefusal,
  marginByLine,
  marginColor,
  moneyText,
  nameOf,
  needsRepricing,
  numberOrNull,
  percentText,
  plainDecimal,
  previewPayloadOf,
  priceListFormOf,
  priceListFormValid,
  priceListPayloadOf,
  profileFormOf,
  profileFormValid,
  profilePayloadOf,
  rateText,
  reasonValid,
  repriceActionColor,
  roundingRulesOf,
  signedPercentText,
  signOf,
  tierDraftOf,
  tiersValid,
} from './fx-pricing.util';
import {
  blockedDocument,
  breachedList,
  marginLine,
  priceList,
  profile,
} from './fx-pricing.testing';

const translate = (key: string, params?: Record<string, string | number>) =>
  params && Object.keys(params).length > 0 ? `${key}:${JSON.stringify(params)}` : key;

describe('exact decimals', () => {
  it('keeps the meaningful decimals and pads to the minimum without rounding', () => {
    expect(plainDecimal('47.8300')).toBe('47.83');
    expect(plainDecimal('12')).toBe('12.00');
    expect(plainDecimal('12.5')).toBe('12.50');
    expect(plainDecimal('0.943250', 4)).toBe('0.94325');
    expect(plainDecimal('0.9400', 4)).toBe('0.9400');
    expect(plainDecimal('-1.2000')).toBe('-1.20');
    expect(plainDecimal('1000000.123456')).toBe('1000000.123456');
  });

  it('shows a dash for an absent value and returns text that is not a decimal as it is', () => {
    expect(plainDecimal(null)).toBe('—');
    expect(plainDecimal(undefined)).toBe('—');
    expect(plainDecimal('')).toBe('—');
    expect(plainDecimal('n/a')).toBe('n/a');
  });

  it('formats percentages, money and rates', () => {
    expect(percentText('12.0000')).toBe('12.00 %');
    expect(percentText(null)).toBe('—');
    expect(moneyText('47.8500', 'CHF')).toBe('47.85 CHF');
    expect(moneyText('47.85', null)).toBe('47.85');
    expect(moneyText(null, 'CHF')).toBe('—');
    expect(rateText('0.94')).toBe('0.9400');
  });

  it('tells the direction of a signed decimal and writes the plus sign of an increase', () => {
    expect(signOf('4.1800')).toBe('up');
    expect(signOf('-0.0400')).toBe('down');
    expect(signOf('0.0000')).toBe('flat');
    expect(signOf('-0')).toBe('flat');
    expect(signOf(null)).toBe('flat');
    expect(signedPercentText('4.1800')).toBe('+4.18 %');
    expect(signedPercentText('-1.5000')).toBe('-1.50 %');
    expect(signedPercentText('0.0000')).toBe('0.00 %');
  });

  it('recognises decimal text', () => {
    expect(isDecimalText('12.50')).toBe(true);
    expect(isDecimalText('-3')).toBe(true);
    expect(isDecimalText('1e5')).toBe(false);
    expect(isDecimalText(null)).toBe(false);
  });

  it('turns a typed value into a number or null', () => {
    expect(numberOrNull('0.94')).toBe(0.94);
    expect(numberOrNull('')).toBeNull();
    expect(numberOrNull(null)).toBeNull();
    expect(numberOrNull('abc')).toBeNull();
    expect(dateInputOf('2028-03-04T10:00:00+00:00')).toBe('2028-03-04');
    expect(dateInputOf(null)).toBe('');
  });
});

describe('refusals of the API', () => {
  it('reads the code, the localised detail and the context of a problem', () => {
    const error = new HttpErrorResponse({
      status: 422,
      error: {
        code: 'override_reason_required',
        detail: 'Reason required',
        context: { min: 10, other: null },
      },
    });

    expect(failureOf(error)).toEqual({
      ok: false,
      code: 'override_reason_required',
      message: 'Reason required',
      context: { min: 10 },
    });
  });

  it('falls back to the first field error and to nothing for a network failure', () => {
    const fields = new HttpErrorResponse({ status: 422, error: { errors: { code: ['Taken'] } } });
    expect(failureOf(fields).message).toBe('Taken');
    expect(failureOf(new Error('offline'))).toEqual({
      ok: false,
      code: null,
      message: null,
      context: {},
    });
  });

  it('turns a failed write into an outcome instead of throwing', async () => {
    const failing = await attempt(() =>
      Promise.reject(new HttpErrorResponse({ status: 422, error: { code: 'code_taken' } })),
    );
    expect(failing.ok).toBe(false);
    expect(failing.code).toBe('code_taken');
    expect(await attempt(() => Promise.resolve(1))).toEqual(FXP_OK);
  });

  it('shows the dictionary text of a code, then the message of the API, then the generic text', () => {
    expect(errorKey('code_taken')).toBe('FXP.ERR.code_taken');
    expect(errorKey(null)).toBe('FXP.UI.feedback.unknown');

    const dictionary = (key: string) => (key === 'FXP.ERR.code_taken' ? 'Code already taken' : key);
    expect(
      errorText({ ok: false, code: 'code_taken', message: 'x', context: {} }, dictionary),
    ).toBe('Code already taken');
    const missing = (key: string) => key;
    expect(
      errorText({ ok: false, code: 'brand_new', message: 'From the API', context: {} }, missing),
    ).toBe('From the API');
    expect(errorText({ ok: false, code: null, message: null, context: {} }, missing)).toBe(
      'FXP.UI.feedback.unknown',
    );
  });

  it('recognises the refusal of the margin guard only for a 422 with its code', () => {
    const refusal = new HttpErrorResponse({ status: 422, error: { code: 'margin_below_minimum' } });
    const other = new HttpErrorResponse({ status: 422, error: { code: 'price_invalid' } });
    const forbidden = new HttpErrorResponse({
      status: 403,
      error: { code: 'margin_below_minimum' },
    });

    expect(isMarginRefusal(refusal)).toBe(true);
    expect(isMarginRefusal(other)).toBe(false);
    expect(isMarginRefusal(forbidden)).toBe(false);
    expect(isMarginRefusal(new Error('x'))).toBe(false);
  });
});

describe('colours and names', () => {
  it('colours the corridor status green, orange and red', () => {
    expect(corridorColor('IN_CORRIDOR')).toBe('green');
    expect(corridorColor('WARNING')).toBe('orange');
    expect(corridorColor('BREACH_PROPOSAL_READY')).toBe('red');
    expect(corridorColor(null)).toBe('default');
  });

  it('colours the margin status error for a breach and neutral when it cannot be calculated', () => {
    expect(marginColor('OK')).toBe('green');
    expect(marginColor('BREACHED')).toBe('error');
    expect(marginColor('UNAVAILABLE')).toBe('default');
    expect(alertColor('BLOCKED')).toBe('error');
    expect(alertColor('APPROVED_OVERRIDE')).toBe('green');
    expect(repriceActionColor('KEEP_OVERRIDE')).toBe('gold');
    expect(repriceActionColor('NO_BASE')).toBe('default');
  });

  it('names a shipped profile by its dictionary key and a company profile by its stored name', () => {
    const dictionary = (key: string) =>
      key === 'FXP.ROUNDING.CHF_5_RAPPEN' ? 'Arrotondamento 5 Rappen CHF' : key;

    expect(
      nameOf({ name: 'Swiss 5 Rappen CHF', name_key: 'FXP.ROUNDING.CHF_5_RAPPEN' }, dictionary),
    ).toBe('Arrotondamento 5 Rappen CHF');
    expect(nameOf({ name: 'Mine', name_key: null }, dictionary)).toBe('Mine');
    expect(nameOf({ name: 'Stored', name_key: 'FXP.ROUNDING.UNKNOWN' }, dictionary)).toBe('Stored');
  });
});

describe('price list form', () => {
  it('starts blank with the pair, the source and the clause template of the dictionary', () => {
    const blank = blankPriceListForm('EUR', 'CHF', 'PDF.QUOTE.FX_CLAUSE.STANDARD');

    expect(blank.base_currency).toBe('EUR');
    expect(blank.target_currency).toBe('CHF');
    expect(blank.peg_source_type).toBe('BASE_PRICE_LIST');
    expect(blank.fx_clause_template_key).toBe('PDF.QUOTE.FX_CLAUSE.STANDARD');
    expect(blank.is_active).toBe(true);
    expect(priceListFormValid(blank)).toBe(false);
  });

  it('copies a stored list into the form and back without changing a value', () => {
    const form = priceListFormOf(priceList());
    const payload = priceListPayloadOf(form);

    expect(form.pegged_fx_rate).toBe(0.94);
    expect(payload).toMatchObject({
      code: 'CHF-RETAIL',
      peg_source_type: 'BASE_PRICE_LIST',
      base_price_list_id: 'base-1',
      pegged_fx_rate: 0.94,
      markup_percentage: 5,
      min_margin_percentage: 12,
      fx_clause_enabled: true,
      fx_clause_threshold_pct: 2.5,
      fx_clause_template_key: 'PDF.QUOTE.FX_CLAUSE.STANDARD',
      valid_from: null,
      is_active: true,
    });
  });

  it('needs a code, a name, two different currencies, a rate above zero and, when pegged to a list, the list', () => {
    const valid = { ...priceListFormOf(priceList()) };
    expect(priceListFormValid(valid)).toBe(true);
    expect(priceListFormValid({ ...valid, code: ' ' })).toBe(false);
    expect(priceListFormValid({ ...valid, name: '' })).toBe(false);
    expect(priceListFormValid({ ...valid, target_currency: 'EUR' })).toBe(false);
    expect(priceListFormValid({ ...valid, pegged_fx_rate: 0 })).toBe(false);
    expect(priceListFormValid({ ...valid, pegged_fx_rate: null })).toBe(false);
    expect(priceListFormValid({ ...valid, base_price_list_id: null })).toBe(false);
    expect(
      priceListFormValid({
        ...valid,
        peg_source_type: 'LAST_PURCHASE_COST',
        base_price_list_id: null,
      }),
    ).toBe(true);
    expect(priceListFormValid({ ...valid, valid_from: '2028-05-01', valid_to: '2028-04-01' })).toBe(
      false,
    );
  });

  it('drops the base list of a cost-pegged list and the clause fields of a list without clause', () => {
    const form = {
      ...priceListFormOf(priceList()),
      peg_source_type: 'STANDARD_COST' as const,
      fx_clause_enabled: false,
    };
    const payload = priceListPayloadOf(form);

    expect(payload.base_price_list_id).toBeNull();
    expect(payload.fx_clause_threshold_pct).toBeNull();
    expect(payload.fx_clause_template_key).toBeNull();
  });
});

describe('corridor form', () => {
  it('starts from the rule of the list, else from the rate of the list and the defaults of the API', () => {
    const fromRule = corridorFormOf(priceList().corridor ?? null, {
      rate: '0.9',
      tolerance: '2.5',
      days: 3,
    });
    expect(fromRule.reference_fx_rate).toBe(0.94);
    expect(fromRule.consecutive_breach_days_threshold).toBe(3);

    const blank = corridorFormOf(null, { rate: '0.9400', tolerance: '2.5000', days: 5 });
    expect(blank).toMatchObject({
      reference_fx_rate: 0.94,
      lower_tolerance_pct: 2.5,
      upper_tolerance_pct: 2.5,
      consecutive_breach_days_threshold: 5,
      auto_propose_recalculation: true,
      is_active: true,
    });
  });

  it('follows the rules of the API: a rate and tolerances above zero, the lower one below 100, a streak of 1 to 60 days', () => {
    const valid = corridorFormOf(null, { rate: '0.94', tolerance: '2.5', days: 3 });
    expect(corridorFormValid(valid)).toBe(true);
    expect(corridorFormValid({ ...valid, reference_fx_rate: 0 })).toBe(false);
    expect(corridorFormValid({ ...valid, lower_tolerance_pct: 100 })).toBe(false);
    expect(corridorFormValid({ ...valid, upper_tolerance_pct: null })).toBe(false);
    expect(corridorFormValid({ ...valid, consecutive_breach_days_threshold: 0 })).toBe(false);
    expect(corridorFormValid({ ...valid, consecutive_breach_days_threshold: 61 })).toBe(false);
    expect(corridorFormValid({ ...valid, consecutive_breach_days_threshold: 2.5 })).toBe(false);
    expect(corridorPayloadOf(valid).consecutive_breach_days_threshold).toBe(3);
  });

  it('places the spot rate against the bounds', () => {
    const bounds = { lower_bound: '0.9165', upper_bound: '0.9635' };

    expect(corridorPosition({ ...bounds, last_spot_rate: '0.9400' })).toBe('inside');
    expect(corridorPosition({ ...bounds, last_spot_rate: '0.9800' })).toBe('above');
    expect(corridorPosition({ ...bounds, last_spot_rate: '0.9000' })).toBe('below');
    expect(corridorPosition({ ...bounds, last_spot_rate: null })).toBeNull();
  });

  it('shows the banner only for a pending proposal', () => {
    expect(needsRepricing(breachedList())).toBe(true);
    expect(needsRepricing(priceList())).toBe(false);
    expect(
      needsRepricing({
        pending_proposal: { ...breachedList().pending_proposal!, status: 'DISMISSED' },
      }),
    ).toBe(false);
  });
});

describe('rounding profile form', () => {
  it('validates the tiers: ordered, not overlapping, an upper bound above the lower one, a step for the custom step', () => {
    const tier = (
      from: number | null,
      to: number | null,
      extra: Partial<ReturnType<typeof blankTier>> = {},
    ) => ({
      ...blankTier(),
      from,
      to,
      ...extra,
    });

    expect(tiersValid([])).toBe(true);
    expect(tiersValid([tier(0, 50), tier(50, 100), tier(100, null)])).toBe(true);
    expect(tiersValid([tier(0, 50), tier(40, 100)])).toBe(false);
    expect(tiersValid([tier(10, 10)])).toBe(false);
    expect(tiersValid([tier(0, null), tier(100, 200)])).toBe(false);
    expect(tiersValid([tier(0, 50, { strategy: 'CUSTOM_STEP', step_value: null })])).toBe(false);
    expect(tiersValid([tier(0, 50, { strategy: 'CUSTOM_STEP', step_value: 0.25 })])).toBe(true);
  });

  it('needs a code, a name and, for the custom step, a step above zero', () => {
    const valid = { ...blankProfileForm('CHF'), code: 'RETAIL_X', name: 'Retail X' };
    expect(profileFormValid(valid)).toBe(true);
    expect(profileFormValid({ ...valid, code: 'bad code!' })).toBe(false);
    expect(profileFormValid({ ...valid, name: ' ' })).toBe(false);
    expect(profileFormValid({ ...valid, strategy: 'CUSTOM_STEP', step_value: null })).toBe(false);
    expect(profileFormValid({ ...valid, strategy: 'CUSTOM_STEP', step_value: 0.25 })).toBe(true);
  });

  it('builds the payload and sends the step only for the custom step', () => {
    const custom = profilePayloadOf({
      ...blankProfileForm('CHF'),
      code: 'X',
      name: 'X',
      strategy: 'CUSTOM_STEP',
      step_value: 0.25,
    });
    expect(custom.step_value).toBe(0.25);

    const swiss = profilePayloadOf({
      ...blankProfileForm('CHF'),
      code: 'X',
      name: 'X',
      strategy: 'SWISS_5_RAPPEN',
      step_value: 0.25,
    });
    expect(swiss.step_value).toBeNull();
  });

  it('copies a stored profile with its tiers and duplicates a shipped one under a new code, never as the default', () => {
    const shipped = profile({
      price_tiers: [
        {
          from: '0',
          to: '50',
          strategy: 'PSYCHOLOGICAL_95',
          step_value: null,
          decimal_places: null,
          direction: null,
        },
        {
          from: 50,
          to: null,
          strategy: 'CUSTOM_STEP',
          step_value: '0.5',
          decimal_places: 2,
          direction: 'UP',
        },
      ],
    });

    const form = profileFormOf(shipped);
    expect(form.tiers).toHaveLength(2);
    expect(form.tiers[1]).toMatchObject({ from: 50, to: null, step_value: 0.5, direction: 'UP' });
    expect(tierDraftOf(shipped.price_tiers[0]).key).not.toBe(form.tiers[0].key);

    const copy = duplicateProfileForm(shipped);
    expect(copy.code).toBe('CHF_5_RAPPEN_COPY');
    expect(copy.is_default).toBe(false);
    expect(copy.tiers).toHaveLength(2);
    expect(duplicateProfileForm({ ...shipped, code: 'X'.repeat(40) }).code).toHaveLength(40);
  });

  it('builds the request of the tester from the rules typed in the form or from a stored profile', () => {
    const rules = roundingRulesOf({
      ...blankProfileForm('CHF'),
      strategy: 'CUSTOM_STEP',
      step_value: 0.25,
    });

    expect(rules).toMatchObject({
      strategy: 'CUSTOM_STEP',
      step_value: 0.25,
      direction: 'NEAREST',
      price_tiers: [],
    });
    expect(previewPayloadOf(47.83, 'rp-1', rules)).toEqual({
      amount: 47.83,
      rounding_profile_id: 'rp-1',
    });
    expect(previewPayloadOf(47.83, null, rules)).toEqual({ amount: 47.83, ...rules });
    expect(previewPayloadOf(47.83, null, null)).toBeNull();
    expect(canPreviewRounding(0)).toBe(true);
    expect(canPreviewRounding(null)).toBe(false);
    expect(canPreviewRounding(-1)).toBe(false);
  });
});

describe('margin guard helpers', () => {
  it('indexes the evaluation by the id of the lines and counts the blocking alerts', () => {
    const document = blockedDocument();

    expect([...marginByLine(document).keys()]).toEqual(['l-1', 'l-2']);
    expect(marginByLine(null).size).toBe(0);
    expect(isBlocked(document)).toBe(true);
    expect(isBlocked({ blocking_alerts: 0 })).toBe(false);
    expect(isBlocked(null)).toBe(false);
  });

  it('keeps a breached line blocked until a manager unlocked it', () => {
    expect(isLineBlocked(marginLine({ margin_status: 'BREACHED', alert_status: 'BLOCKED' }))).toBe(
      true,
    );
    expect(
      isLineBlocked(marginLine({ margin_status: 'BREACHED', alert_status: 'APPROVED_OVERRIDE' })),
    ).toBe(false);
    expect(isLineBlocked(marginLine({ margin_status: 'OK' }))).toBe(false);
    expect(isLineBlocked(marginLine({ margin_status: 'UNAVAILABLE' }))).toBe(false);
  });

  it('shows the conversion only for a cost in another currency with a spot rate', () => {
    expect(hasConversion(marginLine())).toBe(true);
    expect(hasConversion(marginLine({ purchase_currency: 'CHF' }))).toBe(false);
    expect(hasConversion(marginLine({ spot_fx_rate: null }))).toBe(false);
  });

  it('checks the length of the reason of an unlock', () => {
    expect(reasonValid('too short', 10)).toBe(false);
    expect(reasonValid('  strategic customer  ', 10)).toBe(true);
    expect(reasonValid('  short   ', 10)).toBe(false);
  });

  it('changes the refresh key of a document when a price, a quantity or the status changes', () => {
    const line = { id: 'l-1', quantity: '2', unit_price: '10.00', discount_percentage: null };
    const base = documentRefreshKey({ status: 'draft', total_gross: '20.00', items: [line] });

    expect(documentRefreshKey({ status: 'draft', total_gross: '20.00', items: [line] })).toBe(base);
    expect(
      documentRefreshKey({
        status: 'draft',
        total_gross: '20.00',
        items: [{ ...line, unit_price: '9.00' }],
      }),
    ).not.toBe(base);
    expect(documentRefreshKey({ status: 'sent', total_gross: '20.00', items: [line] })).not.toBe(
      base,
    );
    expect(documentRefreshKey({})).toBe('||');
  });

  it('passes the context of the refusal to the translation of its code', () => {
    const spy = vi.fn(translate);
    errorText(
      { ok: false, code: 'override_reason_required', message: null, context: { min: 10 } },
      spy,
    );
    expect(spy).toHaveBeenCalledWith('FXP.ERR.override_reason_required', { min: 10 });
  });
});
