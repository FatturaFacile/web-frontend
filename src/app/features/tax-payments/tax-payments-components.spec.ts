import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TaxF24Delegation, TaxPaymentsApiService } from '@core';
import { icons } from '../../icons-provider';
import { F24EditorComponent } from './f24-editor.component';
import { F24ListComponent } from './f24-list.component';
import { RavvedimentoPanelComponent } from './ravvedimento-panel.component';
import { SwissSchedulePanelComponent } from './swiss-schedule-panel.component';

const envelope = <T>(data: T, meta?: unknown) => of({ success: true, message: '', data, meta });
const refusal = (detail = 'refused') =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'invalid', detail } }));

const f24 = (over: Partial<TaxF24Delegation> = {}): TaxF24Delegation =>
  ({
    id: 'f1',
    reference: 'F24-1',
    status: 'draft',
    model_type: 'ordinario',
    payment_due_date: '2099-06-16',
    transmission_channel: 'cbi_home_banking',
    final_net_balance: '100.00',
    lines: [],
    ...over,
  }) as unknown as TaxF24Delegation;

type Loose = Record<string, unknown>;
const loose = (instance: unknown): Loose => instance as Loose;

describe('tax payments components', () => {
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
    getProfile: vi.fn(),
    simulateRavvedimento: vi.fn(),
    applyRavvedimentoToF24: vi.fn(),
    listSwissSchedules: vi.fn(),
    getSwissSchedule: vi.fn(),
    syncSwissSchedule: vi.fn(),
    recordSwissPayment: vi.fn(),
    attachQrBill: vi.fn(),
    generatePain001: vi.fn(),
    downloadPain001: vi.fn(),
  };
  const params = new BehaviorSubject(new Map<string, string>());

  beforeEach(() => {
    vi.clearAllMocks();
    params.next(new Map());
    api.listF24.mockReturnValue(envelope([f24()], { total: 1 }));
    api.listTaxCodes.mockReturnValue(envelope([]));
    api.getProfile.mockReturnValue(envelope({}));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: TaxPaymentsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: params, snapshot: { paramMap: new Map() } },
        },
      ],
    });
  });

  describe('F24ListComponent', () => {
    it('loads the delegations on open and shows the KPIs', async () => {
      const fixture = TestBed.createComponent(F24ListComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api.listF24).toHaveBeenCalled();
      expect((fixture.nativeElement as HTMLElement).querySelector('[data-test="kpis"]')).not.toBeNull();
    });

    it('lists quarterly periods one to four and months one to twelve', () => {
      const view = loose(TestBed.createComponent(F24ListComponent).componentInstance);
      view['periodType'] = 'quarter';
      expect((view['periodOptions'] as () => number[])()).toEqual([1, 2, 3, 4]);
      view['periodType'] = 'month';
      expect((view['periodOptions'] as () => number[])().length).toBe(12);
    });

    it('refuses to compile without a source', async () => {
      const view = loose(TestBed.createComponent(F24ListComponent).componentInstance);
      (view['selected'] as { set(v: unknown[]): void }).set([]);
      await (view['compile'] as () => Promise<void>)();

      expect(api.compileF24).not.toHaveBeenCalled();
      expect((view['feedback'] as () => { type: string })().type).toBe('error');
    });

    it('opens the compiled F24 in the editor', async () => {
      api.compileF24.mockReturnValue(envelope({ f24: f24({ id: 'new' }), warnings: [] }));
      const fixture = TestBed.createComponent(F24ListComponent);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const view = loose(fixture.componentInstance);
      await (view['compile'] as () => Promise<void>)();

      expect(api.compileF24).toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith(['/tax-payments/f24', 'new']);
    });

    it('warns when the offsets were blocked and still opens the F24', async () => {
      api.compileF24.mockReturnValue(envelope({ f24: f24({ id: 'new' }), warnings: ['offsets_blocked'] }));
      const fixture = TestBed.createComponent(F24ListComponent);
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const view = loose(fixture.componentInstance);
      await (view['compile'] as () => Promise<void>)();

      expect((view['feedback'] as () => { type: string })().type).toBe('warning');
    });

    it('shows the refusal when the compilation fails', async () => {
      api.compileF24.mockReturnValue(refusal('no data'));
      const fixture = TestBed.createComponent(F24ListComponent);
      const view = loose(fixture.componentInstance);
      await (view['compile'] as () => Promise<void>)();

      expect((view['feedback'] as () => { type: string; text: string | null })()).toMatchObject({ type: 'error', text: 'no data' });
    });

    it('reports a refused delete', async () => {
      api.deleteF24.mockReturnValue(refusal());
      const fixture = TestBed.createComponent(F24ListComponent);
      const view = loose(fixture.componentInstance);
      await (view['remove'] as (item: TaxF24Delegation) => Promise<void>)(f24());

      expect((view['feedback'] as () => { type: string })().type).toBe('error');
    });
  });

  describe('F24EditorComponent', () => {
    it('starts a new F24 with an empty erario line', () => {
      const fixture = TestBed.createComponent(F24EditorComponent);
      fixture.detectChanges();

      expect(api.getF24).not.toHaveBeenCalled();
      expect(loose(fixture.componentInstance)['store']).toBeDefined();
      expect(((loose(fixture.componentInstance)['store'] as { lines(): unknown[] }).lines()).length).toBe(1);
    });

    it('loads an existing F24 from the route', () => {
      params.next(new Map([['id', 'f1']]));
      api.getF24.mockReturnValue(envelope({ f24: f24(), issues: [] }));
      const fixture = TestBed.createComponent(F24EditorComponent);
      fixture.detectChanges();

      expect(api.getF24).toHaveBeenCalledWith('f1');
    });

    it('saves a new F24 and navigates to its page', async () => {
      api.createF24.mockReturnValue(envelope(f24({ id: 'f9' })));
      const fixture = TestBed.createComponent(F24EditorComponent);
      fixture.detectChanges();
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      await (loose(fixture.componentInstance)['save'] as () => Promise<void>)();

      expect(navigate).toHaveBeenCalledWith(['/tax-payments/f24', 'f9'], { replaceUrl: true });
      expect((loose(fixture.componentInstance)['feedback'] as () => { type: string })().type).toBe('success');
    });

    it('shows the refusal when the save fails', async () => {
      api.createF24.mockReturnValue(refusal('bad line'));
      const fixture = TestBed.createComponent(F24EditorComponent);
      fixture.detectChanges();
      await (loose(fixture.componentInstance)['save'] as () => Promise<void>)();

      expect((loose(fixture.componentInstance)['feedback'] as () => { type: string; text: string })()).toMatchObject({ type: 'error', text: 'bad line' });
    });

    it('warns when the validation finds issues', async () => {
      params.next(new Map([['id', 'f1']]));
      api.getF24.mockReturnValue(envelope({ f24: f24(), issues: [] }));
      api.validateF24.mockReturnValue(envelope({ f24: f24(), valid: false, issues: [{ code: 'X' }] }));
      const fixture = TestBed.createComponent(F24EditorComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      await (loose(fixture.componentInstance)['validate'] as () => Promise<void>)();

      expect((loose(fixture.componentInstance)['feedback'] as () => { type: string })().type).toBe('warning');
    });

    it('caps an inserted credit to the net balance of the F24', () => {
      const fixture = TestBed.createComponent(F24EditorComponent);
      fixture.detectChanges();
      const store = loose(fixture.componentInstance)['store'] as {
        updateLine(i: number, p: object): void;
        lines(): { credit_amount: string }[];
      };
      store.updateLine(0, { tax_code: '6001', debit_amount: '50.00' });
      (loose(fixture.componentInstance)['insertCredit'] as (e: object) => void)({
        credit: { id: 'c1', tax_code: '6099', credit_year: 2025, residual_amount: '200.00' },
        amount: '200.00',
        section: 'erario',
      });

      expect(store.lines()[1].credit_amount).toBe('50.00');
    });

    it('reports a failed export', async () => {
      params.next(new Map([['id', 'f1']]));
      api.getF24.mockReturnValue(envelope({ f24: f24(), issues: [] }));
      api.exportF24.mockReturnValue(refusal());
      const fixture = TestBed.createComponent(F24EditorComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      await (loose(fixture.componentInstance)['exportPackage'] as () => Promise<void>)();

      expect((loose(fixture.componentInstance)['feedback'] as () => { type: string })().type).toBe('error');
    });
  });

  describe('RavvedimentoPanelComponent', () => {
    function create(inputs: Record<string, unknown> = {}) {
      const fixture = TestBed.createComponent(RavvedimentoPanelComponent);
      for (const [key, value] of Object.entries(inputs)) {
        fixture.componentRef.setInput(key, value);
      }
      fixture.detectChanges();
      return { fixture, view: loose(fixture.componentInstance) };
    }

    it('asks to fill the form before simulating', async () => {
      const { view } = create();
      await (view['simulate'] as () => Promise<void>)();

      expect(api.simulateRavvedimento).not.toHaveBeenCalled();
      expect((view['feedback'] as () => { type: string })().type).toBe('error');
    });

    it('simulates with the entered data', async () => {
      api.simulateRavvedimento.mockReturnValue(envelope({ interest_breakdown_by_year: [] }));
      const { view } = create();
      view['code'] = '6001';
      view['amount'] = '100.00';
      view['dueDate'] = '2026-01-16';
      await (view['simulate'] as () => Promise<void>)();

      expect(api.simulateRavvedimento).toHaveBeenCalledWith(
        expect.objectContaining({ original_tax_code: '6001', original_tax_amount: '100.00', original_due_date: '2026-01-16' }),
      );
    });

    it('loads the draft F24 targets only in the inline mode', () => {
      create();
      expect(api.listF24).not.toHaveBeenCalled();
      create({ inline: true });
      expect(api.listF24).toHaveBeenCalledWith({ status: 'draft' });
    });

    it('applies the ravvedimento to the F24 and emits it', async () => {
      api.applyRavvedimentoToF24.mockReturnValue(envelope(f24({ id: 'f1' })));
      const { fixture, view } = create({ f24Id: 'f1' });
      const applied = vi.fn();
      fixture.componentInstance.applied.subscribe(applied);
      view['code'] = '6001';
      view['amount'] = '100.00';
      view['dueDate'] = '2026-01-16';
      await (view['apply'] as () => Promise<void>)();

      expect(api.applyRavvedimentoToF24).toHaveBeenCalledWith('f1', expect.any(Object));
      expect(applied).toHaveBeenCalled();
    });

    it('does not apply without a target F24', async () => {
      const { view } = create();
      view['code'] = '6001';
      view['amount'] = '100.00';
      view['dueDate'] = '2026-01-16';
      await (view['apply'] as () => Promise<void>)();

      expect(api.applyRavvedimentoToF24).not.toHaveBeenCalled();
    });

    it('shows the refusal when the ravvedimento cannot be applied', async () => {
      api.applyRavvedimentoToF24.mockReturnValue(refusal('closed'));
      const { view } = create({ f24Id: 'f1' });
      view['code'] = '6001';
      view['amount'] = '100.00';
      view['dueDate'] = '2026-01-16';
      await (view['apply'] as () => Promise<void>)();

      expect((view['feedback'] as () => { type: string; text: string })()).toMatchObject({ type: 'error', text: 'closed' });
    });
  });

  describe('SwissSchedulePanelComponent', () => {
    const schedule = (over: object = {}) => ({
      id: 's1',
      authority_level: 'federal_direct_tax_ifd',
      tax_year: new Date().getFullYear(),
      vat_method: null,
      estimated_balance_delta: '0',
      paid_advances_total: '0',
      estimated_final_tax_liability: '0',
      installments: [],
      ...over,
    });

    function create() {
      const fixture = TestBed.createComponent(SwissSchedulePanelComponent);
      fixture.componentRef.setInput('authority', 'federal_direct_tax_ifd');
      fixture.detectChanges();
      return { fixture, view: loose(fixture.componentInstance) };
    }

    beforeEach(() => {
      api.listSwissSchedules.mockReturnValue(envelope([schedule()]));
      api.getSwissSchedule.mockReturnValue(envelope({ issues: [{ code: 'I1' }] }));
    });

    it('loads the schedules of the year for the authority and the issues of the one in view', async () => {
      const { fixture } = create();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api.listSwissSchedules).toHaveBeenCalledWith(expect.objectContaining({ authority_level: 'federal_direct_tax_ifd' }));
      expect(api.getSwissSchedule).toHaveBeenCalledWith('s1');
    });

    it('syncs the schedule with the canton for cantonal taxes and without it for VAT', async () => {
      api.syncSwissSchedule.mockReturnValue(envelope(schedule()));
      const { view } = create();
      await (view['sync'] as () => Promise<void>)();

      expect(api.syncSwissSchedule).toHaveBeenCalledWith(expect.objectContaining({ canton_code: 'TI', vat_method: null }));
      expect((view['feedback'] as () => { type: string })().type).toBe('success');
    });

    it('reports a failed sync', async () => {
      api.syncSwissSchedule.mockReturnValue(refusal());
      const { view } = create();
      await (view['sync'] as () => Promise<void>)();

      expect((view['feedback'] as () => { type: string })().type).toBe('error');
    });

    it('selects and unselects installments for the pain.001 file', () => {
      const { view } = create();
      const select = (id: string, checked: boolean) =>
        (view['select'] as (id: string, checked: boolean) => void).call(view, id, checked);
      select('i1', true);
      select('i1', true);
      select('i2', true);
      select('i1', false);

      expect((view['selected'] as () => string[])()).toEqual(['i2']);
    });

    it('does not attach an empty QR-bill payload', async () => {
      const { view } = create();
      (view['openQr'] as (i: object) => void)({ id: 'i1' });
      await (view['attachQr'] as () => Promise<void>)();

      expect(api.attachQrBill).not.toHaveBeenCalled();
    });

    it('records a payment for the installment', async () => {
      api.recordSwissPayment.mockReturnValue(envelope(schedule()));
      const { fixture, view } = create();
      await fixture.whenStable();
      (view['openPay'] as (i: object) => void)({ id: 'i1', billed_amount: '100.00', paid_amount: '40.00' });
      await (view['pay'] as () => Promise<void>)();

      expect(api.recordSwissPayment).toHaveBeenCalledWith('s1', expect.objectContaining({ installment_id: 'i1', paid_amount: '60.00' }));
      expect((view['payTarget'] as () => unknown)()).toBeNull();
    });

    it('generates the pain.001 file for the selected installments', async () => {
      api.generatePain001.mockReturnValue(envelope({ id: 'p1', message_id: 'MSG' }));
      api.downloadPain001.mockReturnValue(of(new Blob(['<x/>'])));
      const urlApi = URL as unknown as { createObjectURL: () => string; revokeObjectURL: () => void };
      urlApi.createObjectURL = vi.fn(() => 'blob:x');
      urlApi.revokeObjectURL = vi.fn();
      const { view } = create();
      (view['select'] as (id: string, checked: boolean) => void)('i1', true);
      await (view['generatePain'] as (id: string) => Promise<void>)('s1');

      expect(api.generatePain001).toHaveBeenCalledWith('s1', expect.objectContaining({ version: '09', installment_ids: ['i1'] }));
      expect((view['feedback'] as () => { type: string })().type).toBe('success');
    });
  });
});
