import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import {
  apiErrorText,
  changeModesForField,
  coerceValue,
  delimiterLabelKey,
  differingFields,
  filterRowsToRecord,
  normalizerApplies,
  parseIds,
} from './bulk-operations.util';
import { CATALOG, CUSTOMERS } from './testing/bulk-operations.fixtures';

const [nameField, vatField, creditField, activeField] = CUSTOMERS.fields;

describe('bulk operations util', () => {
  it('reads the message of a problem+json, an envelope or a validation error', () => {
    expect(
      apiErrorText(
        new HttpErrorResponse({ status: 409, error: { detail: 'Blocked by later changes.' } }),
      ),
    ).toBe('Blocked by later changes.');
    expect(apiErrorText(new HttpErrorResponse({ status: 500, error: { message: 'Boom' } }))).toBe(
      'Boom',
    );
    expect(
      apiErrorText(
        new HttpErrorResponse({
          status: 422,
          error: { message: 'Invalid', errors: { file: ['File too big.'] } },
        }),
      ),
    ).toBe('File too big.');
    expect(apiErrorText(new HttpErrorResponse({ status: 500, error: 'oops' }))).toBeNull();
    expect(apiErrorText(new Error('x'))).toBeNull();
  });

  it('labels the delimiters', () => {
    expect(delimiterLabelKey(',')).toBe('BULKUI.delimiter.comma');
    expect(delimiterLabelKey(';')).toBe('BULKUI.delimiter.semicolon');
    expect(delimiterLabelKey('\t')).toBe('BULKUI.delimiter.tab');
    expect(delimiterLabelKey('|')).toBe('BULKUI.delimiter.pipe');
    expect(delimiterLabelKey('#')).toBe('BULKUI.delimiter.other');
  });

  it('offers change modes by field type', () => {
    const all = CATALOG.bulk_update_modes;
    expect(changeModesForField(creditField, all)).toEqual([
      'set',
      'clear',
      'increase_percent',
      'decrease_percent',
      'increase_amount',
      'decrease_amount',
    ]);
    expect(changeModesForField(vatField, all)).toEqual(['set', 'clear']);
    // A required field cannot be cleared.
    expect(changeModesForField({ ...vatField, required: true }, all)).toEqual(['set']);
    expect(changeModesForField(undefined, all)).toEqual([]);
  });

  it('shows a normalizer when it applies to the entity, a mapped field type or everything', () => {
    const [trim, vat, iban] = CATALOG.normalizers;
    expect(normalizerApplies(trim, [], 'customers')).toBe(true);
    expect(normalizerApplies(vat, [nameField], 'customers')).toBe(false);
    expect(normalizerApplies(vat, [nameField, vatField], 'customers')).toBe(true);
    expect(normalizerApplies(iban, [vatField], 'customers')).toBe(false);
    expect(normalizerApplies({ code: 'x', applies_to: ['customers'] }, [], 'customers')).toBe(true);
  });

  it('builds the filters object with typed values and skips incomplete rows', () => {
    const record = filterRowsToRecord(
      [
        { id: 1, field: 'is_active', value: 'true' },
        { id: 2, field: 'name', value: ' Acme ' },
        { id: 3, field: 'credit_limit', value: '' },
        { id: 4, field: null, value: 'x' },
      ],
      CUSTOMERS.fields,
    );
    expect(record).toEqual({ is_active: true, name: 'Acme' });
    expect(coerceValue('12.5', creditField)).toBe(12.5);
    expect(coerceValue('abc', creditField)).toBe('abc');
    expect(coerceValue('false', activeField)).toBe(false);
  });

  it('parses a pasted list of ids into distinct ids', () => {
    expect(parseIds('a, b;c\nd  a\n')).toEqual(['a', 'b', 'c', 'd']);
    expect(parseIds('  ')).toEqual([]);
  });

  it('finds the fields in which the records of a group differ', () => {
    expect(
      differingFields([
        { id: '1', name: 'Acme', city: 'Lugano', phone: null },
        { id: '2', name: 'Acme', city: 'Bern', phone: '' },
      ]),
    ).toEqual(['id', 'city']);
    expect(differingFields([{ id: '1' }])).toEqual([]);
  });
});
