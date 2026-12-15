import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { NotaryApiService } from '@core';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NotaryDashboardStore,
  NotaryDossierStore,
  NotaryDossiersStore,
  NotaryLedgerStore,
  NotaryLookupStore,
  NotaryRepertoryStore,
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
        NotaryDossiersStore,
        NotaryDossierStore,
        NotaryRepertoryStore,
        NotaryLedgerStore,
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

  describe('dossiers list', () => {
    it('loads dossiers, creates one, and handles errors', async () => {
      api['listDossiers'] = vi.fn(() => wrap([{ id: 'd1' }]));
      const store = TestBed.inject(NotaryDossiersStore);

      await store.load({ status: 'draft' } as never);
      expect(store.dossiers()).toHaveLength(1);

      api['saveDossier'].mockReturnValue(wrap({ id: 'd2' }));
      expect(await store.create({} as never)).toEqual({
        ok: true,
        code: null,
        message: null,
        id: 'd2',
      });

      api['listDossiers'].mockReturnValueOnce(problem('list_err', 'Failed'));
      await store.load();
      expect(store.error()?.code).toBe('list_err');

      api['saveDossier'].mockReturnValueOnce(problem('create_err', 'Invalid'));
      expect((await store.create({} as never)).id).toBeNull();
    });
  });

  describe('single dossier', () => {
    const dossier = {
      id: 'd1',
      status: 'stipulated',
      mui_submissions: [{ id: 'm1' }, { id: 'm2' }],
    };

    it('loads dossier, computes stipulated and latestMui, and executes all writes', async () => {
      api['getDossier'] = vi.fn(() => wrap(dossier));
      api['saveParties'] = vi.fn(() => wrap({}));
      api['saveAssets'] = vi.fn(() => wrap({}));
      api['saveChecklist'] = vi.fn(() => wrap({}));
      api['saveAml'] = vi.fn(() => wrap({}));
      api['transition'] = vi.fn(() => wrap({}));
      api['stipulate'] = vi.fn(() => wrap({}));
      api['generateMui'] = vi.fn(() => wrap({}));
      api['transmitMui'] = vi.fn(() => wrap({}));
      api['registerMui'] = vi.fn(() => wrap({}));
      api['transcribeMui'] = vi.fn(() => wrap({}));
      api['rejectMui'] = vi.fn(() => wrap({}));
      api['voltura'] = vi.fn(() => wrap({}));
      api['getMuiXml'] = vi.fn(() => of('<xml/>'));
      api['createInvoice'] = vi.fn(() => wrap({}));
      api['saveDossier'].mockReturnValue(wrap(dossier));
      api['createQuote'].mockReturnValue(wrap({}));

      const urlMock = vi.fn(() => 'blob:x');
      vi.stubGlobal('URL', { createObjectURL: urlMock, revokeObjectURL: vi.fn() });

      const store = TestBed.inject(NotaryDossierStore);
      expect(store.stipulated()).toBe(false);
      expect(store.latestMui()).toBeNull();
      // Write without loaded dossier skips reload
      expect((await store.saveDossier({})).ok).toBe(true);

      await store.load('d1');
      expect(store.stipulated()).toBe(true);
      expect(store.latestMui()?.id).toBe('m2');

      expect((await store.saveDossier({})).ok).toBe(true);
      expect((await store.saveParties([])).ok).toBe(true);
      expect((await store.saveAssets([])).ok).toBe(true);
      expect((await store.saveChecklist([])).ok).toBe(true);
      expect((await store.saveAml({} as never)).ok).toBe(true);
      expect((await store.transition('archived')).ok).toBe(true);
      expect((await store.stipulate(true)).ok).toBe(true);
      expect((await store.generateMui()).ok).toBe(true);
      expect((await store.transmitMui('m1')).ok).toBe(true);
      expect((await store.registerMui('m1', {} as never)).ok).toBe(true);
      expect((await store.transcribeMui('m1', {} as never)).ok).toBe(true);
      expect((await store.rejectMui('m1', 'bad')).ok).toBe(true);
      expect((await store.voltura('m1', 'ref')).ok).toBe(true);
      expect((await store.downloadXml('m1', 'mui.xml')).ok).toBe(true);
      expect((await store.createBilling('quote')).ok).toBe(true);
      expect((await store.createBilling('invoice')).ok).toBe(true);
      expect(store.busy()).toBe(false);
      vi.unstubAllGlobals();

      api['getDossier'].mockReturnValueOnce(problem('not_found', 'Missing', 404));
      await store.load('missing');
      expect(store.dossier()).toBeNull();
      expect(store.error()?.code).toBe('not_found');
    });
  });

  describe('repertory', () => {
    it('loads entries, returns, generates and exports returns', async () => {
      api['listRepertory'] = vi.fn(() => wrap([{ id: 'r1' }]));
      api['listArchiveReturns'] = vi.fn(() => wrap([{ id: 'ret1', year: 2026, month: 3 }]));
      api['generateArchiveReturn'] = vi.fn(() => wrap({ id: 'ret1', year: 2026, month: 4 }));
      api['exportArchiveReturn'] = vi.fn(() => of(new Blob(['csv'])));

      const urlMock = vi.fn(() => 'blob:x');
      vi.stubGlobal('URL', { createObjectURL: urlMock, revokeObjectURL: vi.fn() });

      const store = TestBed.inject(NotaryRepertoryStore);
      await store.load({ year: 2026 } as never);
      expect(store.entries()).toHaveLength(1);

      await store.loadReturns(2026);
      expect(store.returns()).toHaveLength(1);

      expect((await store.generateReturn({ year: 2026, month: 4 } as never)).ok).toBe(true);
      expect(store.returns()[0].month).toBe(4);

      expect((await store.exportReturn({ id: 'ret1', year: 2026, month: 4 } as never)).ok).toBe(true);
      expect(urlMock).toHaveBeenCalled();
      vi.unstubAllGlobals();

      api['listRepertory'].mockReturnValueOnce(problem('rep_err', 'Err'));
      await store.load();
      expect(store.error()?.code).toBe('rep_err');

      api['listArchiveReturns'].mockReturnValueOnce(problem('ret_err', 'Err'));
      await store.loadReturns();
      expect(store.error()?.code).toBe('ret_err');
    });
  });

  describe('ledger', () => {
    it('loads reconciliation, escrows, movements, submissions, and executes ledger writes', async () => {
      api['getReconciliation'] = vi.fn(() => wrap({ balance: '1000.00' }));
      api['listEscrows'] = vi.fn(() => wrap([{ id: 'e1' }]));
      api['listMovements'] = vi.fn(() => wrap([{ id: 'mv1' }]));
      api['getDossier'] = vi.fn(() => wrap({ id: 'd1', mui_submissions: [{ id: 'm1' }] }));
      api['registerPayment'] = vi.fn(() => wrap({}));
      api['matchMuiDebit'] = vi.fn(() => wrap({}));
      api['releaseEscrow'] = vi.fn(() => wrap({}));
      api['accrueInterest'] = vi.fn(() => wrap({}));
      api['remitInterest'] = vi.fn(() => wrap({}));

      const store = TestBed.inject(NotaryLedgerStore);
      await store.load();
      expect(store.escrows()).toHaveLength(1);
      expect(store.movements()).toHaveLength(1);

      await store.loadSubmissions('d1');
      expect(store.submissions()).toHaveLength(1);

      expect((await store.registerPayment({} as never)).ok).toBe(true);
      expect((await store.matchMuiDebit({} as never)).ok).toBe(true);
      expect((await store.releaseEscrow('e1', {} as never)).ok).toBe(true);
      expect((await store.accrueInterest({} as never)).ok).toBe(true);
      expect((await store.remitInterest({} as never)).ok).toBe(true);

      api['getDossier'].mockReturnValueOnce(problem('sub_err', 'Err'));
      await store.loadSubmissions('d1');
      expect(store.submissions()).toEqual([]);

      api['getReconciliation'].mockReturnValueOnce(problem('led_err', 'Err'));
      await store.load();
      expect(store.error()?.code).toBe('led_err');

      api['registerPayment'].mockReturnValueOnce(problem('pay_err', 'Err'));
      expect((await store.registerPayment({} as never)).ok).toBe(false);
    });
  });
});
