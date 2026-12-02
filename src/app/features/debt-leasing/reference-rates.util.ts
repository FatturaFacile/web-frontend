import { DlBenchmark, DlReferenceRateInput } from '@core';

/** One row of the bulk entry form: everything as text, the way the controls hold it. */
export interface RateRowValue {
  benchmark: DlBenchmark;
  category: string;
  fixing_date: string;
  rate_percent: string;
  source: string;
}

/**
 * The fixings to send: rows without a date or a rate are skipped, the category goes only with the TEGM (the usury rate is published
 * per category), and the source is optional.
 */
export function rateInputsOf(rows: RateRowValue[]): DlReferenceRateInput[] {
  return rows
    .filter(
      (row) =>
        row.fixing_date !== '' &&
        row.rate_percent.trim() !== '' &&
        Number.isFinite(Number(row.rate_percent.trim().replace(',', '.'))),
    )
    .map((row) => ({
      benchmark: row.benchmark,
      category: row.benchmark === 'tegm_it' ? row.category : null,
      fixing_date: row.fixing_date,
      rate_percent: row.rate_percent.trim().replace(',', '.'),
      source: row.source.trim() === '' ? null : row.source.trim(),
    }));
}
