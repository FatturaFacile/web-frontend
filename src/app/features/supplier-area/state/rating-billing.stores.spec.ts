import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import {
  SupplierBillingRepository,
  SupplierRatingRepository,
} from '../data-access/repositories/supplier-rating-billing.repositories';
import { SelfBillingAgreement, SelfBillingDocument } from '../domain/billing.model';
import { VendorRating } from '../domain/rating.model';
import { httpError, i18nStub } from '../testing/supplier-area-fixtures';
import { BillingStore, RatingStore } from './rating-billing.stores';

describe('rating and billing stores', () => {
  let rating: { rating: ReturnType<typeof vi.fn> };
  let billing: {
    agreements: ReturnType<typeof vi.fn>;
    accept: ReturnType<typeof vi.fn>;
    documents: ReturnType<typeof vi.fn>;
    download: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    rating = { rating: vi.fn() };
    billing = { agreements: vi.fn(), accept: vi.fn(), documents: vi.fn(), download: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        RatingStore,
        BillingStore,
        { provide: SupplierRatingRepository, useValue: rating },
        { provide: SupplierBillingRepository, useValue: billing },
        { provide: I18nService, useValue: i18nStub() },
      ],
    });
  });

  it('loads the rating', async () => {
    rating.rating.mockReturnValue(of({ rated: true, totalScore: 91 } as VendorRating));
    const store = TestBed.inject(RatingStore);
    await store.load();
    expect(store.rating()?.totalScore).toBe(91);
    expect(store.loading()).toBe(false);
  });

  it('keeps an error text when the rating cannot be loaded', async () => {
    rating.rating.mockReturnValue(throwError(() => httpError(500)));
    const store = TestBed.inject(RatingStore);
    await store.load();
    expect(store.error()).toBe('SUPPLIER_AREA.ERROR.GENERIC');
    expect(store.rating()).toBeNull();
  });

  it('loads agreements and replaces one after the electronic acceptance', async () => {
    const open = { id: 'a1', isAccepted: false, canAccept: true } as SelfBillingAgreement;
    billing.agreements.mockReturnValue(of([open]));
    billing.accept.mockReturnValue(of({ ...open, isAccepted: true, canAccept: false }));
    const store = TestBed.inject(BillingStore);
    await store.loadAgreements();
    const outcome = await store.accept(open);
    expect(outcome.ok).toBe(true);
    expect(billing.accept).toHaveBeenCalledWith('a1');
    expect(store.agreements()[0].isAccepted).toBe(true);
    expect(store.accepting()).toBeNull();
  });

  it('reports a refused acceptance and leaves the agreement as it was', async () => {
    const open = { id: 'a1', isAccepted: false, canAccept: true } as SelfBillingAgreement;
    billing.agreements.mockReturnValue(of([open]));
    billing.accept.mockReturnValue(throwError(() => httpError(409, { detail: 'Already accepted' })));
    const store = TestBed.inject(BillingStore);
    await store.loadAgreements();
    const outcome = await store.accept(open);
    expect(outcome).toMatchObject({ ok: false, message: 'Already accepted' });
    expect(store.agreements()[0].isAccepted).toBe(false);
  });

  it('shows an error state for documents that cannot be loaded', async () => {
    billing.documents.mockReturnValue(throwError(() => httpError(0)));
    const store = TestBed.inject(BillingStore);
    await store.loadDocuments();
    expect(store.documentsError()).toBe('SUPPLIER_AREA.ERROR.NETWORK');
    expect(store.documents()).toEqual([]);
  });

  it('downloads a document in the format asked and clears the busy marker', async () => {
    const document = { id: 'd1', documentNumber: 'SB-1' } as SelfBillingDocument;
    billing.download.mockReturnValue(of(new HttpResponse({ body: null, headers: new HttpHeaders() })));
    const store = TestBed.inject(BillingStore);
    const outcome = await store.download(document, 'xml');
    expect(outcome.ok).toBe(true);
    expect(billing.download).toHaveBeenCalledWith('d1', 'xml');
    expect(store.downloading()).toBeNull();
  });

  it('reports a failed download', async () => {
    billing.download.mockReturnValue(throwError(() => httpError(500)));
    const store = TestBed.inject(BillingStore);
    const outcome = await store.download({ id: 'd1', documentNumber: null } as unknown as SelfBillingDocument, 'pdf');
    expect(outcome.ok).toBe(false);
    expect(store.downloading()).toBeNull();
  });
});
