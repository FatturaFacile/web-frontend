import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  PdBindingCategory,
  PdDocumentType,
  PdElement,
  PdLanguage,
  PdLayoutSchema,
  PdLetterheadProfile,
  PdLetterheadProfileWrite,
  PdOrientation,
  PdPageMeta,
  PdPageSize,
  PdPreviewRequest,
  PdPreviewResult,
  PdProtectedZone,
  PdTemplateDetail,
  PdTemplateFilters,
  PdTemplateSummary,
  PdTemplateWrite,
  PdVersionSummary,
  PdViolation,
  PdZoneType,
  PrintDesignerApiService,
} from '@core';
import {
  canPlace,
  createElement,
  lockedRects,
  pageDimensions,
  rectOf,
  resolveMove,
  resolveResize,
  SWISS_QR_BILL_HEIGHT_MM,
  zoneRect,
} from './designer-geometry';
import { failure, PdFeedback, success, violationsOf } from './pd.util';

const EMPTY_META: PdPageMeta = { current_page: 1, last_page: 1, per_page: 25, total: 0 };

// --- Template list ---

export interface PdListState {
  items: PdTemplateSummary[];
  meta: PdPageMeta;
  filters: PdTemplateFilters;
  loading: boolean;
  feedback: PdFeedback | null;
}

export const PdListStore = signalStore(
  withState<PdListState>({
    items: [],
    meta: EMPTY_META,
    filters: {},
    loading: false,
    feedback: null,
  }),
  withMethods((store, api = inject(PrintDesignerApiService)) => ({
    async load(filters: PdTemplateFilters = store.filters()): Promise<void> {
      patchState(store, { loading: true, filters, feedback: null });
      try {
        const response = await firstValueFrom(api.listTemplates(filters));
        patchState(store, {
          items: response.data,
          meta: response.meta ?? EMPTY_META,
          loading: false,
        });
      } catch (error) {
        patchState(store, { loading: false, feedback: failure(error) });
      }
    },
    async remove(id: string): Promise<void> {
      try {
        await firstValueFrom(api.deleteTemplate(id));
        patchState(store, {
          items: store.items().filter((item) => item.id !== id),
          feedback: success('PRINTD.UI.list.deleted'),
        });
      } catch (error) {
        patchState(store, { feedback: failure(error) });
      }
    },
    /** Copies the template into the company and reads the page again, so the copy shows where the server sorts it. */
    async duplicate(id: string): Promise<void> {
      try {
        await firstValueFrom(api.duplicateTemplate(id));
        const response = await firstValueFrom(api.listTemplates(store.filters()));
        patchState(store, {
          items: response.data,
          meta: response.meta ?? EMPTY_META,
          feedback: success('RES.MSG.DONE'),
        });
      } catch (error) {
        patchState(store, { feedback: failure(error) });
      }
    },
    async makeDefault(id: string): Promise<void> {
      try {
        const response = await firstValueFrom(api.setDefault(id));
        const updated = response.data;
        patchState(store, {
          items: store
            .items()
            .map((item) =>
              item.document_type === updated.document_type
                ? { ...item, is_default_for_tenant: item.id === updated.id }
                : item,
            ),
          feedback: success('PRINTD.UI.list.defaultSet'),
        });
      } catch (error) {
        patchState(store, { feedback: failure(error) });
      }
    },
  })),
);

// --- Letterhead profiles ---

export interface PdLetterheadState {
  profiles: PdLetterheadProfile[];
  loading: boolean;
  feedback: PdFeedback | null;
}

export const PdLetterheadStore = signalStore(
  withState<PdLetterheadState>({ profiles: [], loading: false, feedback: null }),
  withMethods((store, api = inject(PrintDesignerApiService)) => ({
    async load(): Promise<void> {
      patchState(store, { loading: true });
      try {
        const response = await firstValueFrom(api.listLetterheads());
        patchState(store, { profiles: response.data, loading: false });
      } catch (error) {
        patchState(store, { loading: false, feedback: failure(error) });
      }
    },
    async save(id: string | null, payload: PdLetterheadProfileWrite): Promise<boolean> {
      try {
        if (id === null) {
          await firstValueFrom(api.createLetterhead(payload));
        } else {
          await firstValueFrom(api.updateLetterhead(id, payload));
        }
        patchState(store, { feedback: success('PRINTD.UI.letterhead.saved') });
        const response = await firstValueFrom(api.listLetterheads());
        patchState(store, { profiles: response.data });
        return true;
      } catch (error) {
        patchState(store, { feedback: failure(error) });
        return false;
      }
    },
    async remove(id: string): Promise<void> {
      try {
        await firstValueFrom(api.deleteLetterhead(id));
        patchState(store, {
          profiles: store.profiles().filter((profile) => profile.id !== id),
          feedback: success('PRINTD.UI.letterhead.deleted'),
        });
      } catch (error) {
        patchState(store, { feedback: failure(error) });
      }
    },
  })),
);

// --- Designer ---

export interface PdDraft {
  name: string;
  description: string | null;
  document_type: PdDocumentType;
  page_size: PdPageSize;
  custom_width_mm: number | null;
  custom_height_mm: number | null;
  orientation: PdOrientation;
  letterhead_profile_id: string | null;
  css_print_styles: string | null;
  elements: PdElement[];
  zones: PdProtectedZone[];
  is_default_for_tenant: boolean;
  is_active: boolean;
}

export interface PdDesignerState {
  templateId: string | null;
  versionNumber: number;
  draft: PdDraft;
  selectedId: string | null;
  dirty: boolean;
  saving: boolean;
  loading: boolean;
  violations: PdViolation[];
  warnings: PdViolation[];
  compliance: { six_certified: boolean; fattura_pa_compliant: boolean };
  bindings: PdBindingCategory[];
  versions: PdVersionSummary[];
  preview: PdPreviewResult | null;
  previewing: boolean;
  previewLanguage: PdLanguage;
  /** Last refusal of a drop or move: shown as a hint by the canvas. */
  placementRefusal: 'outside_page' | 'locked_zone' | null;
  feedback: PdFeedback | null;
}

export function emptyDraft(documentType: PdDocumentType = 'invoice'): PdDraft {
  return {
    name: '',
    description: null,
    document_type: documentType,
    page_size: documentType === 'zpl_label' ? 'custom_label' : 'a4',
    custom_width_mm: documentType === 'zpl_label' ? 100 : null,
    custom_height_mm: documentType === 'zpl_label' ? 150 : null,
    orientation: 'portrait',
    letterhead_profile_id: null,
    css_print_styles: null,
    elements: [],
    zones: [],
    is_default_for_tenant: false,
    is_active: true,
  };
}

function draftOf(detail: PdTemplateDetail): PdDraft {
  return {
    name: detail.name,
    description: detail.description,
    document_type: detail.document_type,
    page_size: detail.page_size,
    custom_width_mm: detail.custom_width_mm,
    custom_height_mm: detail.custom_height_mm,
    orientation: detail.orientation,
    letterhead_profile_id: detail.letterhead_profile_id,
    css_print_styles: detail.css_print_styles,
    elements: detail.layout_schema_json.elements ?? [],
    zones: detail.protected_zones,
    is_default_for_tenant: detail.is_default_for_tenant,
    is_active: detail.is_active,
  };
}

/** The request body of the draft (also sent as the unsaved `draft` of a preview). */
export function toWritePayload(draft: PdDraft, changeSummary?: string | null): PdTemplateWrite {
  const layout: PdLayoutSchema = { schema_version: 1, elements: draft.elements };
  return {
    name: draft.name,
    description: draft.description,
    document_type: draft.document_type,
    page_size: draft.page_size,
    custom_width_mm: draft.custom_width_mm,
    custom_height_mm: draft.custom_height_mm,
    orientation: draft.orientation,
    letterhead_profile_id: draft.letterhead_profile_id,
    layout_schema_json: layout,
    css_print_styles: draft.css_print_styles,
    is_default_for_tenant: draft.is_default_for_tenant,
    is_active: draft.is_active,
    change_summary: changeSummary ?? null,
    protected_zones: draft.zones.map((zone) => ({
      zone_type: zone.zone_type,
      perforation_scissors_line_enabled: zone.perforation_scissors_line_enabled,
      enforced_font_family: zone.enforced_font_family,
      is_locked: zone.is_locked,
    })),
  };
}

function localZone(type: PdZoneType): PdProtectedZone {
  const swiss = type === 'swiss_qr_bill_bottom_105mm';
  return {
    id: `local-${type}`,
    zone_type: type,
    locked_dimensions_mm: swiss
      ? { width: 210, height: SWISS_QR_BILL_HEIGHT_MM, anchor: 'bottom_last_page' }
      : { width: 210, height: 20, anchor: 'bottom_every_page' },
    enforced_font_family: swiss ? 'Liberation Sans' : null,
    perforation_scissors_line_enabled: swiss,
    is_locked: true,
  };
}

const initialState: PdDesignerState = {
  templateId: null,
  versionNumber: 0,
  draft: emptyDraft(),
  selectedId: null,
  dirty: false,
  saving: false,
  loading: false,
  violations: [],
  warnings: [],
  compliance: { six_certified: false, fattura_pa_compliant: false },
  bindings: [],
  versions: [],
  preview: null,
  previewing: false,
  previewLanguage: 'it',
  placementRefusal: null,
  feedback: null,
};

export const PdDesignerStore = signalStore(
  withState<PdDesignerState>(initialState),
  withComputed((store) => ({
    page: computed(() => {
      const d = store.draft();
      return pageDimensions(d.page_size, d.orientation, d.custom_width_mm, d.custom_height_mm);
    }),
    selected: computed(
      () => store.draft().elements.find((el) => el.id === store.selectedId()) ?? null,
    ),
    swissZone: computed(
      () =>
        store.draft().zones.find((zone) => zone.zone_type === 'swiss_qr_bill_bottom_105mm') ?? null,
    ),
    italianZone: computed(
      () =>
        store
          .draft()
          .zones.find((zone) => zone.zone_type === 'italian_fattura_pa_courtesy_footer') ?? null,
    ),
  })),
  withComputed((store) => ({
    locks: computed(() => lockedRects(store.draft().zones, store.page())),
    errorCount: computed(() => store.violations().length),
  })),
  withMethods((store, api = inject(PrintDesignerApiService)) => {
    const touch = (draft: PdDraft, extra: Partial<PdDesignerState> = {}): void =>
      patchState(store, { draft, dirty: true, ...extra });

    /** Adds an element at its place; refused when it would cover a locked zone. Returns whether it was added. */
    const place = (element: PdElement): boolean => {
      const check = canPlace(rectOf(element), store.locks(), store.page());
      if (!check.ok && element.type !== 'swiss_qr_bill') {
        patchState(store, { placementRefusal: check.reason ?? null });
        return false;
      }
      const zIndex = Math.max(0, ...store.draft().elements.map((el) => el.z_index)) + 1;
      touch(
        {
          ...store.draft(),
          elements: [...store.draft().elements, { ...element, z_index: zIndex }],
        },
        { selectedId: element.id, placementRefusal: null },
      );
      return true;
    };

    return {
      reset(documentType: PdDocumentType = 'invoice'): void {
        patchState(store, {
          ...initialState,
          draft: emptyDraft(documentType),
          previewLanguage: store.previewLanguage(),
        });
      },

      async load(id: string): Promise<void> {
        patchState(store, { loading: true, feedback: null });
        try {
          const response = await firstValueFrom(api.getTemplate(id));
          const detail = response.data;
          patchState(store, {
            templateId: detail.id,
            versionNumber: detail.version_number,
            draft: draftOf(detail),
            versions: detail.versions,
            compliance: detail.compliance,
            selectedId: null,
            dirty: false,
            loading: false,
            violations: [],
            warnings: [],
          });
        } catch (error) {
          patchState(store, { loading: false, feedback: failure(error) });
        }
      },

      async loadBindings(documentType?: PdDocumentType): Promise<void> {
        try {
          const response = await firstValueFrom(api.getBindingFields(documentType));
          patchState(store, { bindings: response.data });
        } catch (error) {
          patchState(store, { feedback: failure(error) });
        }
      },

      select(id: string | null): void {
        patchState(store, { selectedId: id });
      },

      setMeta(patch: Partial<Omit<PdDraft, 'elements' | 'zones'>>): void {
        touch({ ...store.draft(), ...patch });
      },

      setPreviewLanguage(language: PdLanguage): void {
        patchState(store, { previewLanguage: language });
      },

      addElement: place,

      /** Drops a palette item or a binding field at (x, y) mm. */
      dropElement(type: PdElement['type'], x: number, y: number, binding?: string): boolean {
        return place(createElement(type, x, y, store.page(), 1, binding));
      },

      /** Moves an element; the result stops above a locked zone. Elements of a locked zone cannot move. */
      moveElement(id: string, x: number, y: number): void {
        const element = store.draft().elements.find((el) => el.id === id);
        if (element === undefined || element.type === 'swiss_qr_bill') {
          return;
        }
        const next = resolveMove(rectOf(element), { x, y }, store.locks(), store.page());
        const refused = Math.abs(next.y - y) > 0.001 && y > next.y;
        touch(
          {
            ...store.draft(),
            elements: store
              .draft()
              .elements.map((el) => (el.id === id ? { ...el, x: next.x, y: next.y } : el)),
          },
          { placementRefusal: refused ? 'locked_zone' : null },
        );
      },

      resizeElement(id: string, width: number, height: number): void {
        const element = store.draft().elements.find((el) => el.id === id);
        if (element === undefined || element.type === 'swiss_qr_bill') {
          return;
        }
        const next = resolveResize(rectOf(element), { width, height }, store.locks(), store.page());
        touch({
          ...store.draft(),
          elements: store
            .draft()
            .elements.map((el) =>
              el.id === id ? { ...el, width: next.width, height: next.height } : el,
            ),
        });
      },

      updateElement(id: string, patch: Partial<PdElement>): void {
        const element = store.draft().elements.find((el) => el.id === id);
        if (element === undefined) {
          return;
        }
        if (
          element.type === 'swiss_qr_bill' &&
          ('x' in patch || 'y' in patch || 'width' in patch || 'height' in patch)
        ) {
          return;
        }
        const merged = { ...element, ...patch };
        const check = canPlace(rectOf(merged), store.locks(), store.page());
        if (!check.ok && element.type !== 'swiss_qr_bill') {
          patchState(store, { placementRefusal: check.reason ?? null });
          return;
        }
        touch(
          {
            ...store.draft(),
            elements: store.draft().elements.map((el) => (el.id === id ? merged : el)),
          },
          { placementRefusal: null },
        );
      },

      removeElement(id: string): void {
        const element = store.draft().elements.find((el) => el.id === id);
        if (
          element === undefined ||
          (element.type === 'swiss_qr_bill' && store.swissZone()?.is_locked)
        ) {
          return;
        }
        touch(
          { ...store.draft(), elements: store.draft().elements.filter((el) => el.id !== id) },
          { selectedId: store.selectedId() === id ? null : store.selectedId() },
        );
      },

      /** Switches a protected regulatory zone on or off; the Swiss zone carries its payment slip element. */
      setZone(type: PdZoneType, enabled: boolean): void {
        const draft = store.draft();
        const zones = draft.zones.filter((zone) => zone.zone_type !== type);
        let elements = draft.elements;
        if (enabled) {
          zones.push(localZone(type));
          if (
            type === 'swiss_qr_bill_bottom_105mm' &&
            !elements.some((el) => el.type === 'swiss_qr_bill')
          ) {
            elements = [...elements, createElement('swiss_qr_bill', 0, 0, store.page(), 1)];
          }
        } else if (type === 'swiss_qr_bill_bottom_105mm') {
          elements = elements.filter((el) => el.type !== 'swiss_qr_bill');
        }
        touch({ ...draft, zones, elements });
      },

      setScissors(enabled: boolean): void {
        const draft = store.draft();
        touch({
          ...draft,
          zones: draft.zones.map((zone) =>
            zone.zone_type === 'swiss_qr_bill_bottom_105mm'
              ? { ...zone, perforation_scissors_line_enabled: enabled }
              : zone,
          ),
          elements: draft.elements.map((el) =>
            el.type === 'swiss_qr_bill' && el.qr_bill
              ? { ...el, qr_bill: { ...el.qr_bill, perforation_scissors_line: enabled } }
              : el,
          ),
        });
      },

      zoneBox(type: PdZoneType) {
        return zoneRect(type, store.page());
      },

      async validate(): Promise<boolean> {
        try {
          const response = await firstValueFrom(api.validate(toWritePayload(store.draft())));
          patchState(store, {
            violations: response.data.violations,
            warnings: response.data.warnings,
            compliance: response.data.compliance,
          });
          return response.data.valid;
        } catch (error) {
          patchState(store, { violations: violationsOf(error), feedback: failure(error) });
          return false;
        }
      },

      async save(changeSummary?: string | null): Promise<string | null> {
        patchState(store, { saving: true, feedback: null });
        try {
          const payload = toWritePayload(store.draft(), changeSummary);
          const id = store.templateId();
          const response = await firstValueFrom(
            id === null ? api.createTemplate(payload) : api.updateTemplate(id, payload),
          );
          const detail = response.data;
          patchState(store, {
            templateId: detail.id,
            versionNumber: detail.version_number,
            draft: draftOf(detail),
            versions: detail.versions,
            compliance: detail.compliance,
            dirty: false,
            saving: false,
            violations: [],
            warnings: [],
            feedback: success('PRINTD.UI.designer.saved'),
          });
          return detail.id;
        } catch (error) {
          patchState(store, {
            saving: false,
            violations: violationsOf(error),
            feedback: failure(error, 'PRINTD.UI.designer.saveFailed'),
          });
          return null;
        }
      },

      async loadVersions(): Promise<void> {
        const id = store.templateId();
        if (id === null) {
          return;
        }
        try {
          const response = await firstValueFrom(api.listVersions(id));
          patchState(store, { versions: response.data });
        } catch (error) {
          patchState(store, { feedback: failure(error) });
        }
      },

      /** 1-click rollback: the API restores the version as a new one and the designer shows the restored content. */
      async rollback(versionNumber: number): Promise<boolean> {
        const id = store.templateId();
        if (id === null) {
          return false;
        }
        try {
          const response = await firstValueFrom(api.rollback(id, versionNumber));
          const detail = response.data;
          patchState(store, {
            versionNumber: detail.version_number,
            draft: draftOf(detail),
            versions: detail.versions,
            compliance: detail.compliance,
            dirty: false,
            selectedId: null,
            violations: [],
            feedback: success('PRINTD.UI.versions.rolledBack'),
          });
          return true;
        } catch (error) {
          patchState(store, {
            violations: violationsOf(error),
            feedback: failure(error, 'PRINTD.UI.versions.rollbackFailed'),
          });
          return false;
        }
      },

      async runPreview(request: Omit<PdPreviewRequest, 'draft' | 'language'> = {}): Promise<void> {
        const id = store.templateId();
        if (id === null) {
          patchState(store, { feedback: { type: 'warning', key: 'PRINTD.UI.preview.saveFirst' } });
          return;
        }
        patchState(store, { previewing: true, feedback: null });
        try {
          const response = await firstValueFrom(
            api.preview(id, {
              ...request,
              language: store.previewLanguage(),
              draft: store.dirty() ? toWritePayload(store.draft()) : undefined,
            }),
          );
          patchState(store, { preview: response.data, previewing: false });
        } catch (error) {
          patchState(store, {
            previewing: false,
            violations: violationsOf(error),
            feedback: failure(error, 'PRINTD.UI.preview.failed'),
          });
        }
      },

      clearPreview(): void {
        patchState(store, { preview: null });
      },

      clearFeedback(): void {
        patchState(store, { feedback: null });
      },
    };
  }),
);
