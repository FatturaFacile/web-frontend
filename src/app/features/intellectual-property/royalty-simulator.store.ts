import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, Observable } from 'rxjs';
import {
  IntellectualPropertyApiService,
  IpEnvelope,
  IpAgreement,
  IpPageMeta,
  IpStatement,
  IpStatementPayload,
  IpStatementPreview,
  IpStatementStatus,
} from '@core';
import { IpFeedbackService } from './ip-feedback.service';
import { failureOf, quarterOf, QuarterOption } from './intellectual-property.util';

/** Pause after the last keystroke before the simulation runs. */
export const ROYALTY_PREVIEW_DEBOUNCE_MS = 350;

/** Figures reported by the counterparty that take precedence over the ERP sales; empty means use the ERP value. */
export interface RoyaltyOverrides {
  gross_sales_amount: number | null;
  returns: number | null;
  unconditional_discounts: number | null;
  freight: number | null;
  units_sold: number | null;
}

export interface RoyaltySimulatorState {
  agreements: IpAgreement[];
  agreementId: string | null;
  quarter: QuarterOption;
  overrides: RoyaltyOverrides;
  preview: IpStatementPreview | null;
  statements: IpStatement[];
  statementsMeta: IpPageMeta | null;
  statusFilter: IpStatementStatus | null;
  agreementFilter: string | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

export const emptyOverrides = (): RoyaltyOverrides => ({
  gross_sales_amount: null,
  returns: null,
  unconditional_discounts: null,
  freight: null,
  units_sold: null,
});

/** The request of a simulation or of a draft: agreement, period and the figures typed by hand. */
export function statementPayloadOf(
  agreementId: string,
  quarter: QuarterOption,
  overrides: RoyaltyOverrides,
): IpStatementPayload {
  return {
    agreement_id: agreementId,
    period_start: quarter.start,
    period_end: quarter.end,
    gross_sales_amount: overrides.gross_sales_amount,
    returns: overrides.returns,
    unconditional_discounts: overrides.unconditional_discounts,
    freight: overrides.freight,
    units_sold: overrides.units_sold,
  };
}

/** Royalty statement simulator and generator; every change re-runs the preview after a short pause. */
export const RoyaltySimulatorStore = signalStore(
  withState<RoyaltySimulatorState>({
    agreements: [],
    agreementId: null,
    quarter: quarterOf(),
    overrides: emptyOverrides(),
    preview: null,
    statements: [],
    statementsMeta: null,
    statusFilter: null,
    agreementFilter: null,
    loading: false,
    saving: false,
    error: null,
  }),
  withComputed(({ agreements, agreementId, preview }) => ({
    agreement: computed(() => agreements().find((entry) => entry.id === agreementId()) ?? null),
    ready: computed(() => agreementId() !== null),
    hasShortfall: computed(
      () => (preview()?.statement?.minimum_guarantee_shortfall_amount ?? 0) > 0,
    ),
  })),
  withMethods(
    (store, api = inject(IntellectualPropertyApiService), feedback = inject(IpFeedbackService)) => {
      let sequence = 0;
      let timer: ReturnType<typeof setTimeout> | null = null;

      const cancelTimer = (): void => {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
      };

      const simulate = async (): Promise<void> => {
        cancelTimer();
        const ticket = ++sequence;
        const agreementId = store.agreementId();
        if (agreementId === null) {
          patchState(store, { preview: null, loading: false, error: null });
          return;
        }
        patchState(store, { loading: true, error: null });
        try {
          const response = await firstValueFrom(
            api.previewStatement(
              statementPayloadOf(agreementId, store.quarter(), store.overrides()),
            ),
          );
          if (ticket === sequence) {
            patchState(store, { preview: response.data, loading: false });
          }
        } catch (error) {
          if (ticket === sequence) {
            patchState(store, {
              preview: null,
              loading: false,
              error: (await failureOf(error)).errorKey,
            });
          }
        }
      };

      const schedule = (): void => {
        cancelTimer();
        timer = setTimeout(() => {
          timer = null;
          void simulate();
        }, ROYALTY_PREVIEW_DEBOUNCE_MS);
      };

      const loadStatements = async (): Promise<void> => {
        try {
          const response = await firstValueFrom(
            api.listStatements({
              agreement_id: store.agreementFilter(),
              status: store.statusFilter(),
              per_page: 50,
            }),
          );
          patchState(store, { statements: response.data, statementsMeta: response.meta });
        } catch (error) {
          patchState(store, { error: (await failureOf(error)).errorKey });
        }
      };

      /** Runs a write on a statement, refreshes the list on success. */
      const act = async (
        call: () => Observable<IpEnvelope<unknown>>,
        messageKey: string,
      ): Promise<boolean> => {
        patchState(store, { saving: true });
        const result = await feedback.attempt(call(), messageKey);
        patchState(store, { saving: false });
        if (result.outcome.ok) {
          await loadStatements();
        }
        return result.outcome.ok;
      };

      return {
        simulate,
        loadStatements,
        async init(): Promise<void> {
          try {
            const agreements = await firstValueFrom(api.listAgreements({ per_page: 100 }));
            patchState(store, { agreements: agreements.data });
          } catch (error) {
            patchState(store, { error: (await failureOf(error)).errorKey });
          }
          await loadStatements();
        },
        pickAgreement(id: string | null): void {
          patchState(store, { agreementId: id });
          schedule();
        },
        pickQuarter(quarter: QuarterOption): void {
          patchState(store, { quarter });
          schedule();
        },
        setOverride(change: Partial<RoyaltyOverrides>): void {
          patchState(store, { overrides: { ...store.overrides(), ...change } });
          schedule();
        },
        clearOverrides(): void {
          patchState(store, { overrides: emptyOverrides() });
          schedule();
        },
        async setStatementFilters(
          change: Partial<Pick<RoyaltySimulatorState, 'statusFilter' | 'agreementFilter'>>,
        ): Promise<void> {
          patchState(store, change);
          await loadStatements();
        },
        /** Saves the simulated statement as a draft. */
        async saveDraft(): Promise<boolean> {
          const agreementId = store.agreementId();
          if (agreementId === null) {
            return false;
          }
          patchState(store, { saving: true });
          const result = await feedback.attempt(
            api.saveStatement(statementPayloadOf(agreementId, store.quarter(), store.overrides())),
            'intellectualProperty.message.statementSaved',
          );
          patchState(store, { saving: false });
          if (result.outcome.ok) {
            await loadStatements();
          }
          return result.outcome.ok;
        },
        confirm: (id: string) =>
          act(() => api.confirmStatement(id), 'intellectualProperty.message.statementConfirmed'),
        dispute: (id: string) =>
          act(() => api.disputeStatement(id), 'intellectualProperty.message.statementDisputed'),
        settle: (id: string) =>
          act(() => api.settleStatement(id), 'intellectualProperty.message.statementSettled'),
        remove: (id: string) =>
          act(() => api.deleteStatement(id), 'intellectualProperty.message.statementDeleted'),
        /** Stops a pending simulation (the page is leaving). */
        dispose(): void {
          cancelTimer();
          sequence++;
        },
      };
    },
  ),
);
