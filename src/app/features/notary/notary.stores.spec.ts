import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NotaryApiService } from '@core';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NotaryDashboardStore,
  NotaryLookupStore,
  NotarySimulatorStore,
} from './notary.stores';

const wrap = <T>(data: T) => of({ success: true, message: 'ok', data, meta: {} });

const problem = (code: string, detail: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail } }));

describe('notary stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDictionary: vi.fn(),
      getDashboard: vi.fn(),
      quote: vi.fn(),
      saveDossier: vi.fn(),
      createQuote: vi.fn(),
    };
    // The stores are provided by the component that owns them, so the spec provides them too.
    TestBed.configureTestingModule({
      providers: [
        { provide: NotaryApiService, useValue: api },
        NotaryDashboardStore,
        NotarySimulatorStore,
      ],
    });
  });

  describe('lookup', () => {
    it('loads the dictionary once and reloads on demand', async () => {
      api['getDictionary'].mockReturnValue(wrap({ catalogs: { dossier_transitions: {} } }));
      const store = TestBed.inject(NotaryLookupStore);

      await store.load();
      await store.load();
      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.loaded()).toBe(true);
      expect(store.catalogs()).toEqual({ dossier_transitions: {} });

      await store.load(true);
      expect(api['getDictionary']).toHaveBeenCalledTimes(2);
    });

    it('stays unloaded when the dictionary cannot be read', async () => {
      api['getDictionary'].mockReturnValue(problem('x', 'down', 500));
      const store = TestBed.inject(NotaryLookupStore);

      await store.load();

      expect(store.loaded()).toBe(false);
      expect(store.catalogs()).toBeNull();
    });
  });

  describe('dashboard', () => {
    it('keeps the dashboard it loaded', async () => {
      api['getDashboard'].mockReturnValue(wrap({ open_dossiers: 3 }));
      const store = TestBed.inject(NotaryDashboardStore);

      await store.load();

      expect(store.dashboard()).toEqual({ open_dossiers: 3 });
      expect(store.loading()).toBe(false);
      expect(store.error()).toBeNull();
    });

    it('keeps the refusal of the API', async () => {
      api['getDashboard'].mockReturnValue(problem('forbidden', 'No access', 403));
      const store = TestBed.inject(NotaryDashboardStore);

      await store.load();

      expect(store.error()).toEqual({ ok: false, code: 'forbidden', message: 'No access' });
    });
  });

  describe('simulator', () => {
    const payload = { jurisdiction: 'IT', category: 'mortgage_deed', price: 0 } as never;

    it('keeps the quote of the API', async () => {
      api['quote'].mockReturnValue(wrap({ total_cents: 1000 }));
      const store = TestBed.inject(NotarySimulatorStore);

      await store.requestQuote(payload);

      expect(store.quote()).toEqual({ total_cents: 1000 });
      expect(store.loading()).toBe(false);
    });

    it('lets the last answer win when the inputs change faster than the API answers', async () => {
      const slow = new Subject<unknown>();
      api['quote']
        .mockReturnValueOnce(slow)
        .mockReturnValueOnce(wrap({ total_cents: 2 }));
      const store = TestBed.inject(NotarySimulatorStore);

      const first = store.requestQuote(payload);
      await store.requestQuote(payload);
      slow.next({ success: true, message: 'ok', data: { total_cents: 1 }, meta: {} });
      slow.complete();
      await first;

      expect(store.quote()).toEqual({ total_cents: 2 });
    });

    it('clears the quote and the error', async () => {
      api['quote'].mockReturnValue(problem('invalid', 'Bad canton'));
      const store = TestBed.inject(NotarySimulatorStore);

      await store.requestQuote(payload);
      expect(store.error()?.code).toBe('invalid');

      store.clear();
      expect(store.error()).toBeNull();
      expect(store.quote()).toBeNull();
    });

    it('converts the inputs to a dossier and, when asked, to the quote of its fees', async () => {
      api['saveDossier'].mockReturnValue(wrap({ id: 'd1' }));
      api['createQuote'].mockReturnValue(wrap({ id: 'q1' }));
      const store = TestBed.inject(NotarySimulatorStore);

      const result = await store.convert({} as never, true);

      expect(result).toEqual({ outcome: { ok: true, code: null, message: null }, dossierId: 'd1' });
      expect(api['createQuote']).toHaveBeenCalledWith('d1');

      const without = await store.convert({} as never, false);
      expect(without.dossierId).toBe('d1');
      expect(api['createQuote']).toHaveBeenCalledTimes(1);
    });

    it('reports the refusal of a conversion without a dossier', async () => {
      api['saveDossier'].mockReturnValue(problem('invalid', 'Bad data'));
      const store = TestBed.inject(NotarySimulatorStore);

      const result = await store.convert({} as never, true);

      expect(result.dossierId).toBeNull();
      expect(result.outcome).toEqual({ ok: false, code: 'invalid', message: 'Bad data' });
    });
  });
});
