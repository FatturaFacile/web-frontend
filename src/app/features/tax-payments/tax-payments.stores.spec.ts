import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TaxCredit, TaxF24Delegation, TaxPaymentsApiService } from '@core';
import {
  F24EditorStore,
  F24ListStore,
  RavvedimentoStore,
  SwissTaxStore,
  TaxCreditsStore,
  TaxpayerProfileStore,
} from './tax-payments.stores';

vi.mock('./tax-payments.util', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./tax-payments.util')>()),
  saveBlob: vi.fn(),
}));

const envelope = <T>(data: T, meta?: unknown) => of({ success: true, message: '', data, meta });
const refusal = (status = 422) => throwError(() => new HttpErrorResponse({ status, error: { code: 'invalid' } }));

const f24 = (over: Partial<TaxF24Delegation> = {}): TaxF24Delegation =>
  ({
    id: 'f1',
    reference: 'F24-1',
    status: 'draft',
    model_type: 'ordinario',
    payment_due_date: '2026-06-16',
    transmission_channel: 'cbi_home_banking',
    final_net_balance: '100.00',
    telematic_file_name: null,
    lines: [],
    ...over,
  }) as unknown as TaxF24Delegation;

describe('tax payments stores', () => {
  const api = {
    listF24: vi.fn(),
    compileF24: vi.fn(),
    deleteF24: vi.fn(),
    listTaxCodes: vi.fn(),
    getF24: vi.fn(),
    createF24: vi.fn(),
    updateF24: vi.fn(),
    validateF24: vi.fn(),
    exportF24: vi.fn(),
    downloadF24: vi.fn(),
    reconcileF24: vi.fn(),
    getCreditsDrawer: vi.fn(),
    createCredit: vi.fn(),
    deleteCredit: vi.fn(),
    simulateRavvedimento: vi.fn(),
    applyRavvedimentoToF24: vi.fn(),
    listSwissSchedules: vi.fn(),
    syncSwissSchedule: vi.fn(),
    recordSwissPayment: vi.fn(),
    attachQrBill: vi.fn(),
    generatePain001: vi.fn(),
    downloadPain001: vi.fn(),
    getProfile: vi.fn(),
    saveProfile: vi.fn(),
  };

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    TestBed.configureTestingModule({
      providers: [
        F24ListStore,
        F24EditorStore,
        TaxCreditsStore,
        RavvedimentoStore,
        SwissTaxStore,
        TaxpayerProfileStore,
        { provide: TaxPaymentsApiService, useValue: api },
      ],
    });
  });

  describe('F24ListStore', () => {
    it('loads the delegations and totals what is still to be paid', async () => {
      api.listF24.mockReturnValue(
        envelope(
          [
            f24({ id: 'a', final_net_balance: '100.00', payment_due_date: '2000-01-01' }),
            f24({ id: 'b', final_net_balance: '50.50', status: 'paid_reconciled', payment_due_date: '2000-01-01' }),
          ],
          { total: 2 },
        ),
      );
      const store = TestBed.inject(F24ListStore);
      await store.load({});

      expect(store.items().length).toBe(2);
      expect(store.totalDue()).toBe(100);
      expect(store.overdueCount()).toBe(1);
      expect(store.loading()).toBe(false);
    });

    it('keeps the problem when the list fails', async () => {
      api.listF24.mockReturnValue(refusal(500));
      const store = TestBed.inject(F24ListStore);
      await store.load();

      expect(store.error()).not.toBeNull();
      expect(store.loading()).toBe(false);
    });

    it('adds a compiled F24 and removes a deleted one', async () => {
      api.compileF24.mockReturnValue(envelope({ f24: f24({ id: 'new' }), created: true }));
      api.deleteF24.mockReturnValue(envelope(null));
      const store = TestBed.inject(F24ListStore);

      const compiled = await store.compile({ period_from: '2026-01-01', period_to: '2026-03-31' } as never);
      expect(compiled.ok).toBe(true);
      expect(store.items().map((item) => item.id)).toEqual(['new']);

      const removed = await store.remove('new');
      expect(removed.ok).toBe(true);
      expect(store.items()).toEqual([]);
    });

    it('keeps the row when the delete is refused', async () => {
      api.listF24.mockReturnValue(envelope([f24({ id: 'a' })]));
      api.deleteF24.mockReturnValue(refusal());
      const store = TestBed.inject(F24ListStore);
      await store.load();
      const removed = await store.remove('a');

      expect(removed.ok).toBe(false);
      expect(removed.problem).not.toBeNull();
      expect(store.items().length).toBe(1);
    });
  });

  describe('F24EditorStore', () => {
    it('starts a new F24 with one erario line and marks edits as dirty', () => {
      const store = TestBed.inject(F24EditorStore);
      store.startNew();
      expect(store.lines().length).toBe(1);
      expect(store.dirty()).toBe(false);

      store.addLine('inps');
      store.updateLine(0, { tax_code: '6001', debit_amount: '10.00' });
      expect(store.lines().length).toBe(2);
      expect(store.lines()[0].tax_code).toBe('6001');
      expect(store.dirty()).toBe(true);

      store.removeLine(1);
      expect(store.lines().length).toBe(1);
    });

    it('forces the Entratel channel as soon as a credit offset is present', () => {
      const store = TestBed.inject(F24EditorStore);
      store.startNew();
      store.updateLine(0, { credit_amount: '25.00' });

      expect(store.entratelForced()).toBe(true);
      expect(store.channel()).toBe('ade_f24_entratel');
    });

    it('applies a credit of the drawer as an offset row', () => {
      const store = TestBed.inject(F24EditorStore);
      store.startNew();
      store.applyCredit({ id: 'c1', tax_code: '6099', credit_year: 2025 } as TaxCredit, '40.00', 'erario');

      const row = store.lines()[1];
      expect(row.credit_amount).toBe('40.00');
      expect(row.tax_credit_id).toBe('c1');
      expect(row.reference_year).toBe('2025');
    });

    it('creates the F24 on save and adopts the saved lines', async () => {
      api.createF24.mockReturnValue(envelope(f24({ id: 'f9', lines: [] })));
      const store = TestBed.inject(F24EditorStore);
      store.startNew();
      const outcome = await store.save();

      expect(outcome.ok).toBe(true);
      expect(api.createF24).toHaveBeenCalledOnce();
      expect(store.f24()?.id).toBe('f9');
      expect(store.dirty()).toBe(false);
      expect(store.busy()).toBe(false);
    });

    it('updates an existing F24 instead of creating a new one', async () => {
      api.getF24.mockReturnValue(envelope({ f24: f24({ id: 'f1' }), issues: [] }));
      api.updateF24.mockReturnValue(envelope(f24({ id: 'f1', status: 'validated' })));
      const store = TestBed.inject(F24EditorStore);
      await store.load('f1');
      await store.save();

      expect(api.updateF24).toHaveBeenCalledWith('f1', expect.objectContaining({ model_type: 'ordinario' }));
      expect(api.createF24).not.toHaveBeenCalled();
      expect(store.editable()).toBe(true);
    });

    it('locks the editor once the F24 is exported', async () => {
      api.getF24.mockReturnValue(envelope({ f24: f24({ status: 'exported' }), issues: [] }));
      const store = TestBed.inject(F24EditorStore);
      await store.load('f1');

      expect(store.editable()).toBe(false);
    });

    it('keeps the issues returned by the validation', async () => {
      api.getF24.mockReturnValue(envelope({ f24: f24(), issues: [] }));
      api.validateF24.mockReturnValue(
        envelope({ f24: f24({ status: 'draft' }), valid: false, issues: [{ code: 'X', severity: 'error' }] }),
      );
      const store = TestBed.inject(F24EditorStore);
      await store.load('f1');
      const outcome = await store.validate();

      expect(outcome.value?.valid).toBe(false);
      expect(store.issues().length).toBe(1);
    });

    it('refuses to validate, export or download without a saved F24', async () => {
      const store = TestBed.inject(F24EditorStore);
      store.startNew();

      expect((await store.validate()).ok).toBe(false);
      expect((await store.export()).ok).toBe(false);
      expect((await store.download('pdf')).ok).toBe(false);
      expect((await store.reconcile({} as never)).ok).toBe(false);
    });

    it('loads the tax code catalog only once', async () => {
      api.listTaxCodes.mockReturnValue(envelope([{ code: '6001' }]));
      const store = TestBed.inject(F24EditorStore);
      await store.loadCatalog();
      await store.loadCatalog();

      expect(api.listTaxCodes).toHaveBeenCalledOnce();
      expect(store.catalogByCode().get('6001')).toBeDefined();
    });
  });

  describe('TaxCreditsStore', () => {
    it('lists only the credits with a residual amount as available', async () => {
      api.getCreditsDrawer.mockReturnValue(
        envelope({ credits: [{ id: 'a', residual_amount: '10.00' }, { id: 'b', residual_amount: '0.00' }] }),
      );
      const store = TestBed.inject(TaxCreditsStore);
      await store.load();

      expect(store.credits().length).toBe(2);
      expect(store.available().map((credit) => credit.id)).toEqual(['a']);
    });

    it('reloads the drawer after a credit is created or deleted', async () => {
      api.getCreditsDrawer.mockReturnValue(envelope({ credits: [] }));
      api.createCredit.mockReturnValue(envelope({ id: 'a' }));
      api.deleteCredit.mockReturnValue(envelope(null));
      const store = TestBed.inject(TaxCreditsStore);

      await store.create({} as never);
      await store.remove('a');
      expect(api.getCreditsDrawer).toHaveBeenCalledTimes(2);
    });
  });

  describe('RavvedimentoStore', () => {
    it('stores the simulation and exposes its yearly segments', async () => {
      api.simulateRavvedimento.mockReturnValue(
        envelope({ interest_breakdown_by_year: [{ year: 2025, segments: [{ days: 10 }, { days: 5 }] }] }),
      );
      const store = TestBed.inject(RavvedimentoStore);
      const outcome = await store.simulate({} as never);

      expect(outcome.ok).toBe(true);
      expect(store.years().length).toBe(1);
      expect(store.segments().length).toBe(2);
      expect(store.simulating()).toBe(false);

      store.reset();
      expect(store.simulation()).toBeNull();
    });

    it('keeps the refusal of the API and clears the previous simulation', async () => {
      api.simulateRavvedimento.mockReturnValue(refusal());
      const store = TestBed.inject(RavvedimentoStore);
      const outcome = await store.simulate({} as never);

      expect(outcome.ok).toBe(false);
      expect(store.error()).not.toBeNull();
      expect(store.simulation()).toBeNull();
    });

    it('offers only the payable, non-ravvedimento tax codes', async () => {
      api.listTaxCodes.mockReturnValue(
        envelope([
          { code: '6001', allowed_debit: true, is_ravvedimento_code: false },
          { code: '8901', allowed_debit: true, is_ravvedimento_code: true },
          { code: '6099', allowed_debit: false, is_ravvedimento_code: false },
        ]),
      );
      const store = TestBed.inject(RavvedimentoStore);
      await store.loadCatalog();

      expect(store.payableCodes().map((entry) => entry.code)).toEqual(['6001']);
    });
  });

  describe('SwissTaxStore', () => {
    it('filters the schedules by authority level and upserts a synced one', async () => {
      api.listSwissSchedules.mockReturnValue(
        envelope([
          { id: 's1', authority_level: 'federal_direct_tax_ifd' },
          { id: 's2', authority_level: 'cantonal_and_municipal_tax' },
        ]),
      );
      api.syncSwissSchedule.mockReturnValue(envelope({ id: 's3', authority_level: 'federal_direct_tax_ifd' }));
      const store = TestBed.inject(SwissTaxStore);
      await store.load();
      expect(store.byAuthority()('federal_direct_tax_ifd').length).toBe(1);

      await store.sync({} as never);
      expect(store.byAuthority()('federal_direct_tax_ifd').length).toBe(2);
      expect(store.busy()).toBe(false);
    });

    it('replaces a schedule when a payment is recorded', async () => {
      api.listSwissSchedules.mockReturnValue(envelope([{ id: 's1', status: 'open', authority_level: 'federal_direct_tax_ifd' }]));
      api.recordSwissPayment.mockReturnValue(envelope({ id: 's1', status: 'paid', authority_level: 'federal_direct_tax_ifd' }));
      const store = TestBed.inject(SwissTaxStore);
      await store.load();
      await store.pay('s1', {} as never);

      expect(store.schedules().length).toBe(1);
      expect((store.schedules()[0] as unknown as { status: string }).status).toBe('paid');
    });

    it('keeps the last pain.001 export after the file is generated and saved', async () => {
      api.generatePain001.mockReturnValue(envelope({ id: 'p1', message_id: 'MSG1' }));
      api.downloadPain001.mockReturnValue(of(new Blob(['<xml/>'])));
      const store = TestBed.inject(SwissTaxStore);
      const outcome = await store.generatePain001('s1', {} as never);

      expect(outcome.ok).toBe(true);
      expect(store.lastExport()?.id).toBe('p1');
    });

    it('does not lose the previous export when the generation fails', async () => {
      api.generatePain001.mockReturnValue(refusal());
      const store = TestBed.inject(SwissTaxStore);
      const outcome = await store.generatePain001('s1', {} as never);

      expect(outcome.ok).toBe(false);
      expect(store.lastExport()).toBeNull();
    });
  });

  describe('TaxpayerProfileStore', () => {
    it('loads and saves the profile', async () => {
      api.getProfile.mockReturnValue(envelope({ fiscal_code: 'AAA' }));
      api.saveProfile.mockReturnValue(envelope({ fiscal_code: 'BBB' }));
      const store = TestBed.inject(TaxpayerProfileStore);
      await store.load();
      expect((store.profile() as unknown as { fiscal_code: string }).fiscal_code).toBe('AAA');

      const outcome = await store.save({});
      expect(outcome.ok).toBe(true);
      expect((store.profile() as unknown as { fiscal_code: string }).fiscal_code).toBe('BBB');
    });

    it('keeps the problem when the profile cannot be loaded', async () => {
      api.getProfile.mockReturnValue(refusal(500));
      const store = TestBed.inject(TaxpayerProfileStore);
      await store.load();

      expect(store.error()).not.toBeNull();
      expect(store.profile()).toBeNull();
    });
  });
});
