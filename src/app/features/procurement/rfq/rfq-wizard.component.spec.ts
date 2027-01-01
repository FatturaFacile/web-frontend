import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { I18nService } from '@core/i18n';
import { RfqApiService } from '@data-access/procurement/rfq-api.service';
import { ApprovedRequisitionOption, QualifiedSupplierOption, RfqSummary } from '@domain/procurement/rfq.models';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { RfqWizardComponent } from './rfq-wizard.component';

const SUPPLIERS: QualifiedSupplierOption[] = [
  { id: 'sup-a', supplier_code: 'SUP-A', company_name: 'Alpha Mechanics GmbH', vat_number: 'CHE-111', category: { id: 'cat-1', name: 'Mechanics' } },
  { id: 'sup-b', supplier_code: 'SUP-B', company_name: 'Beta Drives Srl', vat_number: 'IT0222', category: { id: 'cat-2', name: 'Drives' } },
];

const REQUISITIONS: ApprovedRequisitionOption[] = [
  {
    id: 'pr-1',
    requisition_number: 'PR-0001',
    status: 'approved',
    currency: 'EUR',
    lines: [
      { id: 'pr-1-l1', description: 'Ball bearing 6204', quantity: 10, unit_of_measure: 'PCS', estimated_unit_price: 5 },
      { id: 'pr-1-l2', description: 'Servo motor', quantity: 2, unit_of_measure: 'PCS', estimated_unit_price: 300 },
    ],
  },
  {
    id: 'pr-2',
    requisition_number: 'PR-0002',
    status: 'approved',
    currency: 'EUR',
    lines: [{ id: 'pr-2-l1', description: 'Ball bearing 6204', quantity: 6, unit_of_measure: 'PCS', estimated_unit_price: 5 }],
  },
];

const EXISTING_RFQ = {
  id: 'rfq-9',
  title: 'Existing tender',
  description: null,
  currency: 'CHF',
  currency_code: 'CHF',
  incoterms: 'DAP',
  submission_deadline: '2026-12-31T12:00:00Z',
  expected_delivery_date: null,
  sealed_bidding: true,
  evaluation_weights: { price_weight: 40, lead_time_weight: 20, supplier_rating_weight: 20, payment_terms_weight: 20 },
  lines: [],
} as unknown as RfqSummary;

function setup(routeId: string | null = null): {
  fixture: ComponentFixture<RfqWizardComponent>;
  component: RfqWizardComponent;
  api: Record<string, ReturnType<typeof vi.fn>>;
  router: Router;
} {
  const api = {
    listQualifiedSuppliers: vi.fn().mockReturnValue(of({ data: SUPPLIERS })),
    listApprovedRequisitions: vi.fn().mockReturnValue(of({ data: REQUISITIONS })),
    createRfq: vi.fn().mockReturnValue(of({ data: { id: 'rfq-new' } as RfqSummary })),
    createFromRequisitions: vi.fn().mockReturnValue(of({ data: { id: 'rfq-pr' } as RfqSummary })),
    updateRfq: vi.fn().mockReturnValue(of({ data: { id: 'rfq-9' } as RfqSummary })),
    publishRfq: vi.fn().mockReturnValue(of({ data: {} })),
    uploadAttachment: vi.fn().mockReturnValue(of({ data: {} })),
    getRfq: vi.fn().mockReturnValue(of({ data: EXISTING_RFQ })),
  };

  TestBed.configureTestingModule({
    imports: [RfqWizardComponent],
    providers: [
      provideRouter([]),
      provideNzIcons(icons),
      provideNzI18n(en_US),
      provideNzDateFnsAdapter(),
      { provide: RfqApiService, useValue: api },
      { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => routeId } } } },
      {
        provide: I18nService,
        useValue: {
          currentLanguage: signal<'en'>('en'),
          translate: vi.fn((key: string) => key),
          instant: vi.fn((key: string) => key),
        },
      },
    ],
  });

  const router = TestBed.inject(Router);
  vi.spyOn(router, 'navigate').mockResolvedValue(true);
  const fixture = TestBed.createComponent(RfqWizardComponent);
  fixture.detectChanges();

  return { fixture, component: fixture.componentInstance, api, router };
}

function fillValidDraft(component: RfqWizardComponent): void {
  component.title.set('Pump tender');
  component.updateLine(component.lines()[0].localId, 'description', 'Hydraulic pump');
  component.updateLine(component.lines()[0].localId, 'quantity', 4);
  component.toggleSupplier('sup-a', true);
}

describe('RfqWizardComponent', () => {
  let component: RfqWizardComponent;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let router: Router;

  beforeEach(() => {
    ({ component, api, router } = setup());
  });

  it('loads the qualified suppliers on init and filters them by search text and category', () => {
    expect(api['listQualifiedSuppliers']).toHaveBeenCalledTimes(1);
    expect(component.filteredSuppliers()).toHaveLength(2);

    component.supplierSearch.set('chE-111');
    expect(component.filteredSuppliers().map((s) => s.id)).toEqual(['sup-a']);

    component.supplierSearch.set('');
    component.supplierCategoryFilter.set('cat-2');
    expect(component.filteredSuppliers().map((s) => s.id)).toEqual(['sup-b']);
    expect(component.supplierCategories()).toEqual([
      { id: 'cat-1', name: 'Mechanics' },
      { id: 'cat-2', name: 'Drives' },
    ]);
  });

  it('keeps the step index within the four wizard steps', () => {
    component.prevStep();
    expect(component.currentStep()).toBe(0);

    for (let i = 0; i < 6; i += 1) {
      component.nextStep();
    }
    expect(component.currentStep()).toBe(3);

    component.goToStep(1);
    expect(component.currentStep()).toBe(1);
  });

  it('requires the four evaluation weights, including payment terms, to sum to 100', () => {
    expect(component.weightsSum()).toBe(100);
    expect(component.weightsValid()).toBe(true);

    component.paymentTermsWeight.set(10);
    expect(component.weightsSum()).toBe(110);
    expect(component.weightsValid()).toBe(false);

    component.priceWeight.set(50);
    expect(component.weightsValid()).toBe(true);
  });

  it('only allows submitting with a title, a deadline, valid lines, valid weights and a supplier', () => {
    expect(component.canSubmitWizard()).toBe(false);

    fillValidDraft(component);
    expect(component.canSubmitWizard()).toBe(true);

    component.paymentTermsWeight.set(5);
    expect(component.canSubmitWizard()).toBe(false);
  });

  it('never leaves the line list empty and edits lines by local id', () => {
    const [first] = component.lines();
    component.removeLine(first.localId);
    expect(component.lines()).toHaveLength(1);

    component.addLine();
    expect(component.lines()).toHaveLength(2);

    component.updateLine(component.lines()[1].localId, 'description', 'Seal kit');
    expect(component.lines()[1].description).toBe('Seal kit');
    expect(component.lines()[0].description).toBe('');
  });

  it('toggles suppliers in the invitation list without duplicates', () => {
    component.toggleSupplier('sup-a', true);
    component.toggleSupplier('sup-a', true);
    component.toggleSupplier('sup-b', true);
    expect(component.selectedSupplierIds()).toEqual(['sup-a', 'sup-b']);

    component.toggleSupplier('sup-a', false);
    expect(component.isSupplierSelected('sup-a')).toBe(false);
    expect(component.isSupplierSelected('sup-b')).toBe(true);
  });

  it('imports selected requisition lines and consolidates matching items across requisitions', () => {
    component.openPrDrawer();
    expect(component.approvedRequisitions()).toHaveLength(2);

    component.toggleEntireRequisition(REQUISITIONS[0], true);
    component.togglePrLine('pr-2-l1', true);
    component.consolidateMatchingItems.set(true);
    component.importSelectedPrLines();

    const bearing = component.lines().find((line) => line.description === 'Ball bearing 6204');
    expect(component.lines()).toHaveLength(2);
    expect(bearing?.quantity).toBe(16);
    expect(component.prDrawerOpen()).toBe(false);
    expect(component.activePrImport()).toEqual({
      requisitionIds: expect.arrayContaining(['pr-1', 'pr-2']),
      lineIds: expect.arrayContaining(['pr-1-l1', 'pr-1-l2', 'pr-2-l1']),
      consolidate: true,
    });
  });

  it('keeps one line per requisition line when consolidation is switched off', () => {
    component.openPrDrawer();
    component.toggleEntireRequisition(REQUISITIONS[0], true);
    component.togglePrLine('pr-2-l1', true);
    component.consolidateMatchingItems.set(false);
    component.importSelectedPrLines();

    expect(component.lines()).toHaveLength(3);
  });

  it('does nothing when importing without a selection', () => {
    component.openPrDrawer();
    component.importSelectedPrLines();

    expect(component.prDrawerOpen()).toBe(true);
    expect(component.activePrImport()).toBeNull();
  });

  it('creates a draft RFQ with the four weights and opens it for editing', async () => {
    fillValidDraft(component);
    component.paymentTermsWeight.set(10);
    component.priceWeight.set(50);

    await component.saveDraft();

    expect(api['createRfq']).toHaveBeenCalledTimes(1);
    const payload = api['createRfq'].mock.calls[0][0];
    expect(payload.evaluation_weights).toEqual({
      price_weight: 50,
      lead_time_weight: 25,
      supplier_rating_weight: 15,
      payment_terms_weight: 10,
    });
    expect(payload.supplier_ids).toEqual(['sup-a']);
    expect(api['publishRfq']).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/procurement/rfqs', 'rfq-new', 'edit']);
    expect(component.saving()).toBe(false);
  });

  it('creates from the imported requisitions, publishes and opens the comparison matrix', async () => {
    component.openPrDrawer();
    component.toggleEntireRequisition(REQUISITIONS[0], true);
    component.importSelectedPrLines();
    component.title.set('From PR');
    component.toggleSupplier('sup-b', true);

    await component.publishAndDispatch();

    expect(api['createFromRequisitions']).toHaveBeenCalledTimes(1);
    expect(api['createFromRequisitions'].mock.calls[0][0].purchase_requisition_ids).toEqual(['pr-1']);
    expect(api['createRfq']).not.toHaveBeenCalled();
    expect(api['publishRfq']).toHaveBeenCalledWith('rfq-pr');
    expect(router.navigate).toHaveBeenCalledWith(['/procurement/rfqs', 'rfq-pr', 'matrix']);
  });

  it('does not call the API while the wizard is invalid', async () => {
    await component.saveDraft();

    expect(api['createRfq']).not.toHaveBeenCalled();
  });
});

describe('RfqWizardComponent editing an existing RFQ', () => {
  it('prefills every field, including the payment terms weight, from the stored RFQ', () => {
    const { component, api } = setupEditing();

    expect(api['getRfq']).toHaveBeenCalledWith('rfq-9');
    expect(component.rfqId()).toBe('rfq-9');
    expect(component.title()).toBe('Existing tender');
    expect(component.priceWeight()).toBe(40);
    expect(component.paymentTermsWeight()).toBe(20);
    expect(component.weightsValid()).toBe(true);
  });

  it('updates instead of creating when the RFQ already exists', async () => {
    const { component, api } = setupEditing();
    component.toggleSupplier('sup-a', true);
    component.updateLine(component.lines()[0].localId, 'description', 'Pump');
    component.updateLine(component.lines()[0].localId, 'quantity', 1);

    await component.saveDraft();

    expect(api['updateRfq']).toHaveBeenCalledWith('rfq-9', expect.objectContaining({ title: 'Existing tender' }));
    expect(api['createRfq']).not.toHaveBeenCalled();
  });
});

function setupEditing(): { component: RfqWizardComponent; api: Record<string, ReturnType<typeof vi.fn>> } {
  const created = setup('rfq-9');

  return { component: created.component, api: created.api };
}
