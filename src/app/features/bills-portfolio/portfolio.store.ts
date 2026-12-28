import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, Observable, tap } from 'rxjs';
import {
  BankAccountResource,
  BillsPortfolioApiService,
  BpAttachment,
  BpDashboard,
  BpDictionary,
  BpEffect,
  BpEffectDetailsPayload,
  BpEffectFilters,
  BpEffectPayload,
  BpEligibleInstallment,
  BpEndorsePayload,
  BpRenewalFigures,
  BpRenewPayload,
  BpRenewResult,
  BpScanSide,
  BpSettlePayload,
  BpStampAssessment,
  BpStampPayload,
  BpSupplierOpenItem,
  ContactResource,
  CrmApiService,
  TreasuryApiService,
} from '@core';
import { BP_OK, BpOutcome, failureOf, openBlob, saveBlob } from './bills-portfolio.util';

export interface PortfolioState {
  dictionary: BpDictionary | null;
  banks: BankAccountResource[];
  customers: ContactResource[];
  suppliers: ContactResource[];
  dashboard: BpDashboard | null;
  effects: BpEffect[];
  total: number;
  page: number;
  pageSize: number;
  filters: BpEffectFilters;
  detail: BpEffect | null;
  receivables: BpEligibleInstallment[];
  supplierItems: BpSupplierOpenItem[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: PortfolioState = {
  dictionary: null,
  banks: [],
  customers: [],
  suppliers: [],
  dashboard: null,
  effects: [],
  total: 0,
  page: 1,
  pageSize: 20,
  filters: {},
  detail: null,
  receivables: [],
  supplierItems: [],
  loading: false,
  saving: false,
  error: null,
};

/** Display name of a contact: the company, else the person. */
export function contactName(contact: ContactResource | null | undefined): string {
  if (!contact) {
    return '';
  }
  return contact.company_name ?? `${contact.first_name ?? ''} ${contact.last_name ?? ''}`.trim();
}

/**
 * The vault of the portfolio (Mod 229): the KPI cards, the filterable list of effects, the detail with the audit trail and the scans, the registration
 * against the open invoices, the endorsement, the collection and the renewal.
 */
export const PortfolioStore = signalStore(
  withState(initialState),
  withComputed((store) => ({
    /** The effect types the form offers, with the direction each one posts to. */
    effectTypes: computed(() => store.dictionary()?.effect_types ?? []),
  })),
  withMethods(
    (
      store,
      api = inject(BillsPortfolioApiService),
      crm = inject(CrmApiService),
      treasury = inject(TreasuryApiService),
    ) => {
      const loadEffects = async (): Promise<void> => {
        const page = await firstValueFrom(
          api.listEffects({ ...store.filters(), page: store.page(), per_page: store.pageSize() }),
        );
        patchState(store, { effects: page.data, total: page.meta.total });
      };

      const loadDashboard = async (): Promise<void> => {
        const dashboard = await firstValueFrom(api.getDashboard());
        patchState(store, { dashboard: dashboard.data });
      };

      const refresh = async (): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          await Promise.all([loadEffects(), loadDashboard()]);
          const detail = store.detail();
          if (detail) {
            const reloaded = await firstValueFrom(api.getEffect(detail.id));
            patchState(store, { detail: reloaded.data });
          }
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
        }
      };

      /** Runs a write, reloads the screen and answers the outcome. */
      const write = async <T>(
        call: () => Promise<T>,
      ): Promise<{ outcome: BpOutcome; result: T | null }> => {
        patchState(store, { saving: true, error: null });
        try {
          const result = await call();
          patchState(store, { saving: false });
          await refresh();
          return { outcome: BP_OK, result };
        } catch (error) {
          const outcome = await failureOf(error);
          patchState(store, { saving: false, error: outcome.errorKey });
          return { outcome, result: null };
        }
      };

      return {
        async init(): Promise<void> {
          patchState(store, { loading: true, error: null });
          try {
            const [dictionary, banks, customers, suppliers] = await Promise.all([
              firstValueFrom(api.getDictionary()),
              firstValueFrom(treasury.getBankAccounts()),
              firstValueFrom(crm.getClients({ per_page: 200 })),
              firstValueFrom(crm.getSuppliers({ per_page: 200 })),
            ]);
            patchState(store, {
              dictionary: dictionary.data,
              banks: banks.data,
              customers: customers.data,
              suppliers: suppliers.data,
            });
            await Promise.all([loadEffects(), loadDashboard()]);
            patchState(store, { loading: false });
          } catch (error) {
            patchState(store, { loading: false, error: (await failureOf(error)).errorKey });
          }
        },
        refresh,
        async setFilters(filters: BpEffectFilters): Promise<void> {
          patchState(store, { filters: { ...store.filters(), ...filters }, page: 1 });
          await refresh();
        },
        async setPage(page: number, pageSize: number): Promise<void> {
          patchState(store, { page, pageSize });
          await refresh();
        },
        async openDetail(id: string): Promise<void> {
          patchState(store, { error: null });
          try {
            const detail = await firstValueFrom(api.getEffect(id));
            patchState(store, { detail: detail.data });
          } catch (error) {
            patchState(store, { error: (await failureOf(error)).errorKey });
          }
        },
        closeDetail(): void {
          patchState(store, { detail: null });
        },
        async loadReceivables(customerId: string | null): Promise<void> {
          if (!customerId) {
            patchState(store, { receivables: [] });
            return;
          }
          try {
            const rows = await firstValueFrom(api.getEligibleInstallments(customerId));
            patchState(store, { receivables: rows.data });
          } catch (error) {
            patchState(store, { receivables: [], error: (await failureOf(error)).errorKey });
          }
        },
        async loadSupplierItems(supplierId: string | null): Promise<void> {
          if (!supplierId) {
            patchState(store, { supplierItems: [] });
            return;
          }
          try {
            const rows = await firstValueFrom(api.getSupplierOpenItems(supplierId));
            patchState(store, { supplierItems: rows.data });
          } catch (error) {
            patchState(store, { supplierItems: [], error: (await failureOf(error)).errorKey });
          }
        },
        /** Live stamp duty calculator of the registration form (no error banner: the form shows the figures it has). */
        async calculateStamp(payload: BpStampPayload): Promise<BpStampAssessment | null> {
          try {
            return (await firstValueFrom(api.calculateStampDuty(payload))).data;
          } catch {
            return null;
          }
        },
        async register(
          payload: BpEffectPayload,
        ): Promise<{ outcome: BpOutcome; effect: BpEffect | null }> {
          const { outcome, result } = await write(
            async () => (await firstValueFrom(api.registerEffect(payload))).data,
          );
          return { outcome, effect: result };
        },
        /** Saves the details of an effect; the form of the caller shows the refusals of the API. */
        updateDetails(id: string, payload: BpEffectDetailsPayload): Observable<unknown> {
          return api.updateEffect(id, payload).pipe(tap(() => void refresh()));
        },
        async endorse(id: string, payload: BpEndorsePayload): Promise<BpOutcome> {
          return (await write(() => firstValueFrom(api.endorse(id, payload)))).outcome;
        },
        async settle(id: string, payload: BpSettlePayload): Promise<BpOutcome> {
          return (await write(() => firstValueFrom(api.settle(id, payload)))).outcome;
        },
        async previewRenewal(
          id: string,
          payload: BpRenewPayload,
        ): Promise<{ outcome: BpOutcome; figures: BpRenewalFigures | null }> {
          try {
            const figures = await firstValueFrom(api.previewRenewal(id, payload));
            return { outcome: BP_OK, figures: figures.data };
          } catch (error) {
            return { outcome: await failureOf(error), figures: null };
          }
        },
        async renew(
          id: string,
          payload: BpRenewPayload,
        ): Promise<{ outcome: BpOutcome; result: BpRenewResult | null }> {
          const { outcome, result } = await write(
            async () => (await firstValueFrom(api.renew(id, payload))).data,
          );
          return { outcome, result };
        },
        async uploadScan(id: string, side: BpScanSide, file: File): Promise<BpOutcome> {
          return (await write(() => firstValueFrom(api.uploadScan(id, side, file)))).outcome;
        },
        async previewScan(effectId: string, scan: BpAttachment): Promise<BpOutcome> {
          try {
            openBlob(await firstValueFrom(api.downloadScan(effectId, scan.id)));
            return BP_OK;
          } catch (error) {
            return failureOf(error);
          }
        },
        async printForm(effect: BpEffect, language: string | null): Promise<BpOutcome> {
          try {
            saveBlob(
              await firstValueFrom(api.downloadForm(effect.id, language)),
              `effect-${effect.protocol_number}.pdf`,
            );
            return BP_OK;
          } catch (error) {
            return failureOf(error);
          }
        },
        clearError(): void {
          patchState(store, { error: null });
        },
      };
    },
  ),
);
