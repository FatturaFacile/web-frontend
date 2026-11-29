import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  actionLabel,
  addDays,
  attempt,
  balanceStateColor,
  blankChecklist,
  blankToNull,
  canEvaluate,
  checklistCodes,
  checklistPayload,
  checklistProgress,
  cleanParams,
  complianceColor,
  complianceIcon,
  consumableUnitOf,
  contractStatusColor,
  daysBetween,
  defaultCampaignWindow,
  doseParams,
  failureOf,
  feedbackOf,
  formatAmount,
  formatQuantity,
  formatReading,
  gaugeArc,
  gaugePoint,
  invoiceChannelLabel,
  isAcceptablePhoto,
  isOutOfSpec,
  isValidPeriod,
  localToIso,
  lsiBands,
  lsiGaugePosition,
  lsiNeedleAngle,
  numberOrNull,
  parameterDefinition,
  parseVendorPayload,
  productName,
  PW_OK,
  PW_PHOTO_MAX_BYTES,
  PW_UNKNOWN_ERROR_KEY,
  readingRows,
  readingsPayload,
  seasonBounds,
  severityColor,
  shiftWeek,
  splitList,
  toLocalDateTime,
  weekStartOf,
  withoutNulls,
} from './pool-wellness.util';
import { dictionary, evaluation } from './pool-wellness.testing';

describe('pool wellness util', () => {
  describe('outcomes', () => {
    it('reads the code, the message and the context of a problem', () => {
      const error = new HttpErrorResponse({
        status: 422,
        error: { code: 'CONTRACT_OVERLAP', message: 'Overlap', context: { number: 'CT-1' } },
      });

      expect(failureOf(error)).toEqual({
        ok: false,
        code: 'CONTRACT_OVERLAP',
        message: 'Overlap',
        context: { number: 'CT-1' },
      });
    });

    it('falls back to the first field error and to an empty outcome', () => {
      const validation = new HttpErrorResponse({
        status: 422,
        error: { message: '', errors: { ph: ['The ph is required.'] } },
      });

      expect(failureOf(validation).message).toBe('The ph is required.');
      expect(failureOf(new Error('boom'))).toEqual({
        ok: false,
        code: null,
        message: null,
        context: {},
      });
    });

    it('turns a refusal into an outcome instead of throwing', async () => {
      expect(await attempt(() => Promise.resolve(1))).toEqual(PW_OK);

      const outcome = await attempt(() =>
        Promise.reject(new HttpErrorResponse({ status: 409, error: { code: 'X', message: 'No' } })),
      );
      expect(outcome.ok).toBe(false);
      expect(outcome.code).toBe('X');
    });

    it('translates a refusal by its code and a success by the given key', () => {
      const refusal = feedbackOf(
        { ok: false, code: 'NOT_FOUND', message: 'Missing', context: { id: null } },
        'POOL.UI.msg.entrySaved',
      );

      expect(refusal).toMatchObject({
        type: 'error',
        key: 'POOL.ERR.NOT_FOUND',
        text: 'Missing',
        params: { id: '' },
      });
      expect(feedbackOf(PW_OK, 'POOL.UI.msg.entrySaved')).toMatchObject({
        type: 'success',
        key: 'POOL.UI.msg.entrySaved',
      });
      expect(feedbackOf({ ok: false, code: null, message: null, context: {} }, 'x').key).toBe(
        PW_UNKNOWN_ERROR_KEY,
      );
    });

    it('never lets a null reach a translation placeholder', () => {
      expect(cleanParams({ a: 1, b: null, c: undefined, d: 'x' })).toEqual({
        a: 1,
        b: '',
        c: '',
        d: 'x',
      });
    });
  });

  describe('values and dates', () => {
    it('reads numbers and blanks', () => {
      expect(numberOrNull('')).toBeNull();
      expect(numberOrNull('7.4')).toBe(7.4);
      expect(numberOrNull(null)).toBeNull();
      expect(numberOrNull('abc')).toBeNull();
      expect(blankToNull('  ')).toBeNull();
      expect(blankToNull(' a ')).toBe('a');
      expect(withoutNulls({ a: 1, b: null, c: '', d: 'x' })).toEqual({ a: 1, d: 'x' });
    });

    it('moves dates and counts days', () => {
      expect(addDays('2028-02-28', 2)).toBe('2028-03-01');
      expect(daysBetween('2028-06-01', '2028-06-08')).toBe(7);
      expect(isValidPeriod('2028-01-01', '2028-01-31')).toBe(true);
      expect(isValidPeriod('2028-02-01', '2028-01-31')).toBe(false);
      expect(isValidPeriod('', '2028-01-31')).toBe(false);
    });

    it('finds the Monday of a week and moves between weeks', () => {
      expect(weekStartOf('2028-06-07')).toBe('2028-06-05');
      expect(weekStartOf('2028-06-11')).toBe('2028-06-05');
      expect(weekStartOf('2028-06-05')).toBe('2028-06-05');
      expect(shiftWeek('2028-06-05', 1)).toBe('2028-06-12');
      expect(shiftWeek('2028-06-05', -1)).toBe('2028-05-29');
    });

    it('builds the season and the default campaign window', () => {
      expect(seasonBounds(2028)).toEqual({ starts_on: '2028-01-01', ends_on: '2028-12-31' });
      expect(defaultCampaignWindow(new Date(2028, 2, 1))).toEqual({
        from: '2028-03-01',
        to: '2028-03-15',
      });
    });

    it('converts a datetime-local value', () => {
      expect(localToIso('')).toBeNull();
      expect(localToIso('not a date')).toBeNull();
      expect(localToIso('2028-06-01T08:00')).toBe(new Date('2028-06-01T08:00').toISOString());
      expect(toLocalDateTime(new Date(2028, 5, 1, 8, 5))).toBe('2028-06-01T08:05');
    });
  });

  describe('status colours', () => {
    it('keeps a colour for every status', () => {
      expect(complianceColor('COMPLIANT')).toBe('green');
      expect(complianceColor('WARNING')).toBe('orange');
      expect(complianceColor('NON_COMPLIANT_CRITICAL')).toBe('red');
      expect(complianceColor(null)).toBe('default');
      expect(severityColor('CRITICAL')).toBe('red');
      expect(severityColor('WARNING')).toBe('orange');
      expect(contractStatusColor('ACTIVE')).toBe('green');
      expect(balanceStateColor('BALANCED')).toBe('green');
      expect(balanceStateColor('CORROSIVE')).toBe('orange');
      expect(balanceStateColor(null)).toBe('default');
    });

    it('adds an icon so that the colour is never the only cue', () => {
      expect(complianceIcon('COMPLIANT')).toContain('circle-check');
      expect(complianceIcon('WARNING')).toContain('triangle-exclamation');
      expect(complianceIcon('NON_COMPLIANT_CRITICAL')).toContain('circle-xmark');
      expect(
        new Set(
          ['COMPLIANT', 'WARNING', 'NON_COMPLIANT_CRITICAL'].map((s) => complianceIcon(s as never)),
        ).size,
      ).toBe(3);
    });
  });

  describe('Langelier gauge', () => {
    it('maps the index to a position and clamps it to the scale', () => {
      expect(lsiGaugePosition(0)).toBe(50);
      expect(lsiGaugePosition(-2)).toBe(0);
      expect(lsiGaugePosition(2)).toBe(100);
      expect(lsiGaugePosition(-5)).toBe(0);
      expect(lsiGaugePosition(5)).toBe(100);
      expect(lsiGaugePosition(1)).toBe(75);
      expect(lsiGaugePosition(null)).toBeNull();
      expect(lsiGaugePosition(Number.NaN)).toBeNull();
    });

    it('turns the position into the angle of the needle', () => {
      expect(lsiNeedleAngle(0)).toBe(0);
      expect(lsiNeedleAngle(-2)).toBe(-90);
      expect(lsiNeedleAngle(2)).toBe(90);
      expect(lsiNeedleAngle(null)).toBeNull();
    });

    it('draws three bands that fill the gauge', () => {
      const bands = lsiBands();

      expect(bands.corrosive + bands.balanced + bands.scale).toBeCloseTo(100, 6);
      expect(bands.balanced).toBeCloseTo(15, 6);
    });

    it('computes the points and arcs of the half circle', () => {
      expect(gaugePoint(-90, 80)).toEqual({ x: 20, y: 100 });
      expect(gaugePoint(0, 80)).toEqual({ x: 100, y: 20 });
      expect(gaugePoint(90, 80)).toEqual({ x: 180, y: 100 });
      expect(gaugeArc(0, 100)).toBe('M 20 100 A 80 80 0 0 1 180 100');
    });
  });

  describe('readings and formatting', () => {
    it('drops the empty readings and never sends the combined chlorine', () => {
      expect(
        readingsPayload({
          ph: 7.4,
          free_chlorine_mg_l: null,
          tds_mg_l: undefined,
          salinity_g_l: 0,
        }),
      ).toEqual({ ph: 7.4, salinity_g_l: 0 });
      expect(readingsPayload({ ph: 7.4, combined_chlorine_mg_l: 0.3 } as never)).toEqual({
        ph: 7.4,
      });
    });

    it('needs the pH and a positive volume to evaluate', () => {
      expect(canEvaluate({ ph: 7.4 }, 50)).toBe(true);
      expect(canEvaluate({ ph: 7.4 }, null)).toBe(false);
      expect(canEvaluate({ ph: 7.4 }, 0)).toBe(false);
      expect(canEvaluate({ free_chlorine_mg_l: 1 }, 50)).toBe(false);
      expect(canEvaluate({ ph: null }, 50)).toBe(false);
    });

    it('formats readings and amounts', () => {
      expect(formatReading(7.4, 2, 'en')).toBe('7.40');
      expect(formatReading(null, 2)).toBe('—');
      expect(formatAmount(1.5, 2, 'en')).toBe('1.5');
      expect(formatAmount(2, 2, 'en')).toBe('2');
      expect(formatQuantity(0.35, 'kg', 'en')).toBe('0.35 kg');
    });

    it('finds the unit and the decimals of a parameter', () => {
      const parameters = dictionary().catalogs.parameters;

      expect(parameterDefinition(parameters, 'ph').decimals).toBe(2);
      expect(parameterDefinition([], 'ph')).toEqual({ key: 'ph', unit: '', decimals: 1 });
    });

    it('lists the readings that have a value in the order of the parameters', () => {
      const rows = readingRows(
        { free_chlorine_mg_l: 1, ph: 7.4, salinity_g_l: null },
        dictionary().catalogs.parameters,
      );

      expect(rows.map((row) => row.key)).toEqual(['ph', 'free_chlorine_mg_l']);
      expect(readingRows(null, dictionary().catalogs.parameters)).toEqual([]);
    });

    it('flags the parameters outside the limits', () => {
      expect(isOutOfSpec({ out_of_spec_parameters: ['ph'] }, 'ph')).toBe(true);
      expect(isOutOfSpec({ out_of_spec_parameters: ['ph'] }, 'tds_mg_l')).toBe(false);
    });
  });

  describe('dosing prescriptions', () => {
    const dose = evaluation().dosing[0];

    it('names the product of the ERP or the catalogue chemical', () => {
      const translate = (key: string) => `[${key}]`;

      expect(
        productName({ product_name: 'Acme pH-', chemical_code: 'PH_MINUS_GRANULES' }, translate),
      ).toBe('Acme pH-');
      expect(
        productName({ product_name: null, chemical_code: 'PH_MINUS_GRANULES' }, translate),
      ).toBe('[POOL.CHEM.PH_MINUS_GRANULES]');
      expect(productName({ product_name: null, chemical_code: null }, translate)).toBe('');
    });

    it('fills the placeholders with the human readable amount and the product', () => {
      expect(doseParams(dose, 'pH minus', 'en')).toEqual({
        amount: '0.35',
        unit: 'kg',
        product: 'pH minus',
        from: '7.9',
        to: '7.2',
        volume: '50',
        delta: '0.7',
      });
    });

    it('leaves no null in the placeholders of a fixed dose', () => {
      const fixed = {
        ...dose,
        params: { amount: 100, unit: 'ML', from: null, to: null, volume: 40, delta: null },
      };

      const params = doseParams(fixed, 'x', 'en');
      expect(params['from']).toBe('');
      expect(params['delta']).toBe('');
    });

    it('maps the unit of a chemical to the unit of a consumable', () => {
      expect(consumableUnitOf('G')).toBe('G');
      expect(consumableUnitOf('ML')).toBe('ML');
    });

    it('turns the placeholders of a corrective action text into ellipses', () => {
      expect(actionLabel('Lower the pH from {ph} to {target}')).toBe('Lower the pH from … to …');
    });
  });

  describe('checklists', () => {
    it('lists the steps of a visit type', () => {
      const checklists = dictionary().catalogs.checklists;

      expect(checklistCodes(checklists, 'OPENING')).toEqual([
        'COVER_REMOVAL',
        'FILTER_BACKWASH',
        'WATER_TESTING',
      ]);
      expect(checklistCodes(undefined, 'OPENING')).toEqual([]);
    });

    it('keeps what the visit stored for a step', () => {
      const items = blankChecklist(['A', 'B'], [{ code: 'B', done: true, note: 'ok' }]);

      expect(items).toEqual([
        { code: 'A', done: false, note: '' },
        { code: 'B', done: true, note: 'ok' },
      ]);
    });

    it('drops the empty notes and counts the progress', () => {
      const items = [
        { code: 'A', done: true, note: ' ' },
        { code: 'B', done: false, note: 'later' },
      ];

      expect(checklistPayload(items)).toEqual([
        { code: 'A', done: true },
        { code: 'B', done: false, note: 'later' },
      ]);
      expect(checklistProgress(items)).toEqual({ done: 1, total: 2, percent: 50 });
      expect(checklistProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
    });
  });

  describe('photos and imports', () => {
    it('accepts JPEG, PNG and WebP up to 3 MB', () => {
      expect(isAcceptablePhoto({ type: 'image/jpeg', size: 1000 })).toBe(true);
      expect(isAcceptablePhoto({ type: 'image/webp', size: PW_PHOTO_MAX_BYTES })).toBe(true);
      expect(isAcceptablePhoto({ type: 'image/png', size: PW_PHOTO_MAX_BYTES + 1 })).toBe(false);
      expect(isAcceptablePhoto({ type: 'image/gif', size: 10 })).toBe(false);
      expect(isAcceptablePhoto({ type: 'application/pdf', size: 10 })).toBe(false);
    });

    it('accepts only a JSON object as the vendor payload', () => {
      expect(parseVendorPayload('{"ph": 7.2}')).toEqual({ ph: 7.2 });
      expect(parseVendorPayload('[1,2]')).toBeNull();
      expect(parseVendorPayload('7')).toBeNull();
      expect(parseVendorPayload('{broken')).toBeNull();
      expect(parseVendorPayload('   ')).toBeNull();
    });

    it('names the legal invoicing formats the same in every language', () => {
      expect(invoiceChannelLabel('FATTURAPA')).toBe('FatturaPA');
      expect(invoiceChannelLabel('QR_BILL')).toBe('QR-Bill');
    });

    it('splits a typed list into distinct values', () => {
      expect(splitList('6900, 6901;6900\n6902')).toEqual(['6900', '6901', '6902']);
      expect(splitList('')).toEqual([]);
    });
  });
});
