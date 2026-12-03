import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { SupplierErrorFormatter } from '../core/supplier-api-error';
import {
  SupplierBillingRepository,
  SupplierRatingRepository,
} from '../data-access/repositories/supplier-rating-billing.repositories';
import {
  DocumentFormat,
  SelfBillingAgreement,
  SelfBillingDocument,
} from '../domain/billing.model';
import { VendorRating } from '../domain/rating.model';
import { failed, Outcome, saveDownload, succeeded } from './store.utils';

export interface RatingState {
  rating: VendorRating | null;
  loading: boolean;
  error: string | null;
}

/** The own rating of the supplier. */
export const RatingStore = signalStore(
  withState<RatingState>({ rating: null, loading: false, error: null }),
  withMethods((store, repository = inject(SupplierRatingRepository), errors = inject(SupplierErrorFormatter)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        patchState(store, { rating: await firstValueFrom(repository.rating()), loading: false });
      } catch (error) {
        patchState(store, { loading: false, error: errors.message(error) });
      }
    },
  })),
);

export interface BillingState {
  agreements: SelfBillingAgreement[];
  agreementsLoading: boolean;
  agreementsError: string | null;
  documents: SelfBillingDocument[];
  documentsLoading: boolean;
  documentsError: string | null;
  /** Agreement being accepted. */
  accepting: string | null;
  /** Document being downloaded (`id:format`). */
  downloading: string | null;
}

/** Self-billing: agreements to accept online and the documents issued on behalf of the supplier. */
export const BillingStore = signalStore(
  withState<BillingState>({
    agreements: [],
    agreementsLoading: false,
    agreementsError: null,
    documents: [],
    documentsLoading: false,
    documentsError: null,
    accepting: null,
    downloading: null,
  }),
  withMethods((store, repository = inject(SupplierBillingRepository), errors = inject(SupplierErrorFormatter)) => ({
    async loadAgreements(): Promise<void> {
      patchState(store, { agreementsLoading: true, agreementsError: null });
      try {
        patchState(store, { agreements: await firstValueFrom(repository.agreements()), agreementsLoading: false });
      } catch (error) {
        patchState(store, { agreementsLoading: false, agreementsError: errors.message(error) });
      }
    },

    /** Electronic acceptance, once only: the agreement comes back with the time of the acceptance. */
    async accept(agreement: SelfBillingAgreement): Promise<Outcome<SelfBillingAgreement>> {
      patchState(store, { accepting: agreement.id });
      try {
        const accepted = await firstValueFrom(repository.accept(agreement.id));
        patchState(store, {
          accepting: null,
          agreements: store.agreements().map((item) => (item.id === accepted.id ? accepted : item)),
        });
        return succeeded(accepted);
      } catch (error) {
        patchState(store, { accepting: null });
        return failed(error, errors, 'SELF_BILLING.ERROR.GENERIC');
      }
    },

    async loadDocuments(): Promise<void> {
      patchState(store, { documentsLoading: true, documentsError: null });
      try {
        patchState(store, { documents: await firstValueFrom(repository.documents()), documentsLoading: false });
      } catch (error) {
        patchState(store, { documentsLoading: false, documentsError: errors.message(error) });
      }
    },

    async download(document: SelfBillingDocument, format: DocumentFormat): Promise<Outcome> {
      patchState(store, { downloading: `${document.id}:${format}` });
      try {
        const response = await firstValueFrom(repository.download(document.id, format));
        saveDownload(response, `${document.documentNumber ?? document.id}.${format}`);
        patchState(store, { downloading: null });
        return succeeded(undefined);
      } catch (error) {
        patchState(store, { downloading: null });
        return failed(error, errors, 'SELF_BILLING.ERROR.DOWNLOAD_FAILED');
      }
    },
  })),
);
