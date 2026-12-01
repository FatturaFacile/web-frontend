import { TestBed } from '@angular/core/testing';
import { ProcurementApiService } from '@core';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { Agreement } from '@domain/supplier-portal/self-billing.models';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, problemError, screenProviders, settle } from '../../../../testing/supplier-portal';
import { AgreementFormComponent } from './agreement-form.component';
import { SelfBillingStore } from './self-billing.store';

const saved = { id: 'ag-1', status: 'DRAFT' } as Agreement;

describe('AgreementFormComponent', () => {
  const sb = { createAgreement: vi.fn(), updateAgreement: vi.fn() };
  const procurement = { getSuppliers: vi.fn() };

  async function render(agreement: Agreement | null = null) {
    const fixture = TestBed.createComponent(AgreementFormComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.componentRef.setInput('agreement', agreement);
    await settle(fixture);
    return fixture;
  }

  /** The smallest valid Italian agreement. */
  const fill = (component: AgreementFormComponent): void =>
    component.form.patchValue({ supplierId: 's-1', effectiveFrom: '2028-01-01', seriesPrefix: 'SB', documentType: 'TD01' });

  beforeEach(() => {
    vi.clearAllMocks();
    procurement.getSuppliers.mockReturnValue(of({ data: [{ id: 's-1', company_name: 'Alfa Srl' }] }));
    sb.createAgreement.mockReturnValue(of(saved));
    sb.updateAgreement.mockReturnValue(of(saved));
    TestBed.configureTestingModule({
      providers: [...screenProviders(messageSpy()), SelfBillingStore, { provide: SelfBillingApiService, useValue: sb }, { provide: ProcurementApiService, useValue: procurement }],
    });
  });

  it('loads the suppliers to choose from', async () => {
    const fixture = await render();

    expect(procurement.getSuppliers).toHaveBeenCalledWith({ per_page: 100 });
    expect(fixture.componentInstance.suppliers()).toHaveLength(1);
  });

  it('refuses a form without supplier, start date or series prefix and sends nothing', async () => {
    const fixture = await render();

    fixture.componentInstance.save();

    expect(fixture.componentInstance.form.invalid).toBe(true);
    expect(sb.createAgreement).not.toHaveBeenCalled();
  });

  it('accepts only an alphanumeric series prefix of at most 8 characters', async () => {
    const fixture = await render();
    const prefix = fixture.componentInstance.form.controls.seriesPrefix;

    prefix.setValue('SB-1');
    expect(prefix.invalid).toBe(true);
    prefix.setValue('SELFBILL9');
    expect(prefix.invalid).toBe(true);
    prefix.setValue('SB2028');
    expect(prefix.valid).toBe(true);
  });

  it('refuses a validity that ends before it starts', async () => {
    const fixture = await render();
    fill(fixture.componentInstance);

    fixture.componentInstance.form.patchValue({ effectiveTo: '2027-12-31' });

    expect(fixture.componentInstance.form.hasError('endsBeforeStart')).toBe(true);
  });

  it('requires the document type for Italy only', async () => {
    const fixture = await render();
    const { form } = fixture.componentInstance;
    fill(fixture.componentInstance);

    form.patchValue({ documentType: null });
    expect(form.controls.documentType.hasError('required')).toBe(true);

    form.patchValue({ fiscalRegime: 'CH' });
    expect(form.controls.documentType.valid).toBe(true);
  });

  it('requires the default VAT rate for the source SAL only', async () => {
    const fixture = await render();
    const { form } = fixture.componentInstance;
    fill(fixture.componentInstance);
    expect(form.controls.defaultVatRate.valid).toBe(true);

    form.patchValue({ sourceType: 'SAL' });

    expect(form.controls.defaultVatRate.hasError('required')).toBe(true);
  });

  it('creates the agreement and hands it to the page', async () => {
    const fixture = await render();
    const emitted = vi.fn();
    fixture.componentInstance.saved.subscribe(emitted);
    fill(fixture.componentInstance);

    fixture.componentInstance.save();

    expect(sb.createAgreement).toHaveBeenCalledWith(expect.objectContaining({ supplierId: 's-1', fiscalRegime: 'IT', documentType: 'TD01', seriesPrefix: 'SB', effectiveTo: null, notes: null }));
    expect(emitted).toHaveBeenCalledWith(saved);
  });

  it('sends no document type for a Swiss agreement', async () => {
    const fixture = await render();
    fill(fixture.componentInstance);
    fixture.componentInstance.form.patchValue({ fiscalRegime: 'CH' });

    fixture.componentInstance.save();

    expect(sb.createAgreement).toHaveBeenCalledWith(expect.objectContaining({ fiscalRegime: 'CH', documentType: null }));
  });

  it('replaces the draft it edits and starts from its values', async () => {
    const draft = {
      id: 'ag-9',
      status: 'DRAFT',
      supplierId: 's-1',
      agreementNumber: 'AG-9',
      fiscalRegime: 'IT',
      documentType: 'TD01',
      sourceType: 'RECEIPTS',
      frequency: 'MONTHLY',
      effectiveFrom: '2028-01-01',
      effectiveTo: null,
      series: { prefix: 'AB', yearlyReset: false, padding: 5 },
      currency: 'EUR',
      paymentTermsDays: 45,
    } as unknown as Agreement;
    const fixture = await render(draft);

    expect(fixture.componentInstance.form.getRawValue()).toMatchObject({ agreementNumber: 'AG-9', seriesPrefix: 'AB', seriesPadding: 5, paymentTermsDays: 45, seriesYearlyReset: false });
    fixture.componentInstance.save();
    expect(sb.updateAgreement).toHaveBeenCalledWith('ag-9', expect.objectContaining({ agreementNumber: 'AG-9' }));
  });

  it('stays open and keeps the problem when the API refuses the agreement', async () => {
    sb.createAgreement.mockReturnValue(throwError(() => problemError(422, { code: 'AGREEMENT_OVERLAPS' })));
    const fixture = await render();
    const emitted = vi.fn();
    fixture.componentInstance.saved.subscribe(emitted);
    fill(fixture.componentInstance);

    fixture.componentInstance.save();

    expect(emitted).not.toHaveBeenCalled();
    expect(TestBed.inject(SelfBillingStore).error()?.code).toBe('AGREEMENT_OVERLAPS');
  });
});
