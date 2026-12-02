import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { ProcurementApiService } from '@core';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, problemError, screenProviders } from '../../../../testing/supplier-portal';
import { AgreementDetailPageComponent } from './agreement-detail.page';

const agreement = (patch: Record<string, unknown> = {}) => ({
  id: 'ag-1',
  agreementNumber: 'AG-1',
  status: 'DRAFT',
  supplierId: 's-1',
  supplierName: 'Alfa Srl',
  fiscalRegime: 'IT',
  documentType: 'TD01',
  sourceType: 'RECEIPTS',
  frequency: 'MONTHLY',
  effectiveFrom: '2028-01-01',
  effectiveTo: null,
  series: { prefix: 'SB', nextNumber: 1, yearlyReset: true, padding: 4 },
  currency: 'EUR',
  paymentTermsDays: 30,
  defaultVatRate: null,
  lastRunAt: null,
  nextRunOn: null,
  statusReason: null,
  acceptance: { isAccepted: false, hasDocument: false, source: null, signedOn: null, reference: null, acceptedAt: null },
  ...patch,
});

const accepted = { isAccepted: true, hasDocument: true, source: 'MANUAL', signedOn: '2027-12-01', reference: 'CONTRACT-5', acceptedAt: '2027-12-02T10:00:00Z' };

describe('AgreementDetailPageComponent', () => {
  const api = { agreement: vi.fn(), agreementHistory: vi.fn(), transition: vi.fn(), transitionWithReason: vi.fn(), recordAcceptance: vi.fn(), deleteAgreement: vi.fn(), acceptanceDocument: vi.fn() };
  const message = messageSpy();

  async function open(): Promise<{ root: HTMLElement; component: AgreementDetailPageComponent }> {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/agreement/ag-1', AgreementDetailPageComponent);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    return { root: harness.routeNativeElement as HTMLElement, component };
  }
  const has = (root: HTMLElement, id: string): boolean => root.querySelector(`[data-testid="${id}"]`) !== null;

  beforeEach(() => {
    vi.clearAllMocks();
    api.agreement.mockReturnValue(of(agreement()));
    api.agreementHistory.mockReturnValue(of([{ id: 'e-1', event: 'agreement_created', actorType: 'user', createdAt: '2028-01-01T10:00:00Z' }]));
    api.transition.mockImplementation((_id: string, action: string) => of(agreement({ status: action === 'submit' ? 'PENDING_APPROVAL' : 'ACTIVE' })));
    api.transitionWithReason.mockReturnValue(of(agreement({ status: 'SUSPENDED' })));
    api.recordAcceptance.mockReturnValue(of(agreement({ acceptance: accepted })));
    api.deleteAgreement.mockReturnValue(of(undefined));
    TestBed.configureTestingModule({
      providers: [
        ...screenProviders(message, [{ path: 'agreement/:id', component: AgreementDetailPageComponent }]),
        { provide: SelfBillingApiService, useValue: api },
        { provide: ProcurementApiService, useValue: { getSuppliers: () => of({ data: [] }) } },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  it('shows a draft with edit, delete and submit and the history of its events', async () => {
    const { root } = await open();

    expect(api.agreement).toHaveBeenCalledWith('ag-1');
    expect(root.querySelector('[data-testid="status-tag"]')?.textContent).toContain('SELF_BILLING.AGREEMENT_STATUS.DRAFT');
    expect(has(root, 'action-edit') && has(root, 'action-delete') && has(root, 'action-submit')).toBe(true);
    expect(has(root, 'action-approve')).toBe(false);
    expect(root.querySelectorAll('[data-testid="history-event"]')).toHaveLength(1);
  });

  it('shows the missing acceptance as a warning and offers to record it', async () => {
    const { root } = await open();

    expect(root.querySelector('[data-testid="acceptance"] nz-alert')).not.toBeNull();
    expect(has(root, 'acceptance-form')).toBe(true);
    expect(has(root, 'download-acceptance')).toBe(false);
  });

  it('shows the recorded acceptance with the download of its document', async () => {
    api.agreement.mockReturnValue(of(agreement({ acceptance: accepted })));
    const { root } = await open();

    expect(root.querySelector('[data-testid="acceptance"]')?.textContent).toContain('CONTRACT-5');
    expect(has(root, 'download-acceptance')).toBe(true);
  });

  it('does not let the checker approve until the supplier acceptance is recorded', async () => {
    api.agreement.mockReturnValue(of(agreement({ status: 'PENDING_APPROVAL' })));
    const { root } = await open();

    const approve = root.querySelector<HTMLButtonElement>('[data-testid="action-approve"]');
    expect(approve?.disabled).toBe(true);
    expect(has(root, 'action-reject')).toBe(true);
  });

  it('offers the new run only on an active agreement, with suspend and terminate', async () => {
    api.agreement.mockReturnValue(of(agreement({ status: 'ACTIVE', acceptance: accepted })));
    const { root } = await open();

    expect(has(root, 'new-run')).toBe(true);
    expect(has(root, 'action-suspend') && has(root, 'action-terminate')).toBe(true);
    expect(has(root, 'action-edit')).toBe(false);
  });

  it('runs a workflow action, tells the user and reloads the history', async () => {
    const { component } = await open();

    component.run('submit');

    expect(api.transition).toHaveBeenCalledWith('ag-1', 'submit');
    expect(message.success).toHaveBeenCalledTimes(1);
    expect(api.agreementHistory).toHaveBeenCalledTimes(2);
  });

  it.each(['reject', 'suspend', 'terminate'] as const)('does not %s without a reason', async (action) => {
    const { component } = await open();
    component.askReason(action);

    component.reason.setValue('   ');
    component.confirmReason();

    expect(api.transitionWithReason).not.toHaveBeenCalled();
    expect(component.reasonAction()).toBe(action);
    expect(component.reason.touched).toBe(true);
  });

  it('suspends with the reason and closes the modal', async () => {
    const { component } = await open();
    component.askReason('suspend');
    component.reason.setValue('Supplier under audit');

    component.confirmReason();

    expect(api.transitionWithReason).toHaveBeenCalledWith('ag-1', 'suspend', 'Supplier under audit');
    expect(component.reasonAction()).toBeNull();
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('keeps the modal open and the problem when the maker is also the checker', async () => {
    api.transitionWithReason.mockReturnValue(throwError(() => problemError(422, { code: 'SELF_APPROVAL_FORBIDDEN' })));
    const { component } = await open();
    component.askReason('reject');
    component.reason.setValue('No');

    component.confirmReason();

    expect(component.reasonAction()).toBe('reject');
    expect(message.success).not.toHaveBeenCalled();
  });

  it('records the acceptance only with a date and a reference', async () => {
    const { component } = await open();

    component.recordAcceptance();
    expect(api.recordAcceptance).not.toHaveBeenCalled();

    component.acceptanceForm.setValue({ signedOn: '2027-12-01', reference: 'CONTRACT-5' });
    component.recordAcceptance();
    expect(api.recordAcceptance).toHaveBeenCalledWith('ag-1', { signedOn: '2027-12-01', reference: 'CONTRACT-5', document: null });
  });

  it('deletes the draft and tells the user', async () => {
    const { component } = await open();

    component.remove(agreement() as never);

    expect(api.deleteAgreement).toHaveBeenCalledWith('ag-1');
    expect(message.success).toHaveBeenCalledTimes(1);
  });
});
