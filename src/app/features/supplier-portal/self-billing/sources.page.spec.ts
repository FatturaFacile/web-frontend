import { TestBed } from '@angular/core/testing';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, pageOf, screenProviders, settle } from '../../../../testing/supplier-portal';
import { SourcesPageComponent } from './sources.page';

describe('SourcesPageComponent', () => {
  const api = { agreements: vi.fn(), sources: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.agreements.mockReturnValue(of(pageOf([{ id: 'ag-1', agreementNumber: 'AG-1', supplierName: 'Alfa Srl', status: 'ACTIVE' }])));
    api.sources.mockReturnValue(of([{ items: [{ sourceId: 'a', reference: 'GR-1', description: 'Goods', performanceDate: null, quantity: 1, uom: 'PZ', unitPrice: '10.00', netAmount: '10.00', currency: 'EUR', vatRate: 22, vatNature: null }] }]));
    TestBed.configureTestingModule({ providers: [...screenProviders(messageSpy()), { provide: SelfBillingApiService, useValue: api }] });
  });

  it('offers the active agreements to choose from', async () => {
    const fixture = TestBed.createComponent(SourcesPageComponent);
    await settle(fixture);

    expect(api.agreements).toHaveBeenCalledWith({ status: 'ACTIVE', perPage: 100 });
  });

  it('does not search before an agreement is chosen', async () => {
    const fixture = TestBed.createComponent(SourcesPageComponent);
    await settle(fixture);

    fixture.componentInstance.load();

    expect(api.sources).not.toHaveBeenCalled();
  });

  it('lists the unbilled sources of the chosen agreement and period', async () => {
    const fixture = TestBed.createComponent(SourcesPageComponent);
    await settle(fixture);
    fixture.componentInstance.form.patchValue({ agreementId: 'ag-1', from: '2028-03-01', to: '' });

    fixture.componentInstance.load();
    await settle(fixture);

    expect(api.sources).toHaveBeenCalledWith({ agreementId: 'ag-1', from: '2028-03-01', to: null });
    expect(bodyRows(fixture.nativeElement)).toHaveLength(1);
  });
});
