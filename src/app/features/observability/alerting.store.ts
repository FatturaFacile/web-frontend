import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ObservabilityOpsApiService } from '../../core/api/observability-ops-api.service';
import {
  OpsAlertRule,
  OpsAlertRuleInput,
  OpsIncident,
  OpsMaintenanceInput,
  OpsMaintenanceWindow,
  OpsPublication,
  OpsRunbook,
  OpsRunbookInput,
} from '../../core/models/observability-ops.model';
import { failureKey } from './observability.util';

export interface AlertingState {
  rules: OpsAlertRule[];
  incidents: OpsIncident[];
  runbooks: OpsRunbook[];
  maintenance: OpsMaintenanceWindow[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

/** Alert rules, incidents, runbooks and maintenance windows of the platform administrators. */
export const AlertingStore = signalStore(
  withState<AlertingState>({
    rules: [],
    incidents: [],
    runbooks: [],
    maintenance: [],
    loading: false,
    saving: false,
    error: null,
  }),
  withComputed((store) => ({
    activeIncidents: computed(() => store.incidents().filter((incident) => incident.status !== 'resolved')),
    resolvedIncidents: computed(() => store.incidents().filter((incident) => incident.status === 'resolved')),
    criticalCount: computed(
      () => store.incidents().filter((incident) => incident.status !== 'resolved' && incident.severity === 'critical').length,
    ),
    runbooksById: computed(() => new Map(store.runbooks().map((runbook) => [runbook.id, runbook]))),
    enabledRules: computed(() => store.rules().filter((rule) => rule.enabled).length),
  })),
  withMethods((store, api = inject(ObservabilityOpsApiService)) => {
    /** Runs a mutation: saving flag, error key, and a refresh of the lists the mutation can change. */
    const mutate = async (action: () => Promise<unknown>, refresh: () => Promise<void>): Promise<boolean> => {
      patchState(store, { saving: true, error: null });
      try {
        await action();
        await refresh();
        patchState(store, { saving: false });
        return true;
      } catch (error) {
        patchState(store, { saving: false, error: failureKey(error) });
        return false;
      }
    };

    const loadRules = async (): Promise<void> => {
      patchState(store, { rules: (await firstValueFrom(api.alertRules())).data });
    };
    const loadIncidents = async (): Promise<void> => {
      patchState(store, { incidents: (await firstValueFrom(api.incidents())).data });
    };
    const loadRunbooks = async (): Promise<void> => {
      patchState(store, { runbooks: (await firstValueFrom(api.runbooks())).data });
    };
    const loadMaintenance = async (): Promise<void> => {
      patchState(store, { maintenance: (await firstValueFrom(api.maintenanceWindows())).data });
    };

    return {
      loadAll: async (): Promise<void> => {
        patchState(store, { loading: true, error: null });
        try {
          await Promise.all([loadRules(), loadIncidents(), loadRunbooks(), loadMaintenance()]);
          patchState(store, { loading: false });
        } catch (error) {
          patchState(store, { loading: false, error: failureKey(error) });
        }
      },
      refreshIncidents: async (): Promise<void> => {
        try {
          await loadIncidents();
        } catch (error) {
          patchState(store, { error: failureKey(error) });
        }
      },
      saveRule: (id: string | null, input: OpsAlertRuleInput): Promise<boolean> =>
        mutate(() => firstValueFrom(id === null ? api.createAlertRule(input) : api.updateAlertRule(id, input)), loadRules),
      toggleRule: (rule: OpsAlertRule, enabled: boolean): Promise<boolean> => {
        const { id, open_incidents: _open, last_evaluated_at: _evaluated, last_triggered_at: _triggered, ...input } = rule;
        return mutate(() => firstValueFrom(api.updateAlertRule(id, { ...input, enabled })), loadRules);
      },
      deleteRule: (id: string): Promise<boolean> =>
        mutate(() => firstValueFrom(api.deleteAlertRule(id)), async () => {
          await Promise.all([loadRules(), loadIncidents()]);
        }),
      acknowledge: (id: string): Promise<boolean> => mutate(() => firstValueFrom(api.acknowledgeIncident(id)), loadIncidents),
      resolve: (id: string): Promise<boolean> =>
        mutate(() => firstValueFrom(api.resolveIncident(id)), async () => {
          await Promise.all([loadIncidents(), loadRules()]);
        }),
      publish: (id: string, publication: OpsPublication): Promise<boolean> =>
        mutate(() => firstValueFrom(api.publishIncident(id, publication)), loadIncidents),
      saveRunbook: (id: string | null, input: OpsRunbookInput): Promise<boolean> =>
        mutate(() => firstValueFrom(id === null ? api.createRunbook(input) : api.updateRunbook(id, input)), loadRunbooks),
      deleteRunbook: (id: string): Promise<boolean> =>
        mutate(() => firstValueFrom(api.deleteRunbook(id)), async () => {
          await Promise.all([loadRunbooks(), loadRules(), loadIncidents()]);
        }),
      saveMaintenance: (id: string | null, input: OpsMaintenanceInput): Promise<boolean> =>
        mutate(
          () => firstValueFrom(id === null ? api.createMaintenance(input) : api.updateMaintenance(id, input)),
          loadMaintenance,
        ),
      deleteMaintenance: (id: string): Promise<boolean> =>
        mutate(() => firstValueFrom(api.deleteMaintenance(id)), loadMaintenance),
    };
  }),
);
