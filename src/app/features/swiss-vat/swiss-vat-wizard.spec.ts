import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PermissionsService, QuadraturaReport, SwissVatApiService, SwissVatReturn } from '@core';
import { icons } from '../../icons-provider';
import { SwissVatReturnWizardComponent } from './swiss-vat-return-wizard.component';
import { SwissVatStore } from './swiss-vat.store';
import { canAdvanceFromValidation, SWISS_VAT_WIZARD_STEPS, wizardStepForStatus } from './swiss-vat.util';

const report = (over: Partial<QuadraturaReport> = {}): QuadraturaReport =>
  ({ passed: true, blockers_count: 0, checks: [], ...over }) as unknown as QuadraturaReport;

const returnRow = (over: Partial<SwissVatReturn> = {}): SwissVatReturn =>
  ({
    id: 'r1',
    period_label: 'Q1 2026',
    currency: 'CHF',
    status: 'calculated',
    box_500_payable_amount: '120.00',
    ...over,
  }) as unknown as SwissVatReturn;

describe('swiss VAT wizard helpers', () => {
  it('lists the five wizard steps in order', () => {
    expect([...SWISS_VAT_WIZARD_STEPS]).toEqual(['period', 'calculate', 'validate', 'finalize', 'export']);
  });

  it('resumes an existing return at the step that matches its status', () => {
    expect(wizardStepForStatus('draft')).toBe(2);
    expect(wizardStepForStatus('calculated')).toBe(2);
    expect(wizardStepForStatus('validated')).toBe(3);
    expect(wizardStepForStatus('finalized')).toBe(4);
    expect(wizardStepForStatus('submitted')).toBe(4);
  });

  it('allows leaving the validation step only with a passing quadratura and a valid XML', () => {
    expect(canAdvanceFromValidation(report(), { valid: true })).toBe(true);
    expect(canAdvanceFromValidation(report(), { valid: false })).toBe(false);
    expect(canAdvanceFromValidation(report(), null)).toBe(false);
    expect(canAdvanceFromValidation(report({ passed: false }), { valid: true })).toBe(false);
    expect(canAdvanceFromValidation(report({ blockers_count: 2 }), { valid: true })).toBe(false);
    expect(canAdvanceFromValidation(null, { valid: true })).toBe(false);
  });
});

describe('SwissVatReturnWizardComponent', () => {
  const reconciliation = signal<{ quadratura_report: QuadraturaReport; quadratura_passed: boolean } | null>(null);
  const xmlValidation = signal<{ valid: boolean; errors: string[] } | null>(null);
  const store = {
    saving: signal(false),
    reconciliation,
    xmlValidation,
    calculateReturn: vi.fn(),
    loadReconciliationWorkspace: vi.fn(),
    validateXml: vi.fn(),
    finalizeReturn: vi.fn(),
    exportXml: vi.fn(),
  };
  const api = { downloadExportXml: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn(), info: vi.fn() };

  beforeEach(() => {
    Object.values(store).forEach((value) => {
      if (typeof value === 'function' && 'mockReset' in value) {
        (value as ReturnType<typeof vi.fn>).mockReset();
      }
    });
    api.downloadExportXml.mockReset();
    message.success.mockReset();
    message.error.mockReset();
    reconciliation.set(null);
    xmlValidation.set(null);
    store.loadReconciliationWorkspace.mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        { provide: SwissVatStore, useValue: store },
        { provide: SwissVatApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
        { provide: PermissionsService, useValue: { hasAccess: () => true } },
      ],
    });
  });

  function create(): { fixture: ReturnType<typeof TestBed.createComponent<SwissVatReturnWizardComponent>>; host: HTMLElement } {
    const fixture = TestBed.createComponent(SwissVatReturnWizardComponent);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }

  it('starts on the period step and shows the five steps', () => {
    const { fixture, host } = create();
    expect(fixture.componentInstance.step()).toBe(0);
    expect(host.querySelector('nz-steps')).not.toBeNull();
    expect(host.querySelectorAll('nz-step').length).toBe(5);
    expect(host.querySelector('[data-testid="ch-vat-year"]')).not.toBeNull();
  });

  it('keeps the period within the range of the chosen frequency', () => {
    const { fixture } = create();
    const wizard = fixture.componentInstance;
    wizard.periodNumber.set(4);
    wizard.onFrequencyChange('semiannual');
    expect(wizard.periodNumber()).toBe(2);
    wizard.onFrequencyChange('monthly');
    expect(wizard.maxPeriod()).toBe(12);
  });

  it('pre-selects frequency and method from the configuration', () => {
    const { fixture } = create();
    fixture.componentInstance.applyConfig('semiannual', 'saldosteuersatz');
    expect(fixture.componentInstance.periodType()).toBe('semiannual');
    expect(fixture.componentInstance.method()).toBe('saldosteuersatz');
  });

  it('calculates the period and moves on to the validation step', async () => {
    store.calculateReturn.mockResolvedValue(returnRow());
    const { fixture } = create();
    const wizard = fixture.componentInstance;
    wizard.goTo(1);
    await wizard.calculate();

    expect(store.calculateReturn).toHaveBeenCalledWith(
      expect.objectContaining({ period_type: 'quarterly', period_number: 1, accounting_method: 'effective' }),
    );
    expect(store.loadReconciliationWorkspace).toHaveBeenCalledWith('r1');
    expect(wizard.step()).toBe(2);
    expect(wizard.returnRow()?.id).toBe('r1');
  });

  it('reports a failed calculation and stays on the calculate step', async () => {
    store.calculateReturn.mockRejectedValue(new Error('boom'));
    const { fixture } = create();
    const wizard = fixture.componentInstance;
    wizard.goTo(1);
    await wizard.calculate();

    expect(message.error).toHaveBeenCalled();
    expect(wizard.step()).toBe(1);
  });

  it('blocks the validation step until quadratura and XSD pass', async () => {
    const { fixture } = create();
    const wizard = fixture.componentInstance;
    expect(wizard.canAdvance()).toBe(false);

    reconciliation.set({ quadratura_report: report(), quadratura_passed: true });
    expect(wizard.canAdvance()).toBe(false);
    xmlValidation.set({ valid: true, errors: [] });
    expect(wizard.canAdvance()).toBe(true);
  });

  it('validates the XML of the selected return', async () => {
    store.validateXml.mockResolvedValue({ valid: true });
    const { fixture } = create();
    const wizard = fixture.componentInstance;
    wizard.returnRow.set(returnRow());
    await wizard.validate();

    expect(store.validateXml).toHaveBeenCalledWith('r1');
    expect(message.success).toHaveBeenCalled();
  });

  it('finalizes and moves to the export step', async () => {
    store.finalizeReturn.mockResolvedValue(returnRow({ status: 'finalized' }));
    const { fixture } = create();
    const wizard = fixture.componentInstance;
    wizard.returnRow.set(returnRow());
    await wizard.finalize();

    expect(store.finalizeReturn).toHaveBeenCalledWith('r1');
    expect(wizard.step()).toBe(4);
    expect(wizard.returnRow()?.status).toBe('finalized');
  });

  it('exports the SuisseTax XML and offers it as a download', async () => {
    const urlApi = URL as unknown as { createObjectURL: () => string; revokeObjectURL: () => void };
    urlApi.createObjectURL = vi.fn(() => 'blob:x');
    urlApi.revokeObjectURL = vi.fn();
    store.exportXml.mockResolvedValue({ id: 'e1', file_name: 'ch-vat.xml' });
    api.downloadExportXml.mockReturnValue(of(new Blob(['<xml/>'])));
    const { fixture } = create();
    const wizard = fixture.componentInstance;
    wizard.returnRow.set(returnRow({ status: 'finalized' }));
    await wizard.exportXml();

    expect(store.exportXml).toHaveBeenCalledWith('r1');
    expect(api.downloadExportXml).toHaveBeenCalledWith('e1');
    expect(message.success).toHaveBeenCalled();
  });

  it('resumes a finalized return directly on the export step', async () => {
    const { fixture } = create();
    await fixture.componentInstance.resume(returnRow({ status: 'finalized' }));
    expect(fixture.componentInstance.step()).toBe(4);
  });

  it('restarts from the period step', () => {
    const { fixture } = create();
    const wizard = fixture.componentInstance;
    wizard.returnRow.set(returnRow());
    wizard.goTo(3);
    wizard.restart();
    expect(wizard.step()).toBe(0);
    expect(wizard.returnRow()).toBeNull();
  });
});
