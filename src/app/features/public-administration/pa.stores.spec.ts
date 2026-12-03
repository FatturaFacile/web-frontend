import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { PublicAdministrationApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NsoOrdersStore, PaDictionaryStore, PaFormStore } from './pa.stores';

const wrap = <T>(data: T, message = 'ok') => of({ success: true, message, data });
const paged = <T>(data: T[]) =>
  of({
    success: true,
    message: 'ok',
    data,
    meta: {
      current_page: 1,
      from: 1,
      to: data.length,
      per_page: 15,
      total: data.length,
      last_page: 1,
    },
  });
const refusal = (errors: Record<string, string[]>) =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'refused', errors } }));

describe('public administration stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const summary = { total: 3, by_status: {}, unmatched: 1, to_invoice: 1 };
  const order = { id: 'o-1', status: 'received', order_id: 'ORD-1', lines: [], events: [] };

  beforeEach(() => {
    api = {};
    for (const name of [
      'getDictionary',
      'lookupIpa',
      'searchIpa',
      'verifyContactIpa',
      'previewSplitPayment',
      'getNsoSummary',
      'listNsoOrders',
      'getNsoOrder',
      'importNsoOrder',
      'resolveNsoOrder',
      'respondNsoOrder',
      'invoiceNsoOrder',
    ]) {
      api[name] = vi.fn();
    }
    api['getNsoSummary'].mockReturnValue(wrap(summary));
    api['listNsoOrders'].mockReturnValue(paged([order]));
    api['getNsoOrder'].mockReturnValue(wrap(order));
    TestBed.configureTestingModule({
      // The stores of the screens are provided by the component that owns them, so the spec provides them too.
      providers: [
        { provide: PublicAdministrationApiService, useValue: api },
        NsoOrdersStore,
        PaFormStore,
      ],
    });
  });

  describe('PaDictionaryStore', () => {
    it('loads the catalogues once', async () => {
      api['getDictionary'].mockReturnValue(
        wrap({ locale: 'it', texts: {}, catalogs: { nso_cycles: ['simple'] } }),
      );
      const store = TestBed.inject(PaDictionaryStore);

      await store.load();
      await store.load();

      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.catalogs()?.nso_cycles).toEqual(['simple']);
    });
  });

  describe('NsoOrdersStore', () => {
    const create = () => TestBed.inject(NsoOrdersStore);

    it('loads the list with its filters and the counters', async () => {
      const store = create();

      await store.load({ status: 'received', q: 'asl' });

      expect(api['listNsoOrders']).toHaveBeenCalledWith({ status: 'received', q: 'asl' });
      expect(store.orders()).toHaveLength(1);
      expect(store.meta()?.total).toBe(1);
      expect(store.summary()?.to_invoice).toBe(1);
      expect(store.filters()).toEqual({ status: 'received', q: 'asl' });
    });

    it('keeps the refusal of the API when the list fails', async () => {
      api['listNsoOrders'].mockReturnValue(refusal({ nso: ['Not allowed'] }));
      const store = create();

      await store.load({});

      expect(store.error()).toBe('Not allowed');
      expect(store.loading()).toBe(false);
    });

    it('opens the detail of an order', async () => {
      const store = create();

      await store.open('o-1');

      expect(api['getNsoOrder']).toHaveBeenCalledWith('o-1');
      expect(store.detail()?.id).toBe('o-1');
      store.closeDetail();
      expect(store.detail()).toBeNull();
    });

    it('imports an order, shows it and reloads the list', async () => {
      api['importNsoOrder'].mockReturnValue(wrap(order, 'Imported'));
      const store = create();

      const outcome = await store.importOrder({ xml: '<Order/>', cycle: 'simple' });

      expect(api['importNsoOrder']).toHaveBeenCalledWith({ xml: '<Order/>', cycle: 'simple' });
      expect(outcome).toMatchObject({ ok: true, message: 'Imported' });
      expect(store.detail()?.id).toBe('o-1');
      expect(api['listNsoOrders']).toHaveBeenCalled();
    });

    it('answers an order, then reads the detail, the list and the counters again', async () => {
      api['respondNsoOrder'].mockReturnValue(wrap(order, 'Answered'));
      const store = create();

      const outcome = await store.respond('o-1', { action: 'reject', note: 'No stock' });

      expect(api['respondNsoOrder']).toHaveBeenCalledWith('o-1', {
        action: 'reject',
        note: 'No stock',
      });
      expect(outcome).toEqual({ ok: true, message: 'Answered', error: null });
      expect(api['getNsoOrder']).toHaveBeenCalledWith('o-1');
      expect(api['getNsoSummary']).toHaveBeenCalled();
      expect(store.busy()).toBe(false);
    });

    it('returns the refusal of an answer without throwing', async () => {
      api['respondNsoOrder'].mockReturnValue(refusal({ nso: ['The order is already closed'] }));
      const store = create();

      const outcome = await store.respond('o-1', { action: 'accept' });

      expect(outcome).toEqual({ ok: false, message: null, error: 'The order is already closed' });
      expect(store.busy()).toBe(false);
    });

    it('saves the chosen customer and products', async () => {
      api['resolveNsoOrder'].mockReturnValue(wrap(order, 'Saved'));
      const store = create();

      const outcome = await store.resolve('o-1', { contact_id: 'c-1', lines: { '2': 'p-2' } });

      expect(api['resolveNsoOrder']).toHaveBeenCalledWith('o-1', {
        contact_id: 'c-1',
        lines: { '2': 'p-2' },
      });
      expect(outcome.ok).toBe(true);
    });

    it('generates the invoice and returns its id', async () => {
      api['invoiceNsoOrder'].mockReturnValue(wrap({ invoice: { id: 'i-1' }, order }, 'Invoiced'));
      const store = create();

      const outcome = await store.generateInvoice('o-1');

      expect(outcome).toMatchObject({ ok: true, invoiceId: 'i-1', message: 'Invoiced' });
      expect(store.detail()).toBeNull();
    });

    it('does not return an invoice id when the generation is refused', async () => {
      api['invoiceNsoOrder'].mockReturnValue(refusal({ nso: ['Order not accepted'] }));
      const store = create();

      const outcome = await store.generateInvoice('o-1');

      expect(outcome).toMatchObject({ ok: false, invoiceId: null, error: 'Order not accepted' });
    });
  });

  describe('PaFormStore', () => {
    const create = () => TestBed.inject(PaFormStore);
    const office = {
      id: 'x',
      office_code: 'UF1234',
      office_name: 'Ufficio',
      administration_name: 'ASL',
    };

    it('verifies a saved customer through its own endpoint when the code did not change', async () => {
      api['verifyContactIpa'].mockReturnValue(
        wrap(
          {
            status: 'verified',
            source: 'ipa',
            office,
            contact: { ipa_verified_at: '2026-12-01T10:00:00Z' },
          },
          'Checked',
        ),
      );
      const store = create();

      const outcome = await store.verify('uf1234', { contactId: 'c-1', savedCode: 'UF1234' });

      expect(api['verifyContactIpa']).toHaveBeenCalledWith('c-1');
      expect(api['lookupIpa']).not.toHaveBeenCalled();
      expect(outcome).toMatchObject({ ok: true, message: 'Checked' });
      expect(store.ipa()).toMatchObject({ status: 'verified', verifiedAt: '2026-12-01T10:00:00Z' });
    });

    it('only looks the code up when the customer is new or the code was edited', async () => {
      api['lookupIpa'].mockReturnValue(
        wrap({ code: 'UF9999', status: 'not_found', source: null, reason: null, office: null }),
      );
      const store = create();

      await store.verify('uf9999', { contactId: 'c-1', savedCode: 'UF1234' });
      await store.verify('uf9999', { contactId: null, savedCode: null });

      expect(api['verifyContactIpa']).not.toHaveBeenCalled();
      expect(api['lookupIpa']).toHaveBeenCalledWith('UF9999', true);
      expect(store.ipa().status).toBe('not_found');
    });

    it('does not call the API for an empty code and forgets a result on reset', async () => {
      const store = create();

      const outcome = await store.verify('  ', { contactId: null, savedCode: null });
      expect(outcome.ok).toBe(false);
      expect(api['lookupIpa']).not.toHaveBeenCalled();

      store.showIpa('verified', null, null);
      store.resetIpa();
      expect(store.ipa().status).toBeNull();
    });

    it('keeps the refusal of a failed verification', async () => {
      api['lookupIpa'].mockReturnValue(refusal({ code: ['Invalid code'] }));
      const store = create();

      const outcome = await store.verify('UF1234', { contactId: null, savedCode: null });

      expect(outcome).toEqual({ ok: false, message: null, error: 'Invalid code' });
      expect(store.ipa().loading).toBe(false);
    });
  });
});
