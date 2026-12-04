import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CfDefinition,
  CfDefinitionPayload,
  CfDictionary,
  CfEntity,
  CfForm,
  CfLayout,
  CustomFieldsApiService,
} from '@core';
import { withUnplacedFields } from './custom-fields.util';

export interface CfOutcome {
  ok: boolean;
  /** Field errors of a 422 answer, by field path, already localised by the API. */
  errors: Record<string, string[]>;
  /** Localised refusal text (first error or the API message). */
  message: string | null;
}

const SUCCESS: CfOutcome = { ok: true, errors: {}, message: null };

/** Reads the answer of a refused request (Laravel 422 with `errors` / `message`). */
export function failureOf(error: unknown): CfOutcome {
  const body = (error as { error?: { message?: string; errors?: Record<string, string[]> } })
    ?.error;
  const errors = body?.errors ?? {};
  const first = Object.values(errors)[0]?.[0] ?? body?.message ?? null;
  return { ok: false, errors, message: first };
}

async function attempt(action: () => Promise<unknown>): Promise<CfOutcome> {
  try {
    await action();
    return SUCCESS;
  } catch (error) {
    return failureOf(error);
  }
}

// --- Dictionary (catalogues of the module) ---

export interface CfLookupState {
  dictionary: CfDictionary | null;
  loaded: boolean;
}

export const CustomFieldsLookupStore = signalStore(
  { providedIn: 'root' },
  withState<CfLookupState>({ dictionary: null, loaded: false }),
  withComputed((store) => ({
    catalogs: computed(() => store.dictionary()?.catalogs ?? null),
  })),
  withMethods((store, api = inject(CustomFieldsApiService)) => ({
    load: async (force = false): Promise<void> => {
      if (store.loaded() && !force) {
        return;
      }
      try {
        const dictionary = await firstValueFrom(api.getDictionary());
        patchState(store, { dictionary: dictionary.data, loaded: true });
      } catch {
        patchState(store, { loaded: false });
      }
    },
  })),
);

// --- Runtime forms (what a customer / product / quote / invoice form renders) ---

export interface CfFormsState {
  forms: Partial<Record<CfEntity, CfForm>>;
  loading: Partial<Record<CfEntity, boolean>>;
}

/** The active fields and the layout of each entity, loaded once per entity and refreshed when the builder saves. */
export const CustomFieldsFormStore = signalStore(
  { providedIn: 'root' },
  withState<CfFormsState>({ forms: {}, loading: {} }),
  withMethods((store, api = inject(CustomFieldsApiService)) => ({
    load: async (entity: CfEntity, force = false): Promise<void> => {
      if ((store.forms()[entity] && !force) || store.loading()[entity]) {
        return;
      }
      patchState(store, { loading: { ...store.loading(), [entity]: true } });
      try {
        const form = await firstValueFrom(api.getForm(entity));
        const data = form.data;
        patchState(store, {
          forms: {
            ...store.forms(),
            [entity]: {
              ...data,
              layout: withUnplacedFields(
                data.layout,
                data.fields.map((f) => f.key),
              ),
            },
          },
        });
      } catch {
        // The form renders nothing when the fields cannot be loaded; the entity form itself keeps working.
      } finally {
        patchState(store, { loading: { ...store.loading(), [entity]: false } });
      }
    },
    forget: (entity: CfEntity): void => {
      const { [entity]: _removed, ...rest } = store.forms();
      patchState(store, { forms: rest });
    },
  })),
);

// --- Form builder (administration) ---

export interface CfBuilderState {
  entity: CfEntity;
  definitions: CfDefinition[];
  layout: CfLayout | null;
  loading: boolean;
  saving: boolean;
}

export const CustomFieldsBuilderStore = signalStore(
  { providedIn: 'root' },
  withState<CfBuilderState>({
    entity: 'customer',
    definitions: [],
    layout: null,
    loading: false,
    saving: false,
  }),
  withComputed((store) => ({
    active: computed(() =>
      store.definitions().filter((definition) => definition.archived_at === null),
    ),
    archived: computed(() =>
      store.definitions().filter((definition) => definition.archived_at !== null),
    ),
  })),
  withMethods(
    (store, api = inject(CustomFieldsApiService), forms = inject(CustomFieldsFormStore)) => {
      const reload = async (): Promise<void> => {
        patchState(store, { loading: true });
        try {
          const entity = store.entity();
          const [definitions, layout] = await Promise.all([
            firstValueFrom(api.listDefinitions(entity, true)),
            firstValueFrom(api.getLayout(entity)),
          ]);
          patchState(store, { definitions: definitions.data, layout: layout.data.layout });
        } finally {
          patchState(store, { loading: false });
        }
      };

      const written = async (action: () => Promise<unknown>): Promise<CfOutcome> => {
        patchState(store, { saving: true });
        const outcome = await attempt(action);
        patchState(store, { saving: false });
        if (outcome.ok) {
          forms.forget(store.entity());
          await reload();
        }
        return outcome;
      };

      return {
        reload,
        selectEntity: async (entity: CfEntity): Promise<void> => {
          patchState(store, { entity, definitions: [], layout: null });
          await reload();
        },
        saveDefinition: (id: string | null, payload: CfDefinitionPayload): Promise<CfOutcome> =>
          written(() =>
            firstValueFrom(id ? api.updateDefinition(id, payload) : api.createDefinition(payload)),
          ),
        archive: (id: string): Promise<CfOutcome> =>
          written(() => firstValueFrom(api.archiveDefinition(id))),
        restore: (id: string): Promise<CfOutcome> =>
          written(() => firstValueFrom(api.restoreDefinition(id))),
        /** Saves the layout and the order of the fields (position, tab and section) in two calls. */
        saveLayout: (layout: CfLayout): Promise<CfOutcome> =>
          written(async () => {
            const entity = store.entity();
            await firstValueFrom(api.saveLayout(entity, layout));
            const items: {
              id: string;
              position: number;
              tab_key: string | null;
              section_key: string | null;
            }[] = [];
            let position = 0;
            for (const tab of layout.tabs) {
              for (const section of tab.sections) {
                for (const key of section.fields) {
                  const definition = store
                    .definitions()
                    .find((candidate) => candidate.key === key && candidate.archived_at === null);
                  if (definition) {
                    items.push({
                      id: definition.id,
                      position: position++,
                      tab_key: tab.key,
                      section_key: section.key,
                    });
                  }
                }
              }
            }
            if (items.length > 0) {
              await firstValueFrom(api.reorderDefinitions(entity, items));
            }
          }),
      };
    },
  ),
);
