import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { InvoiceDocumentKind, InvoiceDocumentRow, InvoicingExtraApiService, LaravelPaginationMeta } from '@core';

export const DOCUMENT_KINDS: readonly InvoiceDocumentKind[] = ['proforma', 'credit_note', 'self_invoice'];

export interface SalesDocumentsState {
  kind: InvoiceDocumentKind;
  rows: InvoiceDocumentRow[];
  meta: LaravelPaginationMeta | null;
  loading: boolean;
  /** A translation key or the message sent by the API. */
  error: string | null;
}

const initialState: SalesDocumentsState = { kind: 'proforma', rows: [], meta: null, loading: false, error: null };

export function documentsErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: string; detail?: string } | null;
  return body?.detail ?? body?.message ?? null;
}

/** Proforma, credit notes and self-invoices of the company, one kind at a time. */
export const SalesDocumentsStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(InvoicingExtraApiService)) => {
    const load = async (kind: InvoiceDocumentKind, page: number): Promise<boolean> => {
      patchState(store, { kind, loading: true, error: null });
      try {
        const response = await firstValueFrom(api.listDocuments(kind, page));
        patchState(store, { rows: response.data, meta: response.meta ?? null });
        return true;
      } catch (error) {
        patchState(store, { error: documentsErrorMessage(error) ?? 'SALES_DOCUMENTS.LOAD_ERROR', rows: [], meta: null });
        return false;
      } finally {
        patchState(store, { loading: false });
      }
    };

    return {
      show: (kind: InvoiceDocumentKind): Promise<boolean> => load(kind, 1),
      goToPage: (page: number): Promise<boolean> => load(store.kind(), page),
    };
  }),
);
