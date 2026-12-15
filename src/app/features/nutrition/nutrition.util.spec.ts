import { HttpErrorResponse } from '@angular/common/http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NuMealPlan,
  NuMealPlanItem,
  NuMeasurement,
  NuPackage,
  NuRecord,
  NuShoppingItem,
  NuTrendPoint,
} from '@core';
import {
  adherenceColor,
  aggregateItems,
  attempt,
  billingPayloadOf,
  blankBillingForm,
  blankMeasurementForm,
  blankPackageForm,
  blankPlanForm,
  blankRecordForm,
  bmiColor,
  canBill,
  canPreviewMeasurement,
  canRecordTransmission,
  centsToAmount,
  consentGiven,
  copyDay,
  dateInputOf,
  dateTimeInputOf,
  daysUntil,
  downloadAs,
  draftOfFood,
  draftOfItem,
  errorKey,
  errorText,
  failureOf,
  feedbackOf,
  foodSlug,
  freeTextDraft,
  GLN_PATTERN,
  groupByDay,
  groupShopping,
  hydrationColor,
  isItalianBill,
  isSwissBill,
  itemPayloadOf,
  itemsOfCell,
  kcalVsTarget,
  levelDots,
  macroSplitOf,
  macroSplitSum,
  macroSplitValid,
  measurementPayloadOf,
  metricValue,
  NU_OK,
  NuItemDraft,
  numberOrNull,
  nutrientsOfFood,
  packageFormOf,
  packagePercent,
  packageStatusColor,
  packageUsable,
  planFormOf,
  planPayloadOf,
  planStatusColor,
  problemOf,
  recordFormOf,
  recordPayloadOf,
  recordStatusColor,
  rescaleItem,
  riskColor,
  round1,
  signed,
  sistemaTsOptedOut,
  slotsInUse,
  swissProfileComplete,
  syncState,
  targetStatus,
  todayIso,
  toNumber,
  transmissionColor,
  trendArrow,
  trendOption,
  visitsOfPackage,
  waterPercent,
  ZSR_PATTERN,
} from './nutrition.util';

const food = {
  id: 'f-1',
  name: 'Whole egg',
  label: 'Uovo intero',
  category: 'dairy_eggs' as const,
  kcal_per_100g: 143,
  proteins_per_100g: 12.6,
  carbs_per_100g: 0.7,
  fats_per_100g: 9.5,
  fiber_per_100g: 0,
  unit_grams: 60,
};

const item = (
  key: string,
  day: number,
  slot: NuItemDraft['meal_slot'],
  changes: Partial<NuItemDraft>,
): NuItemDraft => ({
  key,
  day_of_week: day,
  meal_slot: slot,
  food_reference_id: null,
  food_name: key,
  food_category: 'produce',
  quantity_grams: 100,
  kcal: 0,
  proteins_g: 0,
  carbs_g: 0,
  fats_g: 0,
  fiber_g: 0,
  preparation_notes: null,
  allowed_substitutions: [],
  ...changes,
});

const record = (changes: Partial<NuRecord> = {}): NuRecord => ({
  id: 'r-1',
  record_code: 'NP-0001',
  customer_id: null,
  patient_user_id: null,
  patient_name: 'Giulia Verdi',
  biological_sex: 'female',
  birth_date: '1990-04-02',
  age: 36,
  height_cm: 168,
  activity_level_pal: 1.55,
  clinical_notes: null,
  allergies_intolerances: ['nuts'],
  pathological_conditions: [],
  physiological_state: 'standard',
  target_weight_kg: 62,
  target_kcal: 1900,
  macro_split_target: { proteins_pct: 20, carbs_pct: 50, fats_pct: 30 },
  practitioner_category: 'biologist_nutritionist',
  professional_register_number: null,
  informed_consent_at: '2028-02-01T12:00:00+00:00',
  privacy_policy_version: 'v2',
  sistema_ts_opt_out: false,
  status: 'active',
  created_at: null,
  ...changes,
});

describe('outcomes of the writes', () => {
  it('reads the code, the localised message and the placeholders of a refusal', () => {
    const outcome = failureOf(
      new HttpErrorResponse({
        status: 422,
        error: {
          code: 'substitution_impossible',
          detail: 'Cannot replace',
          context: { food: 'Tofu', skip: null },
        },
      }),
    );

    expect(outcome).toEqual({
      ok: false,
      code: 'substitution_impossible',
      message: 'Cannot replace',
      context: { food: 'Tofu' },
    });
  });

  it('falls back to the first field error when the problem has no text', () => {
    const outcome = failureOf(
      new HttpErrorResponse({
        status: 422,
        error: { errors: { weight_kg: ['The weight is required.'] } },
      }),
    );

    expect(outcome.message).toBe('The weight is required.');
    expect(outcome.code).toBeNull();
  });

  it('turns a throwing write into an outcome', async () => {
    expect(await attempt(() => Promise.resolve())).toEqual(NU_OK);
    const outcome = await attempt(() =>
      Promise.reject(new HttpErrorResponse({ status: 422, error: { code: 'package_exhausted' } })),
    );
    expect(outcome.code).toBe('package_exhausted');
  });

  it('shows the dictionary text of the code, then the API message, then the generic text', () => {
    const dictionary: Record<string, string> = {
      'NUTRITION.ERR.package_exhausted': 'No visits left',
      'NUTRITION.ERR.substitution_impossible': 'Cannot use {food}',
      'NUTRITION.FEEDBACK.unknown': 'Failed',
    };
    const translate = (key: string, params?: Record<string, string | number>): string =>
      (dictionary[key] ?? key).replace('{food}', `${params?.['food'] ?? ''}`);

    expect(
      errorText({ ok: false, code: 'package_exhausted', message: 'api', context: {} }, translate),
    ).toBe('No visits left');
    expect(
      errorText(
        { ok: false, code: 'substitution_impossible', message: null, context: { food: 'Tofu' } },
        translate,
      ),
    ).toBe('Cannot use Tofu');
    expect(
      errorText(
        { ok: false, code: 'unknown_code', message: 'From the API', context: {} },
        translate,
      ),
    ).toBe('From the API');
    expect(errorText({ ok: false, code: null, message: null, context: {} }, translate)).toBe(
      'Failed',
    );
  });
});

describe('dates and numbers', () => {
  it('counts the days to a date, negative when it is past', () => {
    expect(daysUntil('2028-03-10', '2028-03-01')).toBe(9);
    expect(daysUntil('2028-02-27', '2028-03-01')).toBe(-3);
    expect(daysUntil(null)).toBeNull();
  });

  it('keeps the date of an ISO timestamp and rounds to one decimal', () => {
    expect(dateInputOf('2028-03-01T10:00:00+00:00')).toBe('2028-03-01');
    expect(dateInputOf(null)).toBe('');
    expect(round1(2.345)).toBe(2.3);
  });

  it('formats a change with its sign and direction', () => {
    expect(signed(1.234, 1)).toBe('+1.2');
    expect(signed(-0.46, 1)).toBe('-0.5');
    expect(signed(0)).toBe('0');
    expect(signed(null)).toBe('—');
    expect(trendArrow(2)).toBe('up');
    expect(trendArrow(-2)).toBe('down');
    expect(trendArrow(0)).toBe('flat');
    expect(trendArrow(null)).toBe('flat');
  });

  it('converts cents to an amount and reads the slug of a food name', () => {
    expect(centsToAmount(12345)).toBe(123.45);
    expect(centsToAmount(null)).toBe(0);
    expect(foodSlug('Greek yogurt, fat free')).toBe('greek_yogurt_fat_free');
  });

  it('reads a metric of a visit and ignores what is not a number', () => {
    expect(metricValue({ bmi: 21.4, note: 'x' }, 'bmi')).toBe(21.4);
    expect(metricValue({ note: 'x' }, 'note')).toBeNull();
    expect(metricValue(null, 'bmi')).toBeNull();
  });
});

describe('patient record form', () => {
  it('requires the macro split to add up to 100 percent with half a point of rounding', () => {
    expect(macroSplitSum({ proteins_pct: null, carbs_pct: null, fats_pct: null })).toBeNull();
    expect(macroSplitValid({ proteins_pct: null, carbs_pct: null, fats_pct: null })).toBe(true);
    expect(macroSplitValid({ proteins_pct: 20, carbs_pct: 50, fats_pct: 30 })).toBe(true);
    expect(macroSplitValid({ proteins_pct: 20, carbs_pct: 50, fats_pct: 30.4 })).toBe(true);
    expect(macroSplitValid({ proteins_pct: 20, carbs_pct: 50, fats_pct: 25 })).toBe(false);
  });

  it('builds the payload of a new record and of a change from the form', () => {
    const form = {
      ...blankRecordForm(),
      patient_name: ' Giulia Verdi ',
      birth_date: '1990-04-02',
      height_cm: 168,
      proteins_pct: 20,
      carbs_pct: 50,
      fats_pct: 30,
      record_code: '',
      informed_consent_at: '2028-02-01T12:00',
    };
    const created = recordPayloadOf(form, true);
    const changed = recordPayloadOf({ ...form, status: 'paused' }, false);

    expect(created.patient_name).toBe('Giulia Verdi');
    expect(created.record_code).toBeNull();
    expect(created.macro_split_target).toEqual({ proteins_pct: 20, carbs_pct: 50, fats_pct: 30 });
    expect(created.informed_consent_at).toMatch(/^2028-02-01T/);
    expect(created).not.toHaveProperty('status');
    expect(changed.status).toBe('paused');
    expect(changed).not.toHaveProperty('record_code');
  });

  it('round trips a record through the form', () => {
    const form = recordFormOf(record());

    expect(form.birth_date).toBe('1990-04-02');
    expect(form.proteins_pct).toBe(20);
    expect(form.allergies_intolerances).toEqual(['nuts']);
    expect(form.informed_consent_at).toMatch(/^2028-02-01T/);
  });
});

describe('measurement form', () => {
  it('needs a plausible weight to ask for the live calculation', () => {
    const form = blankMeasurementForm(168, new Date('2028-03-01T12:00:00'));
    expect(canPreviewMeasurement(form)).toBe(false);

    form.numbers.weight_kg = 70;
    expect(canPreviewMeasurement(form)).toBe(true);

    form.numbers.weight_kg = 5;
    expect(canPreviewMeasurement(form)).toBe(false);
  });

  it('leaves blank fields out of the payload and keeps the skinfold sites that were measured', () => {
    const form = blankMeasurementForm(168, new Date('2028-03-01T12:00:00'));
    form.numbers.weight_kg = 70.5;
    form.numbers.waist_cm = 80;
    form.skinfolds.triceps = 12;
    form.skinfolds.thigh = 18;
    form.care_package_id = 'p-1';
    form.next_visit_date = '2028-04-01';
    form.practitioner_notes = ' ok ';

    const payload = measurementPayloadOf(form);

    expect(payload.weight_kg).toBe(70.5);
    expect(payload.waist_cm).toBe(80);
    expect(payload.height_cm).toBe(168);
    expect(payload.frequency_khz).toBe(50);
    expect(payload).not.toHaveProperty('hip_cm');
    expect(payload.skinfolds).toEqual({ triceps: 12, thigh: 18 });
    expect(payload.care_package_id).toBe('p-1');
    expect(payload.next_visit_date).toBe('2028-04-01');
    expect(payload.practitioner_notes).toBe('ok');
    expect(payload.measured_at).toMatch(/^2028-03-01T/);
  });

  it('omits the skinfolds when none was measured', () => {
    const form = blankMeasurementForm();
    form.numbers.weight_kg = 60;

    expect(measurementPayloadOf(form)).not.toHaveProperty('skinfolds');
  });
});

describe('meal plan aggregation', () => {
  it('computes the nutrients of a quantity of a reference food', () => {
    expect(nutrientsOfFood(food, 120)).toEqual({
      kcal: 171.6,
      proteins_g: 15.1,
      carbs_g: 0.8,
      fats_g: 11.4,
      fiber_g: 0,
    });
    expect(draftOfFood(food, 60, 2, 'breakfast')).toMatchObject({
      food_name: 'Uovo intero',
      food_reference_id: 'f-1',
      day_of_week: 2,
      meal_slot: 'breakfast',
      kcal: 85.8,
    });
  });

  it('sums the items per slot, per day and per week with the daily average over the days that have items', () => {
    const items = [
      item('a', 1, 'breakfast', { kcal: 300, proteins_g: 10, carbs_g: 40, fats_g: 8 }),
      item('b', 1, 'breakfast', { kcal: 100, proteins_g: 5, carbs_g: 10, fats_g: 2 }),
      item('c', 1, 'lunch', { kcal: 600, proteins_g: 30, carbs_g: 70, fats_g: 20 }),
      item('d', 3, 'dinner', { kcal: 500, proteins_g: 25, carbs_g: 50, fats_g: 18 }),
    ];

    const aggregate = aggregateItems(items);

    expect(aggregate.daysWithItems).toBe(2);
    expect(aggregate.days[1].slots.breakfast?.kcal).toBe(400);
    expect(aggregate.days[1].totals.kcal).toBe(1000);
    expect(aggregate.days[3].totals.kcal).toBe(500);
    expect(aggregate.weekly.kcal).toBe(1500);
    expect(aggregate.dailyAverage.kcal).toBe(750);
    expect(aggregate.weekly.proteins_g).toBe(70);
  });

  it('answers zeros for an empty plan', () => {
    const aggregate = aggregateItems([]);

    expect(aggregate.daysWithItems).toBe(0);
    expect(aggregate.weekly.kcal).toBe(0);
    expect(aggregate.dailyAverage.kcal).toBe(0);
    expect(macroSplitOf(aggregate.weekly)).toEqual({ proteins_pct: 0, carbs_pct: 0, fats_pct: 0 });
  });

  it('computes the energy distribution with 4, 4 and 9 kcal per gram', () => {
    const split = macroSplitOf({ proteins_g: 100, carbs_g: 250, fats_g: 66.7 });

    expect(split.proteins_pct + split.carbs_pct + split.fats_pct).toBeCloseTo(100, 0);
    expect(split.carbs_pct).toBeGreaterThan(split.proteins_pct);
  });

  it('compares the energy with the target and picks the status of the bar', () => {
    expect(kcalVsTarget(950, 1900)).toBe(50);
    expect(kcalVsTarget(950, null)).toBeNull();
    expect(targetStatus(null)).toBe('normal');
    expect(targetStatus(100)).toBe('success');
    expect(targetStatus(130)).toBe('exception');
    expect(targetStatus(60)).toBe('normal');
  });

  it('rescales the nutrients and the substitutions with the quantity', () => {
    const base = item('x', 1, 'lunch', {
      kcal: 200,
      proteins_g: 10,
      carbs_g: 20,
      fats_g: 5,
      quantity_grams: 100,
    });
    base.allowed_substitutions = [{ food_name: 'Tofu', grams: 80, basis: 'kcal', factor: 0.8 }];

    const doubled = rescaleItem(base, 200);

    expect(doubled.quantity_grams).toBe(200);
    expect(doubled.kcal).toBe(400);
    expect(doubled.proteins_g).toBe(20);
    expect(doubled.allowed_substitutions[0].grams).toBe(160);
  });

  it('copies the items of a day onto other days with new keys', () => {
    const items = [item('a', 1, 'breakfast', { kcal: 100 }), item('b', 2, 'lunch', { kcal: 200 })];

    const copied = copyDay(items, 1, [2, 3]);

    expect(itemsOfCell(copied, 2, 'breakfast')).toHaveLength(1);
    expect(itemsOfCell(copied, 3, 'breakfast')).toHaveLength(1);
    expect(itemsOfCell(copied, 2, 'lunch')).toHaveLength(0);
    expect(new Set(copied.map((entry) => entry.key)).size).toBe(copied.length);
    expect(itemsOfCell(copied, 1, 'breakfast')).toHaveLength(1);
  });

  it('builds the payload of an item and of a plan with the macro targets', () => {
    const draft = freeTextDraft(
      ' Protein bar ',
      'beverages_other',
      50,
      { kcal: 200 },
      4,
      'afternoon_snack',
    );
    const payload = itemPayloadOf(draft);

    expect(payload).toMatchObject({
      food_name: 'Protein bar',
      food_reference_id: null,
      kcal: 200,
      day_of_week: 4,
    });

    const plan = planPayloadOf({ ...blankPlanForm(record(), '2028-03-06'), title: ' Week 1 ' }, [
      draft,
    ]);
    expect(plan.title).toBe('Week 1');
    expect(plan.daily_kcal_target).toBe(1900);
    expect(plan.macros_target).toEqual({ proteins_pct: 20, carbs_pct: 50, fats_pct: 30 });
    expect(plan.end_date).toBeNull();
    expect(plan.items).toHaveLength(1);
    expect(planPayloadOf(blankPlanForm(null)).items).toBeUndefined();
  });

  it('tells when the patient app is behind the plan', () => {
    expect(syncState({ published_to_app_at: null, out_of_sync: false, status: 'draft' })).toBe(
      'never',
    );
    expect(
      syncState({ published_to_app_at: '2028-03-01', out_of_sync: false, status: 'published' }),
    ).toBe('synced');
    expect(
      syncState({ published_to_app_at: '2028-03-01', out_of_sync: true, status: 'published' }),
    ).toBe('outdated');
    expect(
      syncState({ published_to_app_at: '2028-03-01', out_of_sync: false, status: 'archived' }),
    ).toBe('outdated');
  });

  it('groups the shopping list by food category', () => {
    const lines: NuShoppingItem[] = [
      { food_name: 'Apple', category: 'produce', grams: 300, units: 2, checked: false },
      {
        food_name: 'Salmon',
        category: 'protein_meat_fish',
        grams: 200,
        units: null,
        checked: true,
      },
      { food_name: 'Carrot', category: 'produce', grams: 200, units: 3, checked: false },
    ];

    const groups = groupShopping(lines);

    expect(groups.map((group) => group.category)).toEqual(['produce', 'protein_meat_fish']);
    expect(groups[0].items.map((line) => line.food_name)).toEqual(['Apple', 'Carrot']);
  });
});

describe('diary helpers', () => {
  it('shows the water as a share of the target capped at 100', () => {
    expect(waterPercent(1000, 2000)).toBe(50);
    expect(waterPercent(3000, 2000)).toBe(100);
    expect(waterPercent(1000, null)).toBeNull();
  });

  it('fills the dots of a one to five level', () => {
    expect(levelDots(3)).toEqual([true, true, true, false, false]);
    expect(levelDots(null)).toEqual([false, false, false, false, false]);
  });

  it('groups the entries by day keeping the order of the input', () => {
    const days = groupByDay([
      { logged_at: '2028-03-02T19:00:00+00:00', id: 'c' },
      { logged_at: '2028-03-02T08:00:00+00:00', id: 'b' },
      { logged_at: '2028-03-01T12:00:00+00:00', id: 'a' },
    ]);

    expect(days.map((day) => day.date)).toEqual(['2028-03-02', '2028-03-01']);
    expect(days[0].entries.map((entry) => entry.id)).toEqual(['c', 'b']);
  });
});

describe('care packages', () => {
  const pack = (changes: Partial<NuPackage> = {}): NuPackage => ({
    id: 'p-1',
    nutrition_record_id: 'r-1',
    name: 'Start',
    follow_up_visits_included: 3,
    total_visits_count: 4,
    used_visits_count: 1,
    remaining_visits_count: 3,
    total_price: 300,
    currency: 'EUR',
    validity_expires_at: null,
    follow_up_interval_days: 30,
    next_recommended_visit_date: null,
    reminder_channel: 'email',
    reminder_days_before: 2,
    last_reminder_sent_at: null,
    status: 'active',
    created_at: null,
    ...changes,
  });

  it('shows how much of a package was used', () => {
    expect(packagePercent(pack())).toBe(25);
    expect(packagePercent(pack({ used_visits_count: 4 }))).toBe(100);
    expect(packagePercent(pack({ total_visits_count: 0 }))).toBe(0);
  });

  it('lists the visits linked to a package newest first', () => {
    const visit = (id: string, at: string, packageId: string | null) =>
      ({ id, measured_at: at, care_package_id: packageId }) as NuMeasurement;

    const visits = visitsOfPackage(
      [
        visit('a', '2028-01-10T10:00:00Z', 'p-1'),
        visit('b', '2028-02-10T10:00:00Z', 'p-1'),
        visit('c', '2028-02-11T10:00:00Z', null),
      ],
      'p-1',
    );

    expect(visits.map((entry) => entry.id)).toEqual(['b', 'a']);
  });
});

describe('billing', () => {
  it('needs lines or a package in Italy and services in Switzerland', () => {
    const empty = blankBillingForm();
    expect(canBill(empty, 'IT')).toBe(false);
    expect(canBill({ ...empty, care_package_id: 'p-1' }, 'IT')).toBe(true);
    expect(canBill({ ...empty, lines: [{ description: 'Visit', amount: 80 }] }, 'IT')).toBe(true);
    expect(canBill({ ...empty, lines: [{ description: '', amount: 80 }] }, 'IT')).toBe(false);
    expect(canBill(empty, 'CH')).toBe(false);
    expect(
      canBill({ ...empty, services: [{ code: '590.10', units: 12, quantity: 1 }] }, 'CH'),
    ).toBe(true);
  });

  it('builds the Italian and the Swiss payloads', () => {
    const italian = billingPayloadOf(
      {
        ...blankBillingForm('p-1'),
        service_kind: 'wellness',
        lines: [{ description: ' Visit ', amount: 80 }],
      },
      'IT',
    );
    expect(italian).toEqual({
      care_package_id: 'p-1',
      service_kind: 'wellness',
      payment_traceable: true,
      lines: [{ description: 'Visit', amount: 80 }],
    });

    const packageOnly = billingPayloadOf(blankBillingForm('p-1'), 'IT');
    expect(packageOnly).not.toHaveProperty('lines');

    const swiss = billingPayloadOf(
      { ...blankBillingForm(), services: [{ code: '590.20', units: 6, quantity: 2 }] },
      'CH',
    );
    expect(swiss.services).toEqual([{ code: '590.20', units: 6, quantity: 2 }]);
    expect(swiss).not.toHaveProperty('service_kind');
  });

  it('records the transmission outcome of a pending or rejected document only', () => {
    expect(canRecordTransmission({ transmission_status: 'pending' })).toBe(true);
    expect(canRecordTransmission({ transmission_status: 'rejected' })).toBe(true);
    expect(canRecordTransmission({ transmission_status: 'transmitted' })).toBe(false);
    expect(canRecordTransmission({ transmission_status: 'opposed' })).toBe(false);
  });
});

describe('trend charts', () => {
  const point = (date: string, weight: number | null, bmi: number | null): NuTrendPoint =>
    ({
      id: date,
      measured_at: `${date}T09:00:00+00:00`,
      visit_type: 'follow_up',
      weight_kg: weight,
      bmi,
    }) as NuTrendPoint;

  it('draws one line per series on its own axis with gaps for missing values', () => {
    const option = trendOption(
      [point('2028-01-10', 80, 27), point('2028-02-10', null, 26.5)],
      [
        { key: 'weight_kg', name: 'Weight' },
        { key: 'bmi', name: 'BMI', secondary: true },
      ],
      { primary: 'kg', secondary: 'BMI' },
    ) as {
      xAxis: { data: string[] };
      yAxis: unknown[];
      series: { name: string; yAxisIndex: number; data: (number | null)[] }[];
    };

    expect(option.xAxis.data).toEqual(['2028-01-10', '2028-02-10']);
    expect(option.yAxis).toHaveLength(2);
    expect(option.series.map((series) => series.yAxisIndex)).toEqual([0, 1]);
    expect(option.series[0].data).toEqual([80, null]);
  });

  it('uses a single axis when no series is secondary', () => {
    const option = trendOption(
      [point('2028-01-10', 80, 27)],
      [{ key: 'weight_kg', name: 'Weight' }],
    ) as {
      yAxis: unknown[];
    };

    expect(option.yAxis).toHaveLength(1);
  });
});

describe('colours, helpers, and extra branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds feedback, error keys, and handles non-HTTP errors', () => {
    expect(problemOf(new Error('x'))).toBeNull();
    expect(problemOf(new HttpErrorResponse({ status: 500, error: null }))).toBeNull();
    expect(feedbackOf(NU_OK, 'NUTRITION.SAVED')).toEqual({
      type: 'success',
      key: 'NUTRITION.SAVED',
      outcome: NU_OK,
    });
    expect(errorKey('bad')).toBe('NUTRITION.ERR.bad');
    expect(errorKey(null)).toBe('NUTRITION.FEEDBACK.unknown');
    expect(
      failureOf(new HttpErrorResponse({ status: 400, error: { message: 'Api msg' } })).message,
    ).toBe('Api msg');
  });

  it('parses numbers, dates, and triggers file downloads', () => {
    expect(toNumber(12.5)).toBe(12.5);
    expect(toNumber('abc')).toBe(0);
    expect(numberOrNull(null)).toBeNull();
    expect(numberOrNull('')).toBeNull();
    expect(numberOrNull(42)).toBe(42);
    expect(numberOrNull('3.5')).toBe(3.5);
    expect(numberOrNull('bad')).toBeNull();

    expect(todayIso(new Date(2028, 0, 5))).toBe('2028-01-05');
    expect(dateTimeInputOf('')).toBe('');
    expect(dateTimeInputOf('not-a-date')).toBe('');
    expect(daysUntil('invalid', '2028-03-01')).toBeNull();

    const createUrl = vi.fn().mockReturnValue('blob:nu');
    const revokeUrl = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: createUrl, revokeObjectURL: revokeUrl });
    const click = vi.fn();
    const link = { href: '', download: '', click };
    vi.spyOn(document, 'createElement').mockReturnValue(link as unknown as HTMLElement);

    downloadAs('csv-data', 'export.csv', 'text/csv');
    expect(link.download).toBe('export.csv');
    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeUrl).toHaveBeenCalledWith('blob:nu');
  });

  it('maps status and risk values to tag colours', () => {
    expect(recordStatusColor('active')).toBe('green');
    expect(recordStatusColor('paused')).toBe('gold');
    expect(recordStatusColor('discharged')).toBe('blue');
    expect(recordStatusColor('archived' as never)).toBe('default');

    expect(planStatusColor('published')).toBe('green');
    expect(planStatusColor('draft')).toBe('gold');
    expect(planStatusColor('archived')).toBe('default');

    expect(packageStatusColor('active')).toBe('green');
    expect(packageStatusColor('completed')).toBe('blue');
    expect(packageStatusColor('expired')).toBe('red');
    expect(packageStatusColor('cancelled')).toBe('default');

    expect(adherenceColor('followed')).toBe('green');
    expect(adherenceColor('substituted')).toBe('cyan');
    expect(adherenceColor('off_plan')).toBe('red');
    expect(adherenceColor('missed' as never)).toBe('default');

    expect(riskColor('high')).toBe('red');
    expect(riskColor('moderate')).toBe('gold');
    expect(riskColor('low')).toBe('green');
    expect(riskColor(null)).toBe('default');

    expect(bmiColor('normal')).toBe('green');
    expect(bmiColor('underweight')).toBe('gold');
    expect(bmiColor('overweight')).toBe('gold');
    expect(bmiColor('obese_i')).toBe('red');
    expect(bmiColor('obese_ii')).toBe('red');
    expect(bmiColor('obese_iii')).toBe('red');
    expect(bmiColor(null)).toBe('default');

    expect(hydrationColor('balanced')).toBe('green');
    expect(hydrationColor('borderline')).toBe('gold');
    expect(hydrationColor('excess')).toBe('red');
    expect(hydrationColor('low')).toBe('red');
    expect(hydrationColor(null)).toBe('default');

    expect(transmissionColor('transmitted')).toBe('green');
    expect(transmissionColor('pending')).toBe('gold');
    expect(transmissionColor('rejected')).toBe('red');
    expect(transmissionColor('opposed')).toBe('purple');
    expect(transmissionColor('other' as never)).toBe('default');
  });

  it('handles consent, package forms, item drafts, plan forms, and Swiss billing', () => {
    expect(consentGiven({ informed_consent_at: '2028-01-01' })).toBe(true);
    expect(consentGiven({ informed_consent_at: null })).toBe(false);
    expect(sistemaTsOptedOut({ sistema_ts_opt_out: true })).toBe(true);

    const bareRecord = record({
      clinical_notes: null,
      macro_split_target: null,
      professional_register_number: null,
      informed_consent_at: null,
      privacy_policy_version: null,
    });
    const bareForm = recordFormOf(bareRecord);
    expect(bareForm.proteins_pct).toBeNull();
    expect(recordPayloadOf(bareForm, true).informed_consent_at).toBeNull();

    const pkgForm = blankPackageForm('CHF');
    expect(pkgForm.currency).toBe('CHF');
    const pkgItem = {
      name: 'Pack',
      follow_up_visits_included: 5,
      total_price: 400,
      currency: 'CHF',
      validity_expires_at: '2028-12-31T00:00:00Z',
      follow_up_interval_days: 14,
      reminder_channel: 'sms',
      reminder_days_before: 1,
      status: 'active',
    } as unknown as NuPackage;
    expect(packageFormOf(pkgItem).validity_expires_at).toBe('2028-12-31');
    expect(packageUsable({ status: 'active' })).toBe(true);
    expect(packageUsable({ status: 'expired' })).toBe(false);

    const storedDraft = draftOfItem({
      id: 'i1',
      day_of_week: 1,
      meal_slot: 'lunch',
      food_reference_id: 'f1',
      food_name: 'Pasta',
      food_category: 'grains_cereals',
      quantity_grams: '80',
      kcal: '280',
      proteins_g: '10',
      carbs_g: '55',
      fats_g: '1.5',
      fiber_g: '3',
      preparation_notes: 'Al dente',
      allowed_substitutions: [{ food_name: 'Rice', grams: null }],
    } as unknown as NuMealPlanItem);
    expect(storedDraft.quantity_grams).toBe(80);
    expect(rescaleItem(storedDraft, 0).quantity_grams).toBe(0);
    expect(rescaleItem(storedDraft, 160).allowed_substitutions[0].grams).toBeNull();
    expect(draftOfFood({ ...food, label: '' }, 50, 1, 'breakfast').food_name).toBe('Whole egg');
    expect(slotsInUse([storedDraft])).toEqual(['lunch']);

    const mappedPlan = planFormOf({
      title: 'P1',
      start_date: '2028-03-01',
      end_date: null,
      daily_kcal_target: 2000,
      macros_target: null,
      hydration_target_ml: 2500,
      daily_water_reminder_interval_min: 90,
    } as NuMealPlan);
    expect(mappedPlan.proteins_pct).toBeNull();

    expect(isItalianBill({ jurisdiction: 'IT' } as never)).toBe(true);
    expect(isSwissBill({ jurisdiction: 'CH' } as never)).toBe(true);
    expect(swissProfileComplete({ zsr_number: 'A123456', gln: '1234567890123' })).toBe(true);
    expect(swissProfileComplete({ zsr_number: null, gln: '1234567890123' })).toBe(false);
    expect(ZSR_PATTERN.test('A123456')).toBe(true);
    expect(GLN_PATTERN.test('1234567890123')).toBe(true);
  });
});
