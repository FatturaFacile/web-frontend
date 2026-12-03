import { computed, inject } from '@angular/core';
import {
  patchState,
  signalStore,
  withComputed,
  withHooks,
  withMethods,
  withState,
} from '@ngrx/signals';
import { firstValueFrom, Subscription } from 'rxjs';
import {
  BulkFeedback,
  differingFields,
  failureFeedback,
  successFeedback,
} from '../bulk-operations.util';
import { BulkOperationsApi } from '../data-access/bulk-operations-api.service';
import { pollOperation } from '../data-access/operation-poller';
import {
  BULK_EMPTY_META,
  BulkAudit,
  BulkDuplicateGroup,
  BulkMergeRequest,
  BulkOperation,
  BulkPageMeta,
  BulkQualityRule,
} from '../models/bulk-operations.models';
import { BulkCatalogStore } from './bulk-catalog.store';

export interface BulkQualityState {
  entityKey: string | null;
  auditing: boolean;
  audit: BulkAudit | null;
  duplicateKey: string | null;
  groups: BulkDuplicateGroup[];
  groupsMeta: BulkPageMeta;
  groupsLoading: boolean;
  selectedGroup: BulkDuplicateGroup | null;
  survivorId: string | null;
  /** Per field, the id of the record whose value the merged record keeps (absent: the survivor's value). */
  fieldChoices: Record<string, string>;
  merging: boolean;
  mergeOperation: BulkOperation | null;
  rules: BulkQualityRule[];
  rulesLoading: boolean;
  rulesSaving: boolean;
  feedback: BulkFeedback | null;
}

const INITIAL: BulkQualityState = {
  entityKey: null,
  auditing: false,
  audit: null,
  duplicateKey: null,
  groups: [],
  groupsMeta: { ...BULK_EMPTY_META, per_page: 10 },
  groupsLoading: false,
  selectedGroup: null,
  survivorId: null,
  fieldChoices: {},
  merging: false,
  mergeOperation: null,
  rules: [],
  rulesLoading: false,
  rulesSaving: false,
  feedback: null,
};

/** The record that is the best default survivor of a group: the most recently updated one. */
export function defaultSurvivorId(group: BulkDuplicateGroup): string | null {
  let best: { id: string; updated: string } | null = null;
  for (const record of group.records) {
    const updated = typeof record['updated_at'] === 'string' ? record['updated_at'] : '';
    if (best === null || updated > best.updated) {
      best = { id: record.id, updated };
    }
  }
  return best?.id ?? null;
}

/** State of the data quality dashboard: audit, duplicate groups and merge, rule configuration. */
export const BulkQualityStore = signalStore(
  withState<BulkQualityState>(INITIAL),
  withComputed((store, catalog = inject(BulkCatalogStore)) => {
    const entity = computed(() => catalog.entity(store.entityKey()));
    return {
      entity,
      dedupeKeys: computed(() => entity()?.dedupe_keys ?? []),
      differing: computed(() => differingFields(store.selectedGroup()?.records ?? [])),
      canMerge: computed(() => {
        const group = store.selectedGroup();
        return (
          group !== null &&
          store.survivorId() !== null &&
          group.records.length > 1 &&
          !store.merging()
        );
      }),
      isMerging: computed(() => {
        const operation = store.mergeOperation();
        return store.merging() || (operation !== null && !operation.is_finished);
      }),
    };
  }),
  withMethods((store, api = inject(BulkOperationsApi), catalog = inject(BulkCatalogStore)) => {
    let polling: Subscription | null = null;

    const stopPolling = (): void => {
      polling?.unsubscribe();
      polling = null;
    };

    const loadGroups = async (key: string | null, page = 1): Promise<void> => {
      const entityKey = store.entityKey();
      if (entityKey === null || key === null) {
        patchState(store, { duplicateKey: key, groups: [], selectedGroup: null, survivorId: null });
        return;
      }
      patchState(store, {
        duplicateKey: key,
        groupsLoading: true,
        selectedGroup: null,
        survivorId: null,
        fieldChoices: {},
      });
      try {
        const result = await firstValueFrom(api.listDuplicateGroups(entityKey, key, page));
        patchState(store, { groups: result.data, groupsMeta: result.meta, groupsLoading: false });
      } catch (error) {
        patchState(store, {
          groupsLoading: false,
          groups: [],
          feedback: failureFeedback(error, 'BULKUI.error.duplicates'),
        });
      }
    };

    const buildMerge = (): BulkMergeRequest | null => {
      const entityKey = store.entityKey();
      const group = store.selectedGroup();
      const survivorId = store.survivorId();
      if (entityKey === null || group === null || survivorId === null) {
        return null;
      }
      const request: BulkMergeRequest = {
        entity: entityKey,
        survivor_id: survivorId,
        duplicate_ids: group.records.map((record) => record.id).filter((id) => id !== survivorId),
      };
      if (Object.keys(store.fieldChoices()).length > 0) {
        request.field_choices = { ...store.fieldChoices() };
      }
      return request;
    };

    return {
      stopPolling,
      loadGroups,
      clearFeedback: (): void => patchState(store, { feedback: null }),
      selectEntity: (entityKey: string | null): void => {
        stopPolling();
        patchState(store, { ...INITIAL, entityKey });
        void catalog.load();
      },
      runAudit: async (): Promise<void> => {
        const entityKey = store.entityKey();
        if (entityKey === null) {
          return;
        }
        patchState(store, {
          auditing: true,
          feedback: null,
          audit: null,
          groups: [],
          selectedGroup: null,
          survivorId: null,
        });
        try {
          const audit = await firstValueFrom(api.runAudit(entityKey));
          patchState(store, { auditing: false, audit });
          const withDuplicates = audit.duplicate_groups.find((summary) => summary.groups > 0);
          if (withDuplicates) {
            await loadGroups(withDuplicates.key_code);
          } else {
            patchState(store, { duplicateKey: audit.duplicate_groups[0]?.key_code ?? null });
          }
        } catch (error) {
          patchState(store, {
            auditing: false,
            feedback: failureFeedback(error, 'BULKUI.error.audit'),
          });
        }
      },
      openGroup: (group: BulkDuplicateGroup | null): void =>
        patchState(store, {
          selectedGroup: group,
          survivorId: group ? defaultSurvivorId(group) : null,
          fieldChoices: {},
          mergeOperation: null,
        }),
      setSurvivor: (survivorId: string): void =>
        patchState(store, { survivorId, fieldChoices: {} }),
      /** Keeps the value of `recordId` for `field` in the merged record; `null` goes back to the survivor's value. */
      chooseField: (field: string, recordId: string | null): void => {
        const next = { ...store.fieldChoices() };
        if (recordId === null || recordId === store.survivorId()) {
          delete next[field];
        } else {
          next[field] = recordId;
        }
        patchState(store, { fieldChoices: next });
      },
      mergeRequest: buildMerge,
      merge: async (): Promise<void> => {
        const request = buildMerge();
        if (request === null || !store.canMerge()) {
          return;
        }
        stopPolling();
        patchState(store, { merging: true, feedback: null });
        const done = async (operation: BulkOperation): Promise<void> => {
          patchState(store, {
            merging: false,
            mergeOperation: operation,
            feedback:
              operation.status === 'failed'
                ? { type: 'error', key: 'BULKUI.error.merge', text: operation.failure_reason }
                : successFeedback('BULKUI.quality.merged'),
          });
          if (operation.status !== 'failed') {
            await loadGroups(store.duplicateKey(), store.groupsMeta().current_page);
          }
        };
        try {
          const operation = await firstValueFrom(api.mergeDuplicates(request));
          if (operation.is_finished || operation.status === 'completed') {
            await done(operation);
            return;
          }
          patchState(store, { mergeOperation: operation });
          polling = pollOperation(api, operation.id).subscribe({
            next: (current) => {
              patchState(store, { mergeOperation: current });
              if (
                current.is_finished ||
                current.status === 'completed' ||
                current.status === 'failed'
              ) {
                void done(current);
              }
            },
            error: (error: unknown) =>
              patchState(store, {
                merging: false,
                feedback: failureFeedback(error, 'BULKUI.error.poll'),
              }),
          });
        } catch (error) {
          patchState(store, {
            merging: false,
            feedback: failureFeedback(error, 'BULKUI.error.merge'),
          });
        }
      },
      // --- Rules ---
      loadRules: async (): Promise<void> => {
        const entityKey = store.entityKey();
        if (entityKey === null) {
          return;
        }
        patchState(store, { rulesLoading: true });
        try {
          const response = await firstValueFrom(api.getRules(entityKey));
          patchState(store, { rules: response.rules, rulesLoading: false });
        } catch (error) {
          patchState(store, {
            rulesLoading: false,
            feedback: failureFeedback(error, 'BULKUI.error.rules'),
          });
        }
      },
      toggleRule: (ruleCode: string, enabled: boolean): void =>
        patchState(store, {
          rules: store
            .rules()
            .map((rule) => (rule.rule_code === ruleCode ? { ...rule, is_enabled: enabled } : rule)),
        }),
      saveRules: async (): Promise<boolean> => {
        const entityKey = store.entityKey();
        if (entityKey === null) {
          return false;
        }
        patchState(store, { rulesSaving: true, feedback: null });
        try {
          const response = await firstValueFrom(
            api.saveRules({
              entity_type: entityKey,
              rules: store.rules().map((rule) => ({
                rule_type: rule.rule_type,
                rule_code: rule.rule_code,
                is_enabled: rule.is_enabled,
                ...(rule.config ? { config: rule.config } : {}),
              })),
            }),
          );
          patchState(store, {
            rules: response.rules,
            rulesSaving: false,
            feedback: successFeedback('BULKUI.quality.rulesSaved'),
          });
          return true;
        } catch (error) {
          patchState(store, {
            rulesSaving: false,
            feedback: failureFeedback(error, 'BULKUI.error.rules'),
          });
          return false;
        }
      },
    };
  }),
  withHooks({
    onDestroy: (store) => store.stopPolling(),
  }),
);
