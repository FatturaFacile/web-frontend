import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { SupplierErrorFormatter } from '../core/supplier-api-error';
import { SupplierOrdersRepository } from '../data-access/repositories/supplier-orders.repository';
import { Asn, AsnInput, OrderWorkspace, Page } from '../domain/orders.model';
import { failed, Outcome, saveDownload, succeeded } from './store.utils';

export interface AsnState {
  asns: Page<Asn> | null;
  loading: boolean;
  error: string | null;
  current: Asn | null;
  currentLoading: boolean;
  currentError: string | null;
  /** Order of the notice being prepared (its lines, quantities and lot rules). */
  order: OrderWorkspace | null;
  orderLoading: boolean;
  orderError: string | null;
  saving: boolean;
  /** Document being downloaded (packing-list or sscc-labels). */
  downloading: string | null;
}

/** Advance shipping notices (ASN): list, detail, draft create/edit, submit and cancel. */
export const AsnStore = signalStore(
  withState<AsnState>({
    asns: null,
    loading: false,
    error: null,
    current: null,
    currentLoading: false,
    currentError: null,
    order: null,
    orderLoading: false,
    orderError: null,
    saving: false,
    downloading: null,
  }),
  withMethods((store, repository = inject(SupplierOrdersRepository), errors = inject(SupplierErrorFormatter)) => {
    /** Runs a save-like action on the current notice and keeps the answer as the current notice. */
    async function act(action: () => Promise<Asn>): Promise<Outcome<Asn>> {
      patchState(store, { saving: true });
      try {
        const asn = await action();
        const page = store.asns();
        patchState(store, {
          saving: false,
          current: asn,
          asns: page ? { ...page, items: page.items.map((item) => (item.id === asn.id ? asn : item)) } : page,
        });
        return succeeded(asn);
      } catch (error) {
        patchState(store, { saving: false });
        return failed(error, errors);
      }
    }

    return {
      async loadAsns(page = 1, status: string | null = null): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          patchState(store, { asns: await firstValueFrom(repository.asns({ page, status })), loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: errors.message(error) });
        }
      },

      async loadAsn(id: string): Promise<void> {
        patchState(store, { currentLoading: true, currentError: null, current: null });
        try {
          patchState(store, { current: await firstValueFrom(repository.asn(id)), currentLoading: false });
        } catch (error) {
          patchState(store, { currentLoading: false, currentError: errors.message(error) });
        }
      },

      async loadOrder(orderId: string): Promise<void> {
        patchState(store, { orderLoading: true, orderError: null, order: null });
        try {
          patchState(store, { order: await firstValueFrom(repository.workspace(orderId)), orderLoading: false });
        } catch (error) {
          patchState(store, { orderLoading: false, orderError: errors.message(error) });
        }
      },

      create(input: AsnInput): Promise<Outcome<Asn>> {
        return act(() => firstValueFrom(repository.createAsn(input)));
      },

      update(id: string, input: AsnInput): Promise<Outcome<Asn>> {
        return act(() => firstValueFrom(repository.updateAsn(id, input)));
      },

      submit(id: string): Promise<Outcome<Asn>> {
        return act(() => firstValueFrom(repository.submitAsn(id)));
      },

      cancel(id: string, reason: string | null): Promise<Outcome<Asn>> {
        return act(() => firstValueFrom(repository.cancelAsn(id, reason)));
      },

      /** Saves the packing list or the SSCC label sheet of a notice (of one unit when `sscc` is given). */
      async downloadDocument(
        asn: Pick<Asn, 'id' | 'asnNumber'>,
        kind: 'packing-list' | 'sscc-labels',
        sscc: string | null = null,
      ): Promise<Outcome> {
        patchState(store, { downloading: kind });
        try {
          const response = await firstValueFrom(repository.downloadAsnDocument(asn.id, kind, sscc));
          saveDownload(response, `${kind}-${asn.asnNumber}.pdf`);
          patchState(store, { downloading: null });
          return succeeded(undefined);
        } catch (error) {
          patchState(store, { downloading: null });
          return failed(error, errors, 'SUPPLIER_ORDERS.ASN.DOCUMENT_FAILED');
        }
      },
    };
  }),
);
