import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CommunicationApiService,
  CommunicationLivePreview,
  CommunicationLivePreviewRequest,
  CommunicationPlaceholder,
  CommunicationSaveTemplateRequest,
  CommunicationTemplateResource,
  InvoiceResource,
  InvoicingExtraApiService,
} from '@core';

export interface CommunicationTemplatesState {
  templates: CommunicationTemplateResource[];
  placeholders: CommunicationPlaceholder[];
  preview: CommunicationLivePreview | null;
  invoices: InvoiceResource[];
  loading: boolean;
  saving: boolean;
  previewing: boolean;
  /** A translation key or the message sent by the API. */
  error: string | null;
}

const initialState: CommunicationTemplatesState = {
  templates: [],
  placeholders: [],
  preview: null,
  invoices: [],
  loading: false,
  saving: false,
  previewing: false,
  error: null,
};

/** The message the API sent for a failed call (validation error first), or null when it sent none. */
export function templateErrorMessage(error: unknown): string | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const body = error.error as { message?: string; detail?: string; errors?: Record<string, string[]> } | null;
  const first = body?.errors ? Object.values(body.errors).flat()[0] : undefined;
  return first ?? body?.detail ?? body?.message ?? null;
}

/** State of the template editor: templates, placeholder catalogue, the live preview and the invoices to preview with. */
export const CommunicationTemplatesStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(CommunicationApiService), invoicing = inject(InvoicingExtraApiService)) => {
    const run = async (action: () => Promise<void>, flag: 'loading' | 'saving'): Promise<boolean> => {
      patchState(store, flag === 'loading' ? { loading: true, error: null } : { saving: true, error: null });
      try {
        await action();
        return true;
      } catch (error) {
        patchState(store, { error: templateErrorMessage(error) ?? 'COMM_TEMPLATES.LOAD_ERROR' });
        return false;
      } finally {
        patchState(store, flag === 'loading' ? { loading: false } : { saving: false });
      }
    };

    const refresh = async (): Promise<void> => {
      const response = await firstValueFrom(api.getTemplates({ per_page: 100 }));
      patchState(store, { templates: response.data });
    };

    return {
      load: (): Promise<boolean> =>
        run(async () => {
          if (store.placeholders().length === 0) {
            const placeholders = await firstValueFrom(api.getPlaceholders());
            patchState(store, { placeholders: placeholders.data });
          }
          await refresh();
        }, 'loading'),

      save: (id: string | null, payload: CommunicationSaveTemplateRequest): Promise<boolean> =>
        run(async () => {
          await firstValueFrom(id ? api.updateTemplate(id, payload) : api.createTemplate(payload));
          await refresh();
        }, 'saving'),

      remove: (id: string): Promise<boolean> =>
        run(async () => {
          await firstValueFrom(api.deleteTemplate(id));
          await refresh();
        }, 'saving'),

      /** Renders the text being typed; a failed preview keeps the last good one and shows the reason. */
      renderPreview: async (request: CommunicationLivePreviewRequest): Promise<void> => {
        patchState(store, { previewing: true });
        try {
          const response = await firstValueFrom(api.livePreview(request));
          patchState(store, { preview: response.data, error: null });
        } catch (error) {
          patchState(store, { error: templateErrorMessage(error) ?? 'COMM_TEMPLATES.PREVIEW_ERROR' });
        } finally {
          patchState(store, { previewing: false });
        }
      },

      /** The letter PDF, or null when it could not be rendered. */
      letterPdf: async (request: CommunicationLivePreviewRequest): Promise<Blob | null> => {
        try {
          return await firstValueFrom(api.downloadLetterPdf(request));
        } catch (error) {
          patchState(store, { error: templateErrorMessage(error) ?? 'COMM_TEMPLATES.PDF_ERROR' });
          return null;
        }
      },

      searchInvoices: async (term: string): Promise<void> => {
        try {
          const response = await firstValueFrom(invoicing.getInvoices({ search: term, per_page: 20 }));
          patchState(store, { invoices: response.data });
        } catch {
          patchState(store, { invoices: [] });
        }
      },

      clearPreview: (): void => patchState(store, { preview: null }),
    };
  }),
);
