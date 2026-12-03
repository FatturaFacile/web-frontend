import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ProcurementApiService } from '@core';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { Agreement } from '@domain/supplier-portal/self-billing.models';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, pageOf, screenProviders, settle } from '../../../../testing/supplier-portal';
import { AgreementsPageComponent } from './agreements.page';

const agreement = (patch: Record<string, unknown> = {}) =>
  ({
    id: 'ag-1',
    agreementNumber: 'AG-1',
    supplierName: 'Alfa Srl',
    fiscalRegime: 'IT',
    documentType: 'TD01',
    sourceType: 'RECEIPTS',
    status: 'DRAFT',
    effectiveFrom: '2028-01-01',
    effectiveTo: null,
    nextRunOn: null,
    ...patch,
  }) as unknown as Agreement;

describe('AgreementsPageComponent', () => {
  const api = { agreements: vi.fn(), deleteAgreement: vi.fn() };
  const message = messageSpy();

  beforeEach(() => {
    vi.clearAllMocks();
    api.agreements.mockReturnValue(of(pageOf([agreement(), agreement({ id: 'ag-2', status: 'ACTIVE' })])));
    api.deleteAgreement.mockReturnValue(of(undefined));
    TestBed.configureTestingModule({
      providers: [
        ...screenProviders(message),
        { provide: SelfBillingApiService, useValue: api },
        { provide: ProcurementApiService, useValue: { getSuppliers: () => of({ data: [] }) } },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  it('lists the agreements and offers edit and delete for drafts only', async () => {
    const fixture = TestBed.createComponent(AgreementsPageComponent);
    await settle(fixture);

    expect(api.agreements).toHaveBeenCalledWith({ status: null, page: 1, perPage: 25 });
    const [draft, active] = bodyRows(fixture.nativeElement);
    expect(draft.querySelector('[data-testid="status-tag"]')?.textContent).toContain('SELF_BILLING.AGREEMENT_STATUS.DRAFT');
    expect(draft.querySelector('[data-testid="edit-button"]')).not.toBeNull();
    expect(draft.querySelector('[data-testid="delete-button"]')).not.toBeNull();
    expect(active.querySelector('[data-testid="edit-button"]')).toBeNull();
    expect(active.querySelector('[data-testid="delete-button"]')).toBeNull();
    expect(draft.querySelector('a')?.getAttribute('href')).toBe('/supplier-portal/self-billing/agreements/ag-1');
  });

  it('filters by status', async () => {
    const fixture = TestBed.createComponent(AgreementsPageComponent);
    await settle(fixture);

    fixture.componentInstance.setStatus('ACTIVE');

    expect(api.agreements).toHaveBeenLastCalledWith({ status: 'ACTIVE', page: 1, perPage: 25 });
  });

  it('shows the empty state without agreements', async () => {
    api.agreements.mockReturnValue(of(pageOf([])));
    const fixture = TestBed.createComponent(AgreementsPageComponent);
    await settle(fixture);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('SELF_BILLING.MESSAGE.EMPTY_AGREEMENTS');
  });

  it('opens the form empty for a new agreement and filled for an edit', async () => {
    const fixture = TestBed.createComponent(AgreementsPageComponent);
    await settle(fixture);
    const page = fixture.componentInstance;

    page.openForm(null);
    expect(page.formVisible()).toBe(true);
    expect(page.edited()).toBeNull();

    const draft = agreement();
    page.openForm(draft);
    expect(page.edited()).toBe(draft);
  });

  it('continues on the detail page of a new agreement', async () => {
    const fixture = TestBed.createComponent(AgreementsPageComponent);
    await settle(fixture);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.openForm(null);

    fixture.componentInstance.onSaved(agreement({ id: 'ag-new' }));

    expect(navigate).toHaveBeenCalledWith(['/supplier-portal/self-billing/agreements', 'ag-new']);
    expect(fixture.componentInstance.formVisible()).toBe(false);
    expect(message.success).toHaveBeenCalledTimes(1);
  });

  it('reloads the list after an edit instead of navigating', async () => {
    const fixture = TestBed.createComponent(AgreementsPageComponent);
    await settle(fixture);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.openForm(agreement());

    fixture.componentInstance.onSaved(agreement());

    expect(navigate).not.toHaveBeenCalled();
    expect(api.agreements).toHaveBeenCalledTimes(2);
  });

  it('deletes a draft and tells the user', async () => {
    const fixture = TestBed.createComponent(AgreementsPageComponent);
    await settle(fixture);

    fixture.componentInstance.remove(agreement());

    expect(api.deleteAgreement).toHaveBeenCalledWith('ag-1');
    expect(message.success).toHaveBeenCalledTimes(1);
  });
});
