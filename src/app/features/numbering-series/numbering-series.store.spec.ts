import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NumberingSeriesApiService } from '@core';
import { documentTypes, series } from './numbering-series.fixtures';
import { formatSeriesNumber, NumberingSeriesStore, numberingErrorMessage } from './numbering-series.store';

describe('NumberingSeriesStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof NumberingSeriesStore>;

  beforeEach(() => {
    api = {
      list: vi.fn(() => of({ data: [series()], meta: {} })),
      documentTypes: vi.fn(() => of({ data: documentTypes() })),
      create: vi.fn(() => of({ data: series() })),
      update: vi.fn(() => of({ data: series() })),
    };
    TestBed.configureTestingModule({ providers: [NumberingSeriesStore, { provide: NumberingSeriesApiService, useValue: api }] });
    store = TestBed.inject(NumberingSeriesStore);
  });

  it('loads the document types and the series', async () => {
    expect(await store.load()).toBe(true);
    expect(store.series()).toHaveLength(1);
    expect(store.documentTypes()).toHaveLength(3);
  });

  it('loads the document types only once', async () => {
    await store.load();
    await store.load();
    expect(api['documentTypes']).toHaveBeenCalledTimes(1);
  });

  it('reloads the series with the new filters', async () => {
    await store.setFilters({ document_type: 'proforma', fiscal_year: 2027 });
    expect(api['list']).toHaveBeenCalledWith({ document_type: 'proforma', fiscal_year: 2027 });
  });

  it('creates a series and refreshes the list', async () => {
    expect(await store.create({ document_type: 'invoice', fiscal_year: 2027 })).toBe(true);
    expect(api['create']).toHaveBeenCalled();
    expect(api['list']).toHaveBeenCalled();
  });

  it('updates a series and refreshes the list', async () => {
    expect(await store.update('series-1', { padding: 6 })).toBe(true);
    expect(api['update']).toHaveBeenCalledWith('series-1', { padding: 6 });
  });

  it('keeps the validation message of the API when a series is refused', async () => {
    api['create'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { errors: { prefix: ['The prefix is in use.'] } } })),
    );
    expect(await store.create({ document_type: 'invoice', fiscal_year: 2027 })).toBe(false);
    expect(store.error()).toBe('The prefix is in use.');
    expect(store.saving()).toBe(false);
  });

  it('falls back to a translation key when the error carries no message', async () => {
    api['list'].mockReturnValue(throwError(() => new Error('offline')));
    expect(await store.load()).toBe(false);
    expect(store.error()).toBe('NUMBERING.LOAD_ERROR');
  });
});

describe('numbering helpers', () => {
  it('formats the number a series will give', () => {
    expect(formatSeriesNumber('FT/A-', 2027, 10, 5)).toBe('FT/A-2027-00010');
    expect(formatSeriesNumber('INV-', 2027, 1, 4)).toBe('INV-2027-0001');
  });

  it('returns null for errors that are not HTTP errors', () => {
    expect(numberingErrorMessage(new Error('x'))).toBeNull();
  });
});
