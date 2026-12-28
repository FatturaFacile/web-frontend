import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, Observable } from 'rxjs';
import {
  ConsAuditEvent,
  ConsCellDetail,
  ConsCoaPreset,
  ConsDictionary,
  ConsEnvelope,
  ConsExecutionResult,
  ConsExportFormat,
  ConsFxRate,
  ConsGoodwill,
  ConsJournal,
  ConsLot,
  ConsLotCalculation,
  ConsLotPayload,
  ConsManualJournalPayload,
  ConsMapping,
  ConsMatrix,
  ConsNode,
  ConsNodePayload,
  ConsPackage,
  ConsPerimeter,
  ConsPerimeterPayload,
  ConsPhase,
  ConsReconciliation,
  ConsStatements,
  ConsTranslation,
  ConsTreeIssue,
  ConsTreeNode,
  ConsValidation,
  GroupConsolidationApiService,
} from '@core';
import {
  apiProblem,
  buildOwnershipTree,
  checksProgress,
  exportFilename,
  problemKey,
  saveBlob,
  wizardStepIndex,
} from './group-consolidation.util';

export interface GroupConsolidationState {
  loading: boolean;
  saving: boolean;
  /** Translation key of the failed call; null when the last call worked. */
  error: string | null;
  dictionary: ConsDictionary | null;
  perimeters: ConsPerimeter[];
  perimetersTotal: number;
  perimetersPage: number;
  perimeter: ConsPerimeter | null;
  nodes: ConsNode[];
  tree: ConsTreeNode[];
  treeIssues: ConsTreeIssue[];
  treeValid: boolean;
  fxRates: ConsFxRate[];
  mappings: ConsMapping[];
  coaPresets: ConsCoaPreset[];
  activePackage: ConsPackage | null;
  validation: ConsValidation | null;
  result: ConsExecutionResult | null;
  translation: ConsTranslation[];
  journals: ConsJournal[];
  journalPhase: ConsPhase | null;
  journalDetail: ConsJournal | null;
  reconciliation: ConsReconciliation | null;
  lots: ConsLot[];
  calculation: ConsLotCalculation | null;
  goodwill: ConsGoodwill[];
  matrix: ConsMatrix | null;
  cell: ConsCellDetail | null;
  statements: ConsStatements | null;
  audit: ConsAuditEvent[];
}

const PAGE_SIZE = 20;

const INITIAL: GroupConsolidationState = {
  loading: false,
  saving: false,
  error: null,
  dictionary: null,
  perimeters: [],
  perimetersTotal: 0,
  perimetersPage: 1,
  perimeter: null,
  nodes: [],
  tree: [],
  treeIssues: [],
  treeValid: true,
  fxRates: [],
  mappings: [],
  coaPresets: [],
  activePackage: null,
  validation: null,
  result: null,
  translation: [],
  journals: [],
  journalPhase: null,
  journalDetail: null,
  reconciliation: null,
  lots: [],
  calculation: null,
  goodwill: [],
  matrix: null,
  cell: null,
  statements: null,
  audit: [],
};

/** State and calls shared by the pages of the group consolidation module (Mod 383). Every call returns whether it worked; the failure is kept as a translation key. */
export const GroupConsolidationStore = signalStore(
  withState<GroupConsolidationState>(INITIAL),
  withComputed((store) => ({
    perimeterId: computed(() => store.perimeter()?.id ?? null),
    wizardStep: computed(() => {
      const perimeter = store.perimeter();

      return perimeter === null ? 0 : wizardStepIndex(perimeter, store.nodes());
    }),
    progress: computed(() => checksProgress(store.validation()?.checks ?? [])),
    locked: computed(() => store.perimeter()?.status === 'finalized'),
    nodeNames: computed(() => new Map(store.nodes().map((node) => [node.id, node.name]))),
    internalCompanies: computed(() => store.dictionary()?.companies ?? []),
  })),
  withMethods((store, api = inject(GroupConsolidationApiService)) => {
    const attempt = async <T>(
      call: () => Observable<T>,
      options: { saving?: boolean } = {},
    ): Promise<{ ok: true; value: T } | { ok: false }> => {
      patchState(
        store,
        options.saving === true ? { saving: true, error: null } : { loading: true, error: null },
      );

      try {
        const value = await firstValueFrom(call());
        patchState(store, options.saving === true ? { saving: false } : { loading: false });

        return { ok: true, value };
      } catch (error) {
        patchState(store, {
          loading: false,
          saving: false,
          error: problemKey(apiProblem(error)),
        });

        return { ok: false };
      }
    };

    const requirePerimeter = (): string | null => store.perimeter()?.id ?? null;

    const loadNodes = async (): Promise<boolean> => {
      const id = requirePerimeter();

      if (id === null) {
        return false;
      }

      const [list, tree] = await Promise.all([
        attempt(() => api.listNodes(id)),
        attempt(() => api.ownershipTree(id)),
      ]);

      if (list.ok) {
        patchState(store, {
          nodes: list.value.data,
          tree: tree.ok ? tree.value.data : buildOwnershipTree(list.value.data),
        });
      }

      if (tree.ok) {
        patchState(store, {
          treeValid: tree.value.meta.valid,
          treeIssues: tree.value.meta.issues,
        });
      }

      return list.ok && tree.ok;
    };

    const refreshPerimeter = async (): Promise<boolean> => {
      const id = requirePerimeter();

      if (id === null) {
        return false;
      }

      const response = await attempt(() => api.getPerimeter(id));

      if (response.ok) {
        patchState(store, { perimeter: response.value.data });
      }

      return response.ok;
    };

    /** A write on the perimeter children: run it, then reload what depends on it. */
    const write = async <T>(
      call: () => Observable<ConsEnvelope<T>>,
      after: () => Promise<unknown>,
    ): Promise<boolean> => {
      const response = await attempt(call, { saving: true });

      if (response.ok) {
        await after();
      }

      return response.ok;
    };

    const loadPerimeters = async (page = 1): Promise<void> => {
      const response = await attempt(() => api.listPerimeters({ page, per_page: PAGE_SIZE }));

      if (response.ok) {
        patchState(store, {
          perimeters: response.value.data,
          perimetersTotal: response.value.meta.total,
          perimetersPage: page,
        });
      }
    };

    const loadJournals = async (phase: ConsPhase | null = store.journalPhase()): Promise<void> => {
      const id = requirePerimeter();

      if (id === null) {
        return;
      }

      patchState(store, { journalPhase: phase });
      const response = await attempt(() => api.journals(id, phase));

      if (response.ok) {
        patchState(store, { journals: response.value.data });
      }
    };

    const loadLots = async (): Promise<void> => {
      const id = requirePerimeter();

      if (id === null) {
        return;
      }

      const response = await attempt(() => api.lots(id));

      if (response.ok) {
        patchState(store, { lots: response.value.data });
      }
    };

    const loadGoodwill = async (): Promise<void> => {
      const id = requirePerimeter();

      if (id === null) {
        return;
      }

      const response = await attempt(() => api.goodwill(id));

      if (response.ok) {
        patchState(store, { goodwill: response.value.data });
      }
    };

    return {
      loadPerimeters,
      loadJournals,
      loadLots,
      loadGoodwill,

      async loadDictionary(): Promise<void> {
        if (store.dictionary() !== null) {
          return;
        }

        const response = await attempt(() => api.dictionary());

        if (response.ok) {
          patchState(store, { dictionary: response.value.data });
        }
      },

      async savePerimeter(id: string | null, payload: ConsPerimeterPayload): Promise<boolean> {
        const response = await attempt(
          () => (id === null ? api.createPerimeter(payload) : api.updatePerimeter(id, payload)),
          { saving: true },
        );

        if (response.ok) {
          await loadPerimeters(store.perimetersPage());
        }

        return response.ok;
      },

      async deletePerimeter(id: string): Promise<boolean> {
        const response = await attempt(() => api.deletePerimeter(id), { saving: true });

        if (response.ok) {
          await loadPerimeters(store.perimetersPage());
        }

        return response.ok;
      },

      /** Opens a perimeter: clears everything that belongs to the previous one, then loads the perimeter and its nodes. */
      async openPerimeter(id: string): Promise<boolean> {
        if (store.perimeter()?.id === id) {
          return true;
        }

        patchState(store, {
          ...INITIAL,
          dictionary: store.dictionary(),
          perimeters: store.perimeters(),
          perimetersTotal: store.perimetersTotal(),
          perimetersPage: store.perimetersPage(),
        });

        const response = await attempt(() => api.getPerimeter(id));

        if (!response.ok) {
          return false;
        }

        patchState(store, { perimeter: response.value.data });

        return loadNodes();
      },

      refreshPerimeter,
      loadNodes,

      saveNode(nodeId: string | null, payload: ConsNodePayload): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return Promise.resolve(false);
        }

        return write(
          () => (nodeId === null ? api.createNode(id, payload) : api.updateNode(nodeId, payload)),
          async () => {
            await loadNodes();
            await refreshPerimeter();
          },
        );
      },

      deleteNode(nodeId: string): Promise<boolean> {
        return write(
          () => api.deleteNode(nodeId),
          async () => {
            await loadNodes();
            await refreshPerimeter();
          },
        );
      },

      async loadFxRates(): Promise<void> {
        const id = requirePerimeter();

        if (id === null) {
          return;
        }

        const response = await attempt(() => api.fxRates(id));

        if (response.ok) {
          patchState(store, { fxRates: response.value.data });
        }
      },

      async saveFxRates(rates: ConsFxRate[]): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return false;
        }

        const response = await attempt(() => api.saveFxRates(id, rates), { saving: true });

        if (response.ok) {
          patchState(store, { fxRates: response.value.data });
        }

        return response.ok;
      },

      async loadMappings(): Promise<void> {
        const id = requirePerimeter();

        if (id === null) {
          return;
        }

        const response = await attempt(() => api.mappings(id));

        if (response.ok) {
          patchState(store, { mappings: response.value.data });
        }
      },

      async saveMappings(mappings: ConsMapping[]): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return false;
        }

        const response = await attempt(() => api.saveMappings(id, mappings), { saving: true });

        if (response.ok) {
          patchState(store, { mappings: response.value.data });
        }

        return response.ok;
      },

      async loadCoaPresets(): Promise<void> {
        const standard = store.perimeter()?.accounting_standard;
        const response = await attempt(() => api.coaPresets(standard));

        if (response.ok) {
          patchState(store, { coaPresets: response.value.data });
        }
      },

      async loadPackage(nodeId: string): Promise<void> {
        patchState(store, { activePackage: null });
        const response = await attempt(() => api.getPackage(nodeId));

        if (response.ok) {
          patchState(store, { activePackage: response.value.data });
        }
      },

      async importPackage(nodeId: string, file: File): Promise<boolean> {
        const response = await attempt(() => api.importPackage(nodeId, file), { saving: true });

        if (response.ok) {
          patchState(store, { activePackage: response.value.data });
          await loadNodes();
        }

        return response.ok;
      },

      async extractPackage(nodeId: string): Promise<boolean> {
        const response = await attempt(() => api.extractPackage(nodeId), { saving: true });

        if (response.ok) {
          patchState(store, { activePackage: response.value.data });
          await loadNodes();
        }

        return response.ok;
      },

      async deletePackage(nodeId: string): Promise<boolean> {
        const response = await attempt(() => api.deletePackage(nodeId), { saving: true });

        if (response.ok) {
          patchState(store, { activePackage: null });
          await loadNodes();
        }

        return response.ok;
      },

      async loadValidation(): Promise<void> {
        const id = requirePerimeter();

        if (id === null) {
          return;
        }

        const response = await attempt(() => api.validation(id));

        if (response.ok) {
          patchState(store, { validation: response.value.data });
        }
      },

      async execute(finalize = false): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return false;
        }

        const response = await attempt(() => api.execute(id, finalize), { saving: true });

        if (response.ok) {
          patchState(store, {
            result: response.value.data,
            perimeter: response.value.data.perimeter,
          });
        }

        return response.ok;
      },

      async finalize(): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return false;
        }

        const response = await attempt(() => api.finalize(id), { saving: true });

        if (response.ok) {
          patchState(store, { perimeter: response.value.data });
        }

        return response.ok;
      },

      async reopen(): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return false;
        }

        const response = await attempt(() => api.reopen(id), { saving: true });

        if (response.ok) {
          patchState(store, { perimeter: response.value.data, result: null });
        }

        return response.ok;
      },

      async loadTranslation(): Promise<void> {
        const id = requirePerimeter();

        if (id === null) {
          return;
        }

        const response = await attempt(() => api.translation(id, true));

        if (response.ok) {
          patchState(store, { translation: response.value.data });
        }
      },

      async openJournal(journalId: string | null): Promise<void> {
        if (journalId === null) {
          patchState(store, { journalDetail: null });

          return;
        }

        const response = await attempt(() => api.journal(journalId));

        if (response.ok) {
          patchState(store, { journalDetail: response.value.data });
        }
      },

      async postJournal(payload: ConsManualJournalPayload): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return false;
        }

        return write(
          () => api.createJournal(id, payload),
          () => loadJournals(),
        );
      },

      deleteJournal(journalId: string): Promise<boolean> {
        return write(
          () => api.deleteJournal(journalId),
          async () => {
            patchState(store, { journalDetail: null });
            await loadJournals();
          },
        );
      },

      async loadReconciliation(): Promise<void> {
        const id = requirePerimeter();

        if (id === null) {
          return;
        }

        const response = await attempt(() => api.reconciliation(id));

        if (response.ok) {
          patchState(store, { reconciliation: response.value.data });
        }
      },

      saveLot(lotId: string | null, payload: ConsLotPayload): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return Promise.resolve(false);
        }

        return write(
          () => (lotId === null ? api.createLot(id, payload) : api.updateLot(lotId, payload)),
          async () => {
            patchState(store, { calculation: null });
            await loadLots();
          },
        );
      },

      importLots(): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return Promise.resolve(false);
        }

        return write(
          () => api.importLots(id),
          async () => {
            patchState(store, { calculation: null });
            await loadLots();
          },
        );
      },

      deleteLot(lotId: string): Promise<boolean> {
        return write(
          () => api.deleteLot(lotId),
          async () => {
            patchState(store, { calculation: null });
            await loadLots();
          },
        );
      },

      async calculateLots(): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return false;
        }

        const response = await attempt(() => api.calculateLots(id));

        if (response.ok) {
          patchState(store, { calculation: response.value.data });
        }

        return response.ok;
      },

      async recordImpairment(nodeId: string, amount: string, reason: string): Promise<boolean> {
        const id = requirePerimeter();

        if (id === null) {
          return false;
        }

        return write(
          () => api.recordImpairment(id, nodeId, { amount, reason }),
          () => loadGoodwill(),
        );
      },

      async loadMatrix(): Promise<void> {
        const id = requirePerimeter();

        if (id === null) {
          return;
        }

        const response = await attempt(() => api.matrix(id));

        if (response.ok) {
          patchState(store, { matrix: response.value.data });
        }
      },

      async openCell(accountCode: string | null, column = ''): Promise<void> {
        const id = requirePerimeter();

        if (accountCode === null || id === null) {
          patchState(store, { cell: null });

          return;
        }

        patchState(store, { cell: null });
        const response = await attempt(() => api.matrixCell(id, accountCode, column));

        if (response.ok) {
          patchState(store, { cell: response.value.data });
        }
      },

      async loadStatements(): Promise<void> {
        const id = requirePerimeter();

        if (id === null) {
          return;
        }

        const response = await attempt(() => api.statements(id));

        if (response.ok) {
          patchState(store, { statements: response.value.data });
        }
      },

      async loadAudit(): Promise<void> {
        const id = requirePerimeter();

        if (id === null) {
          return;
        }

        const response = await attempt(() => api.auditTrail(id));

        if (response.ok) {
          patchState(store, { audit: response.value.data });
        }
      },

      /** Downloads the Excel or XBRL file of the perimeter. */
      async exportFile(format: ConsExportFormat): Promise<boolean> {
        const perimeter = store.perimeter();

        if (perimeter === null) {
          return false;
        }

        const response = await attempt(() => api.exportFile(perimeter.id, format));

        if (response.ok) {
          saveBlob(response.value, exportFilename(perimeter, format));
        }

        return response.ok;
      },

      clearError(): void {
        patchState(store, { error: null });
      },
    };
  }),
);
