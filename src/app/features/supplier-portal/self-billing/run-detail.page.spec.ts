import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, problemError, screenProviders } from '../../../../testing/supplier-portal';
import { RunDetailPageComponent } from './run-detail.page';

const run = (patch: Record<string, unknown> = {}) => ({
  id: 'run-1',
  agreementId: 'ag-1',
  agreementNumber: 'AG-1',
  supplierName: 'Alfa Srl',
  status: 'GENERATED',
  fiscalRegime: 'IT',
  documentNumber: 'SB/0001',
  documentDate: '2028-04-01',
  periodFrom: '2028-03-01',
  periodTo: '2028-03-31',
  currency: 'EUR',
  totalNet: '100.00',
  totalTax: '22.00',
  totalGross: '122.00',
  vatBreakdown: [{ rate: 22, nature: null, legalReference: null, taxable: '100.00', tax: '22.00' }],
  lines: [{ lineNumber: 1, sourceReference: 'GR-1', description: 'Goods', quantity: 2, uom: 'PZ', unitPrice: '50.00', netAmount: '100.00', vatRate: 22 }],
  paymentReference: null,
  paymentDueDate: null,
  cancelReason: null,
  artifacts: { hasXml: true, hasPdf: true, xmlSha256: null, pdfSha256: null, generationCount: 1 },
  sdi: null,
  ...patch,
});

describe('RunDetailPageComponent', () => {
  const api = { run: vi.fn(), runHistory: vi.fn(), runAction: vi.fn(), cancelRun: vi.fn(), recordSdiOutcome: vi.fn(), downloadRun: vi.fn() };
  const message = messageSpy();

  async function open(): Promise<{ root: HTMLElement; component: RunDetailPageComponent }> {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/run/run-1', RunDetailPageComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { root: harness.routeNativeElement as HTMLElement, component };
  }
  const has = (root: HTMLElement, id: string): boolean => root.querySelector(`[data-testid="${id}"]`) !== null;

  beforeEach(() => {
    vi.clearAllMocks();
    api.run.mockReturnValue(of(run()));
    api.runHistory.mockReturnValue(of([{ id: 'e-1', event: 'run_generated', createdAt: '2028-04-01T10:00:00Z' }]));
    api.runAction.mockReturnValue(of(run({ status: 'ISSUED' })));
    api.cancelRun.mockReturnValue(of(run({ status: 'CANCELLED' })));
    api.recordSdiOutcome.mockReturnValue(of(run({ status: 'ISSUED' })));
    TestBed.configureTestingModule({
      providers: [...screenProviders(message, [{ path: 'run/:id', component: RunDetailPageComponent }]), { provide: SelfBillingApiService, useValue: api }, { provide: NzMessageService, useValue: message }],
    });
  });

  it('shows the totals with the VAT per rate, the lines and the generated files', async () => {
    const { root } = await open();

    expect(api.run).toHaveBeenCalledWith('run-1');
    expect(root.querySelector('[data-testid="document-number"]')?.textContent).toContain('SB/0001');
    expect(root.querySelectorAll('[data-testid="vat-row"]')).toHaveLength(1);
    expect(root.querySelectorAll('[data-testid="run-line"]')).toHaveLength(1);
    expect(has(root, 'download-xml') && has(root, 'download-pdf')).toBe(true);
    expect(root.querySelectorAll('[data-testid="history-event"]')).toHaveLength(1);
  });

  it('offers regenerate, issue and cancel for a generated run', async () => {
    const { root } = await open();

    expect(has(root, 'action-regenerate') && has(root, 'action-issue') && has(root, 'action-cancel')).toBe(true);
    expect(has(root, 'action-generate')).toBe(false);
    expect(has(root, 'locked-note')).toBe(false);
  });

  it('offers generate and no files for a draft', async () => {
    api.run.mockReturnValue(of(run({ status: 'DRAFT', documentNumber: null, artifacts: { hasXml: false, hasPdf: false, xmlSha256: null, pdfSha256: null, generationCount: 0 } })));
    const { root } = await open();

    expect(has(root, 'action-generate')).toBe(true);
    expect(has(root, 'download-xml')).toBe(false);
  });

  it('hides the cancel button once SDI has the invoice and explains why', async () => {
    api.run.mockReturnValue(of(run({ status: 'ISSUED', sdi: { fileName: 'IT01_AB.xml', identifier: null, status: 'DELIVERED', sentAt: '2028-04-01T10:00:00Z', outcomeAt: null, error: null } })));
    const { root } = await open();

    expect(has(root, 'action-cancel')).toBe(false);
    expect(has(root, 'locked-note')).toBe(true);
    expect(has(root, 'action-outcome')).toBe(true);
    expect(root.querySelector('[data-testid="sdi"]')?.textContent).toContain('IT01_AB.xml');
  });

  it('keeps the cancel button for an issued Swiss run, which has no SDI', async () => {
    api.run.mockReturnValue(of(run({ status: 'ISSUED', fiscalRegime: 'CH', sdi: null })));
    const { root } = await open();

    expect(has(root, 'action-cancel')).toBe(true);
    expect(has(root, 'action-outcome')).toBe(false);
  });

  it('shows the SDI error of a refused transmission', async () => {
    api.run.mockReturnValue(of(run({ sdi: { fileName: 'IT01_AB.xml', identifier: null, status: 'REJECTED', sentAt: null, outcomeAt: null, error: 'File rejected by SDI' } })));
    const { root } = await open();

    expect(root.querySelector('[data-testid="sdi-error"]')?.textContent).toContain('File rejected by SDI');
  });

  it('runs the action, tells the user and reloads the history', async () => {
    const { component } = await open();

    component.act('issue');

    expect(api.runAction).toHaveBeenCalledWith('run-1', 'issue');
    expect(message.success).toHaveBeenCalledTimes(1);
    expect(api.runHistory).toHaveBeenCalledTimes(2);
  });

  it('reloads the run when the issue is refused so the new state and the SDI error show', async () => {
    api.runAction.mockReturnValue(throwError(() => problemError(422, { code: 'SDI_TRANSMISSION_FAILED' })));
    const { component } = await open();

    component.act('issue');

    expect(message.success).not.toHaveBeenCalled();
    expect(api.run).toHaveBeenCalledTimes(2);
  });

  it('does not cancel without a reason', async () => {
    const { component } = await open();
    component.openCancel();

    component.cancelReason.setValue('  ');
    component.confirmCancel();

    expect(api.cancelRun).not.toHaveBeenCalled();
    expect(component.modal()).toBe('cancel');
  });

  it('cancels with the reason and closes the modal', async () => {
    const { component } = await open();
    component.openCancel();
    component.cancelReason.setValue('Wrong period');

    component.confirmCancel();

    expect(api.cancelRun).toHaveBeenCalledWith('run-1', 'Wrong period');
    expect(component.modal()).toBeNull();
  });

  it('requires the message of the answer when the outcome is a rejection', async () => {
    const { component } = await open();
    component.openOutcome();

    component.outcomeForm.setValue({ outcome: 'REJECTED', message: '' });
    component.confirmOutcome();
    expect(api.recordSdiOutcome).not.toHaveBeenCalled();

    component.outcomeForm.setValue({ outcome: 'REJECTED', message: 'Error 00404' });
    component.confirmOutcome();
    expect(api.recordSdiOutcome).toHaveBeenCalledWith('run-1', 'REJECTED', 'Error 00404');
  });

  it('records a delivery without a message', async () => {
    const { component } = await open();
    component.openOutcome();

    component.confirmOutcome();

    expect(api.recordSdiOutcome).toHaveBeenCalledWith('run-1', 'DELIVERED', null);
  });
});
