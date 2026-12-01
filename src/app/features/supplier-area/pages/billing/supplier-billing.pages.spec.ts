import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierBillingRepository } from '../../data-access/repositories/supplier-rating-billing.repositories';
import { SelfBillingAgreement, SelfBillingDocument } from '../../domain/billing.model';
import { httpError, i18nStub } from '../../testing/supplier-area-fixtures';
import { SupplierBillingAgreementsPageComponent } from './supplier-billing-agreements.page';
import { SupplierBillingDocumentsPageComponent } from './supplier-billing-documents.page';

function agreement(overrides: Partial<SelfBillingAgreement> = {}): SelfBillingAgreement {
  return {
    id: 'a1',
    agreementNumber: 'SBA-1',
    status: 'PENDING_APPROVAL',
    fiscalRegime: 'IT' as SelfBillingAgreement['fiscalRegime'],
    documentType: 'TD20',
    sourceType: 'receipts',
    frequency: 'monthly',
    effectiveFrom: '2030-01-01',
    effectiveTo: null,
    currency: 'EUR',
    documentLanguage: 'it',
    paymentTermsDays: 30,
    numberingPrefix: null,
    isAccepted: false,
    acceptedAt: null,
    acceptanceSignedOn: null,
    acceptanceReference: null,
    canAccept: true,
    ...overrides,
  };
}

function document(overrides: Partial<SelfBillingDocument> = {}): SelfBillingDocument {
  return {
    id: 'd1',
    agreementId: 'a1',
    agreementNumber: 'SBA-1',
    fiscalRegime: 'IT' as SelfBillingDocument['fiscalRegime'],
    documentType: 'TD20',
    documentNumber: 'SB/2030/1',
    documentDate: '2030-02-01',
    periodFrom: '2030-01-01',
    periodTo: '2030-01-31',
    currency: 'EUR',
    documentLanguage: 'it',
    totalNet: 100,
    totalTax: 22,
    totalGross: 122,
    vatBreakdown: [],
    paymentReference: null,
    paymentDueDate: '2030-03-02',
    issuedAt: null,
    sdiStatus: null,
    hasXml: true,
    hasPdf: false,
    lines: [],
    ...overrides,
  };
}

describe('self-billing pages', () => {
  let repository: {
    agreements: ReturnType<typeof vi.fn>;
    accept: ReturnType<typeof vi.fn>;
    documents: ReturnType<typeof vi.fn>;
    download: ReturnType<typeof vi.fn>;
  };
  let messages: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  function configure(component: typeof SupplierBillingAgreementsPageComponent | typeof SupplierBillingDocumentsPageComponent) {
    TestBed.configureTestingModule({
      imports: [component],
      providers: [
        { provide: SupplierBillingRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messages },
      ],
    });
  }

  beforeEach(() => {
    messages = { success: vi.fn(), error: vi.fn() };
    repository = {
      agreements: vi.fn().mockReturnValue(of([agreement()])),
      accept: vi.fn().mockReturnValue(of(agreement({ isAccepted: true, canAccept: false, status: 'ACTIVE' }))),
      documents: vi.fn().mockReturnValue(of([document()])),
      download: vi.fn().mockReturnValue(of(new HttpResponse<Blob>({ body: null, headers: new HttpHeaders() }))),
    };
  });

  describe('agreements', () => {
    async function setup(): Promise<ComponentFixture<SupplierBillingAgreementsPageComponent>> {
      configure(SupplierBillingAgreementsPageComponent);
      const fixture = TestBed.createComponent(SupplierBillingAgreementsPageComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    function acceptButton(fixture: ComponentFixture<SupplierBillingAgreementsPageComponent>): HTMLButtonElement {
      return fixture.nativeElement.querySelector('article button') as HTMLButtonElement;
    }

    it('lists the agreement with its terms', async () => {
      const fixture = await setup();
      const card = fixture.nativeElement.querySelector('[data-agreement="SBA-1"]') as HTMLElement;
      expect(card.textContent).toContain('SELF_BILLING.REGIME.IT');
      expect(card.textContent).toContain('SELF_BILLING.DOCUMENT_TYPE.TD20');
    });

    it('asks for the explicit confirmation before accepting', async () => {
      const fixture = await setup();
      acceptButton(fixture).click();
      fixture.detectChanges();
      expect(repository.accept).not.toHaveBeenCalled();
      expect(fixture.nativeElement.textContent).toContain('SELF_BILLING.VALIDATION.ACCEPT_REQUIRED');
    });

    it('accepts electronically once the statement is ticked', async () => {
      const fixture = await setup();
      const checkbox = fixture.nativeElement.querySelector('input[type="checkbox"]') as HTMLInputElement;
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      acceptButton(fixture).click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(repository.accept).toHaveBeenCalledWith('a1');
      expect(messages.success).toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('input[type="checkbox"]')).toBeNull();
    });

    it('does not offer acceptance twice', async () => {
      repository.agreements.mockReturnValue(of([agreement({ isAccepted: true, canAccept: false, acceptedAt: '2030-01-02T10:00:00Z' })]));
      const fixture = await setup();
      expect(fixture.nativeElement.querySelector('input[type="checkbox"]')).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('SELF_BILLING.MESSAGE.ACCEPT_DONE');
    });

    it('shows the empty state', async () => {
      repository.agreements.mockReturnValue(of([]));
      const fixture = await setup();
      expect(fixture.nativeElement.textContent).toContain('SELF_BILLING.MESSAGE.EMPTY_AGREEMENTS');
    });

    it('shows the error state', async () => {
      repository.agreements.mockReturnValue(throwError(() => httpError(500)));
      const fixture = await setup();
      expect(fixture.nativeElement.textContent).toContain('SUPPLIER_AREA.ERROR.GENERIC');
    });
  });

  describe('documents', () => {
    async function setup(): Promise<ComponentFixture<SupplierBillingDocumentsPageComponent>> {
      configure(SupplierBillingDocumentsPageComponent);
      const fixture = TestBed.createComponent(SupplierBillingDocumentsPageComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    it('lists the documents and enables only the formats that exist', async () => {
      const fixture = await setup();
      const row = fixture.nativeElement.querySelector('[data-document="SB/2030/1"]') as HTMLElement;
      const [pdf, xml] = Array.from(row.querySelectorAll('button')) as HTMLButtonElement[];
      expect(pdf.disabled).toBe(true);
      expect(xml.disabled).toBe(false);
    });

    it('downloads the XML', async () => {
      const fixture = await setup();
      const row = fixture.nativeElement.querySelector('[data-document="SB/2030/1"]') as HTMLElement;
      (row.querySelectorAll('button')[1] as HTMLButtonElement).click();
      await fixture.whenStable();
      expect(repository.download).toHaveBeenCalledWith('d1', 'xml');
    });

    it('reports a failed download', async () => {
      repository.download.mockReturnValue(throwError(() => httpError(500)));
      const fixture = await setup();
      const row = fixture.nativeElement.querySelector('[data-document="SB/2030/1"]') as HTMLElement;
      (row.querySelectorAll('button')[1] as HTMLButtonElement).click();
      await fixture.whenStable();
      expect(messages.error).toHaveBeenCalled();
    });

    it('shows the empty state', async () => {
      repository.documents.mockReturnValue(of([]));
      const fixture = await setup();
      expect(fixture.nativeElement.textContent).toContain('SELF_BILLING.MESSAGE.EMPTY_DOCUMENTS');
    });
  });
});
