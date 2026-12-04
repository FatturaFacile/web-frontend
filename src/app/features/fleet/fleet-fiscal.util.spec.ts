import { describe, expect, it } from 'vitest';
import {
  autoMapColumns,
  apiDatetime,
  currentPeriod,
  dayKey,
  localDatetimeInput,
  missingRequiredColumns,
  normalizeHeader,
  periodOf,
  readCsvHeaders,
} from './fleet-fiscal.util';

describe('fleet fiscal util', () => {
  it('formats the period and the day in local time', () => {
    const date = new Date(2026, 2, 5, 10, 30);

    expect(currentPeriod(date)).toBe('2026-03');
    expect(periodOf(date)).toBe('2026-03');
    expect(periodOf(null)).toBe(currentPeriod());
    expect(dayKey(date)).toBe('2026-03-05');
  });

  it('converts between datetime-local inputs and API datetimes', () => {
    expect(apiDatetime('2026-03-05T08:00')).toBe('2026-03-05 08:00:00');
    expect(apiDatetime('2026-03-05T08:00:30')).toBe('2026-03-05 08:00:30');
    expect(localDatetimeInput('2026-03-05T08:00:00+01:00')).toBe('2026-03-05T08:00');
  });

  it('normalizes headers to lowercase letters and digits without accents', () => {
    expect(normalizeHeader(' Quantità (L) ')).toBe('quantital');
    expect(normalizeHeader('Importo-IVA')).toBe('importoiva');
  });

  it('detects the delimiter and the headers, also with a BOM and quotes', () => {
    expect(readCsvHeaders('\uFEFF"Data";"Targa";"Importo"\n1;2;3')).toEqual({
      delimiter: ';',
      headers: ['Data', 'Targa', 'Importo'],
    });
    expect(readCsvHeaders('date,plate,gross\r\n1,2,3').delimiter).toBe(',');
    expect(readCsvHeaders('date\tplate\tgross').delimiter).toBe('\t');
  });

  it('maps the columns of a provider file to the canonical fields', () => {
    const mapping = autoMapColumns([
      'Data',
      'Targa',
      'Prodotto',
      'Litri',
      'Imponibile',
      'IVA',
      'Importo',
      'Km',
    ]);

    expect(mapping).toEqual({
      date: 'Data',
      plate: 'Targa',
      product: 'Prodotto',
      quantity: 'Litri',
      net: 'Imponibile',
      vat: 'IVA',
      gross: 'Importo',
      odometer: 'Km',
    });
  });

  it('does not map the same column twice', () => {
    const mapping = autoMapColumns(['Data', 'Targa', 'Importo']);

    expect(Object.values(mapping).filter((header) => header === 'Importo')).toHaveLength(1);
  });

  it('reports the required columns that are still missing', () => {
    expect(missingRequiredColumns({})).toEqual(['date', 'plate', 'gross']);
    expect(missingRequiredColumns({ date: 'Data', plate: 'Targa', net: 'Netto' })).toEqual([]);
    expect(missingRequiredColumns({ date: 'Data', plate: 'Targa' })).toEqual(['gross']);
  });
});
