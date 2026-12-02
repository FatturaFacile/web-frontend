import { inject } from '@angular/core';
import { ClmContractsApiService } from '@data-access/clm/clm-contracts-api.service';
import { ClmClauseTemplate, ClmSaveClauseTemplateRequest } from '@domain/clm/clm-contract.models';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';

export interface ClmClauseLibraryState {
  templates: ClmClauseTemplate[];
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: ClmClauseLibraryState = {
  templates: [],
  loading: false,
  saving: false,
  error: null,
};

export const ClmClauseLibraryStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(ClmContractsApiService)) => {
    const loadTemplates = async (params?: {
      category?: string;
      governing_law?: string;
      is_onerous_art_1341?: boolean;
      search?: string;
    }): Promise<void> => {
      patchState(store, { loading: true, error: null });
      try {
        const res = await firstValueFrom(api.listClauseTemplates({ ...params, active_only: false }));
        patchState(store, { templates: res.data, loading: false });
      } catch {
        patchState(store, { loading: false, error: 'CLM.ERR.LOAD_FAILED' });
      }
    };

    return {
      loadTemplates,
      saveTemplate: async (
        payload: ClmSaveClauseTemplateRequest,
        editingId: string | null,
      ): Promise<boolean> => {
        patchState(store, { saving: true, error: null });
        try {
          if (editingId) {
            await firstValueFrom(api.updateClauseTemplate(editingId, payload));
          } else {
            await firstValueFrom(api.createClauseTemplate(payload));
          }
          patchState(store, { saving: false });
          await loadTemplates();
          return true;
        } catch {
          patchState(store, { saving: false, error: 'CLM.ERR.ACTION_FAILED' });
          return false;
        }
      },
      deleteTemplate: async (id: string): Promise<boolean> => {
        patchState(store, { saving: true, error: null });
        try {
          await firstValueFrom(api.deleteClauseTemplate(id));
          patchState(store, { saving: false });
          await loadTemplates();
          return true;
        } catch {
          patchState(store, { saving: false, error: 'CLM.ERR.ACTION_FAILED' });
          return false;
        }
      },
    };
  }),
);
