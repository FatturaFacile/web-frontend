import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { SupMatrix, SupStrategySummary } from '@core';
import {
  allocationOf,
  allocationsOf,
  attempt,
  blankToNull,
  canRecalculate,
  deltaColor,
  discountChain,
  failureOf,
  feedbackOf,
  formatBytes,
  importProgress,
  isImportActive,
  offerOf,
  parseMaterialLines,
  strategiesOf,
  SUP_OK,
  SUP_UNKNOWN_ERROR_KEY,
  toNumber,
} from './supplier-catalog.util';

function summary(partial: Partial<SupStrategySummary>): SupStrategySummary {
  return partial as SupStrategySummary;
}

describe('supplier catalog util', () => {
  describe('failures', () => {
    it('reads the code and the localised detail of a problem response', () => {
      const error = new HttpErrorResponse({
        status: 422,
        error: { code: 'import_in_progress', detail: ' Import still running ' },
      });

      expect(failureOf(error)).toEqual({
        ok: false,
        code: 'import_in_progress',
        message: ' Import still running ',
      });
    });

    it('falls back to the message and then to the first field error', () => {
      expect(failureOf(new HttpErrorResponse({ error: { message: 'Refused' } })).message).toBe('Refused');
      expect(
        failureOf(new HttpErrorResponse({ error: { errors: { file: ['File too large'] } } })).message,
      ).toBe('File too large');
      expect(failureOf(new Error('network'))).toEqual({ ok: false, code: null, message: null });
    });

    it('turns a rejected write into an outcome instead of throwing', async () => {
      expect(await attempt(() => Promise.resolve())).toBe(SUP_OK);

      const outcome = await attempt(() =>
        Promise.reject(new HttpErrorResponse({ error: { code: 'x', detail: 'No' } })),
      );

      expect(outcome).toEqual({ ok: false, code: 'x', message: 'No' });
    });

    it('builds the feedback of an outcome', () => {
      expect(feedbackOf(SUP_OK, 'SUPCAT.UI.saved')).toEqual({
        type: 'success',
        key: 'SUPCAT.UI.saved',
        text: null,
      });
      expect(feedbackOf({ ok: false, code: null, message: 'No' }, 'SUPCAT.UI.saved')).toEqual({
        type: 'error',
        key: SUP_UNKNOWN_ERROR_KEY,
        text: 'No',
      });
    });
  });

  describe('values', () => {
    it('parses numbers and blanks', () => {
      expect(toNumber('12.5')).toBe(12.5);
      expect(toNumber(7)).toBe(7);
      expect(toNumber('abc')).toBe(0);
      expect(toNumber(null)).toBe(0);
      expect(blankToNull('  ')).toBeNull();
      expect(blankToNull(' EAN ')).toBe('EAN');
      expect(blankToNull(undefined)).toBeNull();
    });

    it('writes cascading discounts without the trailing zeros', () => {
      expect(discountChain([40, 10, 0])).toBe('40 + 10');
      expect(discountChain([12.5, 0, 0])).toBe('12.5');
      expect(discountChain([0, 0, 0])).toBe('');
      expect(discountChain([0, 5, 0])).toBe('0 + 5');
      expect(discountChain(null)).toBe('');
    });

    it('scales a file size to the right unit', () => {
      expect(formatBytes(512)).toEqual({ value: 512, unit: 'B' });
      expect(formatBytes(1536)).toEqual({ value: 1.5, unit: 'KB' });
      expect(formatBytes(5 * 1024 * 1024)).toEqual({ value: 5, unit: 'MB' });
      expect(formatBytes(3 * 1024 ** 3)).toEqual({ value: 3, unit: 'GB' });
    });
  });

  describe('imports', () => {
    it('tells the imports that are still running', () => {
      expect(isImportActive('pending')).toBe(true);
      expect(isImportActive('parsing')).toBe(true);
      expect(isImportActive('diff_analyzing')).toBe(true);
      expect(isImportActive('completed')).toBe(false);
      expect(isImportActive('failed')).toBe(false);
    });

    it('shows a finished import as complete and an unknown size as unknown', () => {
      expect(importProgress({ status: 'completed', progress_percent: null })).toBe(100);
      expect(importProgress({ status: 'parsing', progress_percent: 42 })).toBe(42);
      expect(importProgress({ status: 'parsing', progress_percent: null })).toBeNull();
    });
  });

  describe('price diff', () => {
    it('colours a price change against the threshold', () => {
      expect(deltaColor(8, 5)).toBe('error');
      expect(deltaColor(3, 5)).toBe('warning');
      expect(deltaColor(-4, 5)).toBe('success');
      expect(deltaColor(0, 5)).toBe('default');
    });

    it('offers the recalculation only for promoted rows that were not recalculated', () => {
      expect(canRecalculate({ is_promoted_product: true, recalculated_at: null })).toBe(true);
      expect(canRecalculate({ is_promoted_product: true, recalculated_at: '2027-01-01T00:00:00Z' })).toBe(false);
      expect(canRecalculate({ is_promoted_product: false, recalculated_at: null })).toBe(false);
    });
  });

  describe('comparison', () => {
    const matrix = {
      suppliers: [],
      unmatched: [],
      lines: [
        { key: 'L1', offers: [{ supplier_id: 'S1' }, { supplier_id: 'S2' }] },
      ],
      strategies: { lowest_cost: summary({}), fastest: summary({}) },
    } as unknown as SupMatrix;

    it('finds the offer of a supplier in a line', () => {
      expect(offerOf(matrix.lines[0], 'S2')?.supplier_id).toBe('S2');
      expect(offerOf(matrix.lines[0], 'S9')).toBeNull();
    });

    it('finds the allocation of a line and turns a strategy into purchase order allocations', () => {
      const chosen = summary({
        allocations: [
          { line_key: 'L1', item_id: 'i1', requested_quantity: 10 },
          { line_key: 'L2', item_id: 'i2', requested_quantity: 3 },
        ] as SupStrategySummary['allocations'],
      });

      expect(allocationOf(chosen, 'L2')?.item_id).toBe('i2');
      expect(allocationOf(chosen, 'L9')).toBeNull();
      expect(allocationOf(undefined, 'L1')).toBeNull();
      expect(allocationsOf(chosen)).toEqual([
        { item_id: 'i1', quantity: 10 },
        { item_id: 'i2', quantity: 3 },
      ]);
      expect(allocationsOf(undefined)).toEqual([]);
    });

    it('lists the strategies the API returned in display order', () => {
      expect(strategiesOf(matrix)).toEqual(['lowest_cost', 'fastest']);
      expect(strategiesOf(null)).toEqual([]);
    });

    it('reads material lines from pasted text: EAN or part number, then the quantity', () => {
      expect(
        parseMaterialLines('4006381333931;10\nLP-600/40\t4\n\n  ABC-1  ,2,5\nXYZ 7'),
      ).toEqual([
        { ean_gtin: '4006381333931', quantity: 10 },
        { manufacturer_code: 'LP-600/40', quantity: 4 },
        { manufacturer_code: 'ABC-1', quantity: 2 },
        { manufacturer_code: 'XYZ', quantity: 7 },
      ]);
      expect(parseMaterialLines('')).toEqual([]);
      expect(parseMaterialLines('12345')).toEqual([{ manufacturer_code: '12345', quantity: 1 }]);
    });
  });
});
