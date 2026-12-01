import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PagoPaEbillApiService } from '@core';
import { board, config, transmission, wrap } from './pagopa-ebill.testing';
import {
  EbillHubStore,
  PagoPaBoardStore,
  PagoPaConfigStore,
  PagoPaLookupStore,
} from './pagopa-ebill.stores';

describe('pagopa ebill stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getPagoPaDictionary: vi.fn().mockReturnValue(wrap({ companies: [] })),
      getBoard: vi.fn().mockReturnValue(wrap(board())),
      createDebtPosition: vi.fn().mockReturnValue(wrap({})),
      publishBatch: vi.fn().mockReturnValue(wrap({ published: 1, failed: [], items: [] })),
      cancelDebtPosition: vi.fn().mockReturnValue(wrap({})),
      importFlow: vi.fn().mockReturnValue(wrap({})),
      ingestReceipt: vi.fn().mockReturnValue(wrap({})),
      reconcileManually: vi.fn().mockReturnValue(wrap({})),
      downloadNotice: vi.fn().mockReturnValue(of(new Blob(['%PDF']))),
      listConfigs: vi.fn().mockReturnValue(wrap([config()])),
      saveConfig: vi.fn().mockReturnValue(wrap(config())),
      testConfig: vi.fn().mockReturnValue(wrap({ ok: true, message: 'ok', latency_ms: 12 })),
      listBillers: vi.fn().mockReturnValue(wrap([])),
      listTransmissions: vi.fn().mockReturnValue(wrap([transmission()])),
      listRecipients: vi.fn().mockReturnValue(wrap([])),
      lookupRecipient: vi.fn().mockReturnValue(wrap({ id: 's1', subscription_status: 'active' })),
      triggerFallback: vi.fn().mockReturnValue(wrap(transmission({ status: 'fallback_triggered' }))),
      redispatch: vi.fn().mockReturnValue(wrap(transmission())),
    };
    TestBed.configureTestingModule({
      providers: [
        PagoPaBoardStore,
        PagoPaConfigStore,
        EbillHubStore,
        { provide: PagoPaEbillApiService, useValue: api },
      ],
    });
  });

  const refusal = () =>
    throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'debt_position_not_found' } }));

  it('loads the dictionary once', async () => {
    const store = TestBed.inject(PagoPaLookupStore);
    await store.load();
    await store.load();
    expect(api['getPagoPaDictionary']).toHaveBeenCalledTimes(1);
    expect(store.loaded()).toBe(true);
  });

  describe('board store', () => {
    it('loads the board with the filters', async () => {
      const store = TestBed.inject(PagoPaBoardStore);
      await store.setFilters({ config_id: 'cfg-1' });
      expect(api['getBoard']).toHaveBeenCalledWith({ config_id: 'cfg-1' });
      expect(store.board()?.notices).toHaveLength(1);
      expect(store.loading()).toBe(false);
    });

    it('keeps the refusal of the board in the state', async () => {
      api['getBoard'].mockReturnValue(refusal());
      const store = TestBed.inject(PagoPaBoardStore);
      await store.load();
      expect(store.error()?.code).toBe('debt_position_not_found');
      expect(store.board()).toBeNull();
    });

    it('refreshes the board after a successful write and keeps the publish result', async () => {
      const store = TestBed.inject(PagoPaBoardStore);
      const outcome = await store.publish('cfg-1', ['dp-1'], true);
      expect(api['publishBatch']).toHaveBeenCalledWith({
        config_id: 'cfg-1',
        ids: ['dp-1'],
        notify_app_io: true,
      });
      expect(outcome.ok).toBe(true);
      expect(api['getBoard']).toHaveBeenCalledTimes(1);
      expect(store.lastPublish()?.published).toBe(1);
      expect(store.working()).toBe(false);
    });

    it('does not refresh the board after a refused write', async () => {
      api['cancelDebtPosition'].mockReturnValue(refusal());
      const store = TestBed.inject(PagoPaBoardStore);
      const outcome = await store.cancel('dp-1');
      expect(outcome).toMatchObject({ ok: false, code: 'debt_position_not_found' });
      expect(api['getBoard']).not.toHaveBeenCalled();
    });

    it('ties a flow to a bank line by hand', async () => {
      const store = TestBed.inject(PagoPaBoardStore);
      await store.reconcileManually('fl-1', 'cr-1');
      expect(api['reconcileManually']).toHaveBeenCalledWith({
        fdr_flow_id: 'fl-1',
        bank_statement_line_id: 'cr-1',
      });
    });

    it('answers the notice pdf or the refusal', async () => {
      const store = TestBed.inject(PagoPaBoardStore);
      expect((await store.notice('dp-1')).blob).toBeInstanceOf(Blob);
      api['downloadNotice'].mockReturnValue(refusal());
      const failed = await store.notice('dp-1');
      expect(failed.blob).toBeNull();
      expect(failed.outcome.code).toBe('debt_position_not_found');
    });
  });

  describe('config store', () => {
    it('lists, saves and tests a configuration', async () => {
      const store = TestBed.inject(PagoPaConfigStore);
      await store.load();
      expect(store.items()).toHaveLength(1);

      const outcome = await store.save({} as never, null);
      expect(outcome.ok).toBe(true);
      expect(api['saveConfig']).toHaveBeenCalledWith({}, null);
      expect(api['listConfigs']).toHaveBeenCalledTimes(2);

      await store.testConnection('cfg-1');
      expect(store.test()?.result.ok).toBe(true);
    });
  });

  describe('ebill hub store', () => {
    it('loads billers, transmissions and subscriptions together', async () => {
      const store = TestBed.inject(EbillHubStore);
      await store.loadAll();
      expect(store.transmissions()).toHaveLength(1);
      expect(store.loading()).toBe(false);
    });

    it('filters the transmissions', async () => {
      const store = TestBed.inject(EbillHubStore);
      await store.setTransmissionFilters({ status: 'rejected' });
      expect(api['listTransmissions']).toHaveBeenCalledWith({ status: 'rejected' });
    });

    it('keeps the lookup result and refreshes the cached subscriptions', async () => {
      const store = TestBed.inject(EbillHubStore);
      const outcome = await store.lookup({ biller_profile_id: 'b-1', email: 'a@b.ch' });
      expect(outcome.ok).toBe(true);
      expect(store.lookupResult()?.subscription_status).toBe('active');
      expect(api['listRecipients']).toHaveBeenCalled();
    });

    it('triggers the fallback and reloads the monitor', async () => {
      const store = TestBed.inject(EbillHubStore);
      await store.triggerFallback('tx-1');
      expect(api['triggerFallback']).toHaveBeenCalledWith('tx-1');
      expect(api['listTransmissions']).toHaveBeenCalledTimes(1);
    });
  });
});
