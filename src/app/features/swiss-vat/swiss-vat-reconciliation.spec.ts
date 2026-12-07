import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PermissionsService, QuadraturaReport, SwissVatApiService } from '@core';
import { SwissVatReconciliationComponent } from './swiss-vat-reconciliation.component';
import { SwissVatReturnsComponent } from './swiss-vat-returns.component';
import { SwissVatStore } from './swiss-vat.store';

const report = (passed: boolean): QuadraturaReport =>
  ({ passed, blockers_count: passed ? 0 : 1, warnings_count: 0, checks: [], blockers: [], warnings: [] }) as QuadraturaReport;

describe('Swiss VAT reconciliation and returns pages', () => {
  const reconciliation = signal<unknown>(null);
  const store = {
    saving: signal(false),
    loading: signal(false),
    selectedReturn: signal<unknown>({ id: 'r1', status: 'calculated' }),
    reconciliation,
    xmlValidation: signal<unknown>(null),
    exports: signal<unknown[]>([]),
    returns: signal<unknown[]>([]),
    config: signal<unknown>(null),
    loadReconciliationWorkspace: vi.fn(),
    loadReturns: vi.fn(),
    validateXml: vi.fn(),
    finalizeReturn: vi.fn(),
    exportXml: vi.fn(),
  };
  const api = { downloadExportXml: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    reconciliation.set(null);
    store.loadReconciliationWorkspace.mockResolvedValue(undefined);
    store.loadReturns.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SwissVatStore, useValue: store },
        { provide: SwissVatApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        { provide: PermissionsService, useValue: { hasAccess: () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', 'r1']]) } } },
      ],
    });
  });

  describe('reconciliation page', () => {
    interface View {
      canFinalize(): boolean;
      validateXml(): Promise<void>;
      finalize(): Promise<void>;
      exportXml(): Promise<void>;
    }

    it('loads the reconciliation workspace of the route return', async () => {
      const fixture = TestBed.createComponent(SwissVatReconciliationComponent);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(store.loadReconciliationWorkspace).toHaveBeenCalledWith('r1');
    });

    it('allows finalizing and exporting only with a passing quadratura', () => {
      const view = TestBed.createComponent(SwissVatReconciliationComponent).componentInstance as unknown as View;
      expect(view.canFinalize()).toBe(false);
      reconciliation.set({ quadratura_report: report(false), quadratura_passed: false, box_schedule: [] });
      expect(view.canFinalize()).toBe(false);
      reconciliation.set({ quadratura_report: report(true), quadratura_passed: true, box_schedule: [] });
      expect(view.canFinalize()).toBe(true);
    });

    it('confirms a valid XML and reports an invalid one', async () => {
      const view = TestBed.createComponent(SwissVatReconciliationComponent).componentInstance as unknown as View;
      store.validateXml.mockResolvedValueOnce({ valid: true });
      await view.validateXml();
      expect(message.success).toHaveBeenCalledOnce();

      store.validateXml.mockResolvedValueOnce({ valid: false });
      await view.validateXml();
      expect(message.error).toHaveBeenCalledOnce();
    });

    it('finalizes the return', async () => {
      const fixture = TestBed.createComponent(SwissVatReconciliationComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      store.finalizeReturn.mockResolvedValue({});
      await (fixture.componentInstance as unknown as View).finalize();

      expect(store.finalizeReturn).toHaveBeenCalledWith('r1');
      expect(message.success).toHaveBeenCalled();
    });

    it('exports the XML and downloads the generated file', async () => {
      const urlApi = URL as unknown as { createObjectURL: () => string; revokeObjectURL: () => void };
      urlApi.createObjectURL = vi.fn(() => 'blob:x');
      urlApi.revokeObjectURL = vi.fn();
      const fixture = TestBed.createComponent(SwissVatReconciliationComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      store.exportXml.mockResolvedValue({ id: 'e1', file_name: 'vat.xml' });
      api.downloadExportXml.mockReturnValue(of(new Blob(['<x/>'])));
      await (fixture.componentInstance as unknown as View).exportXml();

      expect(store.exportXml).toHaveBeenCalledWith('r1');
      expect(api.downloadExportXml).toHaveBeenCalledWith('e1');
    });
  });

  describe('returns page', () => {
    it('loads the returns and hosts the wizard', async () => {
      const fixture = TestBed.createComponent(SwissVatReturnsComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(store.loadReturns).toHaveBeenCalled();
      expect((fixture.nativeElement as HTMLElement).querySelector('app-swiss-vat-return-wizard')).not.toBeNull();
    });

    it('offers to continue a return in the wizard unless it was submitted', async () => {
      store.returns.set([
        { id: 'a', status: 'calculated', period_label: 'Q1', currency: 'CHF', accounting_method: 'effective', box_510_credit_amount: '0', quadratura_passed: true },
        { id: 'b', status: 'submitted', period_label: 'Q2', currency: 'CHF', accounting_method: 'effective', box_510_credit_amount: '0', quadratura_passed: true },
      ]);
      const fixture = TestBed.createComponent(SwissVatReturnsComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="ch-vat-continue-btn"]').length).toBe(1);
      store.returns.set([]);
    });
  });
});
