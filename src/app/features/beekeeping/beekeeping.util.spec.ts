import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { BeHive } from '@core';
import {
  analysisPayloadOf,
  apiaryPayloadOf,
  areCoordinatesValid,
  batchPayloadOf,
  blankToNull,
  censusWindow,
  EMPTY_APIARY_FORM,
  EMPTY_HIVE_FORM,
  EMPTY_INSPECTION_FORM,
  emptyBatchForm,
  emptyIntakeForm,
  emptyJarringForm,
  emptyMovementForm,
  emptyTreatmentForm,
  errorKey,
  failureOf,
  hiveFormOf,
  hivePayloadOf,
  hmfStatus,
  inspectionFormFor,
  inspectionPayloadOf,
  isApiaryFormValid,
  isHiveFormValid,
  isInsideWithdrawal,
  isInspectionFormValid,
  isIntakeFormValid,
  isJarringFormValid,
  isLocked,
  isMovementFormValid,
  isNucleusType,
  isTreatmentFormValid,
  jarringFits,
  jarringWeightKg,
  moistureStatus,
  movementPayloadOf,
  previewAlerts,
  queenColorForYear,
  regimesOf,
  remainingKg,
  selectableYears,
  stepValue,
  taxProfilePayloadOf,
  todayParam,
  toNumber,
  treatmentPayloadOf,
  withdrawalEnd,
  yieldPerHive,
} from './beekeeping.util';

const hive = (overrides: Partial<BeHive> = {}): BeHive => ({
  id: 'h-1',
  apiary_id: 'a-1',
  code: 'H-1',
  qr_token: 'tok',
  hive_type: 'dadant_blatt',
  origin: 'split',
  status: 'active',
  is_nucleus: false,
  queen_year: 2025,
  queen_marking_color: 'blue',
  queen_clipped: false,
  queen_genetic_line: null,
  queen_breeder: null,
  queen_pedigree_ref: null,
  queen_status: 'present_laying',
  brood_frames: 6,
  store_frames: 4,
  supers_count: 1,
  strength_score: 4,
  temperament: null,
  installed_on: null,
  notes: null,
  withdrawal_lock: null,
  alerts: [],
  ...overrides,
});

describe('queen marking', () => {
  it('colours the queen by the last digit of the year', () => {
    expect([2021, 2026].map(queenColorForYear)).toEqual(['white', 'white']);
    expect([2022, 2027].map(queenColorForYear)).toEqual(['yellow', 'yellow']);
    expect([2023, 2028].map(queenColorForYear)).toEqual(['red', 'red']);
    expect([2024, 2029].map(queenColorForYear)).toEqual(['green', 'green']);
    expect([2025, 2030].map(queenColorForYear)).toEqual(['blue', 'blue']);
  });
});

describe('errors', () => {
  it('builds the translation key of an API code and falls back to generic', () => {
    expect(errorKey('supers_blocked_by_withdrawal')).toBe(
      'beekeeping.error.supers_blocked_by_withdrawal',
    );
    expect(errorKey(null)).toBe('beekeeping.error.generic');
  });

  it('reads the code, the field errors and the context of a problem', async () => {
    const outcome = await failureOf(
      new HttpErrorResponse({
        status: 422,
        error: {
          code: 'harvest_blocked_by_withdrawal',
          detail: 'Blocked',
          errors: { harvested_on: ['Invalid'] },
          context: { until: '2026-07-10', hives: 'H-1' },
        },
      }),
    );

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('beekeeping.error.harvest_blocked_by_withdrawal');
    expect(outcome.detail).toBe('Invalid');
    expect(outcome.context['until']).toBe('2026-07-10');
  });

  it('answers a generic failure for an error that is not a problem', async () => {
    expect((await failureOf(new Error('x'))).errorKey).toBe('beekeeping.error.generic');
  });
});

describe('numbers and dates', () => {
  it('reads decimal strings and blanks', () => {
    expect(toNumber('12.50')).toBe(12.5);
    expect(toNumber('')).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(blankToNull('  ')).toBeNull();
    expect(blankToNull(' a ')).toBe('a');
  });

  it('formats a local date and lists the selectable years', () => {
    expect(todayParam(new Date(2026, 5, 5))).toBe('2026-06-05');
    expect(selectableYears(new Date(2026, 0, 1))).toEqual([2026, 2025, 2024, 2023, 2022]);
  });

  it('computes the end of a withdrawal and whether a date is inside it', () => {
    expect(withdrawalEnd('2026-06-10', 30)).toBe('2026-07-10');
    expect(withdrawalEnd('2026-12-20', 30)).toBe('2027-01-19');
    expect(isInsideWithdrawal('2026-06-09', '2026-06-10', '2026-07-10')).toBe(false);
    expect(isInsideWithdrawal('2026-06-10', '2026-06-10', '2026-07-10')).toBe(true);
    expect(isInsideWithdrawal('2026-07-09', '2026-06-10', '2026-07-10')).toBe(true);
    expect(isInsideWithdrawal('2026-07-10', '2026-06-10', '2026-07-10')).toBe(false);
  });

  it('gives the census window of a country', () => {
    expect(censusWindow(2026, { start: '11-01', end: '12-31' })).toEqual({
      start: '2026-11-01',
      end: '2026-12-31',
    });
    expect(censusWindow(2026, undefined).start).toBe('2026-11-01');
  });
});

describe('apiary form', () => {
  it('needs a code, a name, both coordinates or none and a radius between 100 m and 10 km', () => {
    expect(isApiaryFormValid(EMPTY_APIARY_FORM)).toBe(false);
    const valid = { ...EMPTY_APIARY_FORM, code: 'A', name: 'Prato' };
    expect(isApiaryFormValid(valid)).toBe(true);
    expect(isApiaryFormValid({ ...valid, latitude: 45 })).toBe(false);
    expect(isApiaryFormValid({ ...valid, latitude: 45, longitude: 9 })).toBe(true);
    expect(isApiaryFormValid({ ...valid, foraging_radius_m: 50 })).toBe(false);
    expect(areCoordinatesValid(91, 0)).toBe(false);
    expect(areCoordinatesValid(null, null)).toBe(true);
  });

  it('trims the form and uppercases the province or canton', () => {
    const payload = apiaryPayloadOf({
      ...EMPTY_APIARY_form(),
      code: ' A1 ',
      name: ' Prato ',
      province_canton: 'bg',
      municipality: ' ',
    });
    expect(payload).toMatchObject({
      code: 'A1',
      name: 'Prato',
      province_canton: 'BG',
      municipality: null,
      foraging_radius_m: 3000,
    });
  });
});

function EMPTY_APIARY_form() {
  return { ...EMPTY_APIARY_FORM };
}

describe('hive form', () => {
  it('needs an apiary, a code and a strength between 1 and 5', () => {
    expect(isHiveFormValid(EMPTY_HIVE_FORM)).toBe(false);
    expect(isHiveFormValid({ ...EMPTY_HIVE_FORM, apiary_id: 'a', code: 'H' })).toBe(true);
    expect(
      isHiveFormValid({ ...EMPTY_HIVE_FORM, apiary_id: 'a', code: 'H', strength_score: 6 }),
    ).toBe(false);
    expect(
      isHiveFormValid({ ...EMPTY_HIVE_FORM, apiary_id: 'a', code: 'H', queen_year: 1999 }),
    ).toBe(false);
  });

  it('round trips a hive through the form', () => {
    const form = hiveFormOf(hive({ queen_breeder: 'Rossi' }));
    expect(form.queen_breeder).toBe('Rossi');
    expect(hivePayloadOf(form)).toMatchObject({
      code: 'H-1',
      apiary_id: 'a-1',
      queen_year: 2025,
      notes: null,
    });
  });

  it('knows nuclei and locked hives', () => {
    expect(isNucleusType('nucleus')).toBe(true);
    expect(isNucleusType('mating_nucleus')).toBe(true);
    expect(isNucleusType('langstroth')).toBe(false);
    expect(isLocked(hive())).toBe(false);
    expect(
      isLocked(
        hive({ withdrawal_lock: { until: '2026-07-10', product: 'amitraz', days_left: 5 } }),
      ),
    ).toBe(true);
  });
});

describe('inspection', () => {
  it('starts from the figures of the hive', () => {
    expect(inspectionFormFor(hive())).toMatchObject({
      brood_frames: 6,
      store_frames: 4,
      strength_score: 4,
      queen_seen: false,
    });
  });

  it('steps a counter inside its range', () => {
    expect(stepValue(0, -1)).toBe(0);
    expect(stepValue(39, 5)).toBe(40);
    expect(stepValue(12, 1, 0, 12)).toBe(12);
    expect(stepValue(3, 1, 1, 5)).toBe(4);
  });

  it('refuses more destroyed swarm cells than found and a feeding without its quantity', () => {
    expect(
      isInspectionFormValid({
        ...EMPTY_INSPECTION_FORM,
        swarm_cells_found: 1,
        swarm_cells_destroyed: 2,
      }),
    ).toBe(false);
    expect(isInspectionFormValid({ ...EMPTY_INSPECTION_FORM, feeding_type: 'syrup' })).toBe(false);
    expect(
      isInspectionFormValid({ ...EMPTY_INSPECTION_FORM, feeding_type: 'syrup', feeding_kg: 2 }),
    ).toBe(true);
  });

  it('previews the alerts the API would raise', () => {
    expect(
      previewAlerts({ ...EMPTY_INSPECTION_FORM, queen_seen: true, strength_score: 4 }, 1),
    ).toEqual([]);
    expect(
      previewAlerts(
        {
          ...EMPTY_INSPECTION_FORM,
          queen_seen: true,
          swarm_cells_found: 2,
          swarm_cells_destroyed: 1,
        },
        1,
      ),
    ).toEqual(['swarming_risk']);
    expect(
      previewAlerts({ ...EMPTY_INSPECTION_FORM, queen_seen: true, brood_frames: 9 }, 0),
    ).toEqual(['swarming_risk']);
    expect(
      previewAlerts(
        { ...EMPTY_INSPECTION_FORM, queen_seen: true, brood_frames: 9, supers_added: 1 },
        0,
      ),
    ).toEqual([]);
    expect(previewAlerts({ ...EMPTY_INSPECTION_FORM, strength_score: 2 }, 1)).toEqual([
      'queenless',
      'weak_colony',
    ]);
  });

  it('sends the feeding only with its type', () => {
    expect(inspectionPayloadOf({ ...EMPTY_INSPECTION_FORM, feeding_kg: 3 }).feeding_kg).toBeNull();
    expect(
      inspectionPayloadOf({ ...EMPTY_INSPECTION_FORM, feeding_type: 'candy', feeding_kg: 3 })
        .feeding_kg,
    ).toBe(3);
  });
});

describe('veterinary treatment', () => {
  const base = { ...emptyTreatmentForm(new Date(2026, 5, 15)), apiary_id: 'a-1' };

  it('needs an apiary, a date and the hives of a partial treatment', () => {
    expect(isTreatmentFormValid(emptyTreatmentForm())).toBe(false);
    expect(isTreatmentFormValid(base)).toBe(true);
    expect(isTreatmentFormValid({ ...base, whole_apiary: false })).toBe(false);
    expect(isTreatmentFormValid({ ...base, whole_apiary: false, hive_ids: ['h-1'] })).toBe(true);
    expect(isTreatmentFormValid({ ...base, withdrawal_days: -1 })).toBe(false);
  });

  it('sends the hives only for a partial treatment', () => {
    expect(treatmentPayloadOf({ ...base, hive_ids: ['h-1'] }).hive_ids).toEqual([]);
    expect(
      treatmentPayloadOf({ ...base, whole_apiary: false, hive_ids: ['h-1'] }).hive_ids,
    ).toEqual(['h-1']);
  });
});

describe('movements', () => {
  const base = { ...emptyMovementForm(new Date(2026, 3, 20)), origin_apiary_id: 'a-1' };

  it('needs a destination and the flora for nomadism', () => {
    expect(isMovementFormValid(base)).toBe(false);
    expect(
      isMovementFormValid({ ...base, destination_label: 'Valle', target_flora: 'acacia' }),
    ).toBe(true);
    expect(
      isMovementFormValid({ ...base, destination_apiary_id: 'a-1', target_flora: 'acacia' }),
    ).toBe(false);
    expect(
      isMovementFormValid({
        ...base,
        destination_label: 'Valle',
        target_flora: 'acacia',
        return_date: '2026-04-01',
      }),
    ).toBe(false);
  });

  it('needs the counterpart for a sale or a purchase', () => {
    expect(isMovementFormValid({ ...base, kind: 'sale' })).toBe(false);
    expect(isMovementFormValid({ ...base, kind: 'sale', counterpart: 'Verdi' })).toBe(true);
  });

  it('drops the fields of the other kind and uppercases the plate', () => {
    expect(
      movementPayloadOf({
        ...base,
        destination_label: 'Valle',
        target_flora: 'acacia',
        counterpart: 'x',
        vehicle_plate: 'ab123cd',
      }),
    ).toMatchObject({ counterpart: null, target_flora: 'acacia', vehicle_plate: 'AB123CD' });
    expect(
      movementPayloadOf({ ...base, kind: 'sale', counterpart: 'Verdi', target_flora: 'acacia' }),
    ).toMatchObject({ counterpart: 'Verdi', target_flora: null });
  });
});

describe('honey room', () => {
  it('needs the net weight of a super intake to stay within the gross weight', () => {
    const base = {
      ...emptyIntakeForm(new Date(2026, 4, 20)),
      apiary_id: 'a-1',
      botanical_origin: 'acacia' as const,
      gross_weight_kg: 50,
      net_weight_kg: 40,
    };
    expect(isIntakeFormValid(base)).toBe(true);
    expect(isIntakeFormValid({ ...base, net_weight_kg: 60 })).toBe(false);
    expect(isIntakeFormValid({ ...base, botanical_origin: null })).toBe(false);
  });

  it('builds the batch and the analysis payloads', () => {
    expect(
      batchPayloadOf({ ...emptyBatchForm(), intake_ids: ['i-1'], tank_code: ' ' }).tank_code,
    ).toBeNull();
    expect(
      analysisPayloadOf({
        tank_code: 'MAT-1',
        decanted_on: '',
        moisture_pct: 17.5,
        hmf_mg_kg: 12,
        organoleptic_notes: '',
      }),
    ).toMatchObject({ tank_code: 'MAT-1', decanted_on: null, moisture_pct: 17.5 });
  });

  it('grades the moisture against 18% and 20%, and the HMF against 30 and 40 mg/kg', () => {
    expect(moistureStatus(null)).toBe('unknown');
    expect(moistureStatus(18)).toBe('ok');
    expect(moistureStatus(18.1)).toBe('warning');
    expect(moistureStatus(20)).toBe('warning');
    expect(moistureStatus(20.1)).toBe('critical');
    expect(hmfStatus(29.9)).toBe('ok');
    expect(hmfStatus(30)).toBe('warning');
    expect(hmfStatus(40)).toBe('warning');
    expect(hmfStatus(40.1)).toBe('critical');
  });

  it('weighs a jarring run and checks it against what is left in the batch', () => {
    expect(jarringWeightKg(500, 40)).toBe(20);
    expect(jarringWeightKg(250, 3)).toBe(0.75);
    expect(remainingKg('60.00', 25.5)).toBe(34.5);
    expect(remainingKg('60.00', undefined)).toBe(60);
    expect(remainingKg('10.00', 15)).toBe(0);
    expect(jarringFits(20, 500, 40)).toBe(true);
    expect(jarringFits(20, 500, 41)).toBe(false);
    expect(jarringFits(20, 500, 0)).toBe(false);
    expect(yieldPerHive('100.00', 2)).toBe(50);
    expect(yieldPerHive('100.00', 0)).toBeNull();
  });

  it('needs the jar product when the stock is deducted from a warehouse', () => {
    const base = emptyJarringForm(new Date(2026, 5, 10));
    expect(isJarringFormValid(base)).toBe(true);
    expect(isJarringFormValid({ ...base, warehouse_id: 'w-1' })).toBe(false);
    expect(isJarringFormValid({ ...base, warehouse_id: 'w-1', jar_product_id: 'p-1' })).toBe(true);
  });
});

describe('agricultural tax', () => {
  it('offers the regimes of a country', () => {
    expect(regimesOf('IT')).toEqual(['special_agricultural', 'exemption', 'ordinary']);
    expect(regimesOf('CH')).toEqual(['standard']);
  });

  it('sends only the overrides that are filled', () => {
    expect(
      taxProfilePayloadOf({
        country: 'IT',
        regime: 'special_agricultural',
        annual_turnover: 5000,
        overrides: { honey: 9, beeswax: null },
      }).compensation_overrides,
    ).toEqual({ honey: 9 });
    expect(
      taxProfilePayloadOf({
        country: 'IT',
        regime: 'ordinary',
        annual_turnover: null,
        overrides: {},
      }).compensation_overrides,
    ).toBeNull();
  });
});
