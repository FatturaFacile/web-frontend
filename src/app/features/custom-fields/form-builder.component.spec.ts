import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  CfDefinition,
  CfDefinitionPayload,
  CfDictionary,
  CfEntity,
  CfFieldType,
  CfLayout,
  CustomFieldsApiService,
  I18nService,
} from '@core';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import {
  CfOutcome,
  CustomFieldsBuilderStore,
  CustomFieldsLookupStore,
} from './custom-fields.stores';
import { CustomFieldsBuilderComponent } from './form-builder.component';

function makeDefinition(key: string, overrides: Partial<CfDefinition> = {}): CfDefinition {
  return {
    id: `id-${key}`,
    entity_type: 'customer',
    key,
    label: `Label ${key}`,
    type: 'text',
    config: {},
    default_value: null,
    is_required: false,
    required_rule: null,
    visibility_rule: null,
    tab_key: 'main',
    section_key: 'sec_1',
    position: 0,
    grid_span: 12,
    is_active: true,
    show_in_grid: false,
    archived_at: null,
    ...overrides,
  };
}

function makeLayout(): CfLayout {
  return {
    tabs: [
      {
        key: 'main',
        label: 'CUSTOM_FIELDS.UI.main_tab',
        sections: [
          {
            key: 'sec_1',
            label: 'Basics',
            collapsible: true,
            collapsed: false,
            columns: 2,
            fields: ['field_a', 'field_b'],
          },
          {
            key: 'sec_2',
            label: null,
            collapsible: false,
            collapsed: false,
            columns: 1,
            fields: ['field_c'],
          },
        ],
      },
      {
        key: 'extra',
        label: 'Extra Tab',
        sections: [
          {
            key: 'sec_extra',
            label: 'Extra Section',
            collapsible: false,
            collapsed: false,
            columns: 2,
            fields: ['field_d'],
          },
        ],
      },
    ],
  };
}

interface BuilderComponentInternals {
  layout: WritableSignal<CfLayout | null>;
  dirty: WritableSignal<boolean>;
  activeTab: WritableSignal<number>;
  editor: WritableSignal<{
    definition: CfDefinition | null;
    type: CfFieldType;
    target: { tab: number; section: number } | null;
  } | null>;
  editorErrors: WritableSignal<Record<string, string[]>>;
  feedback: WritableSignal<string | null>;
  feedbackOk: WritableSignal<boolean>;
  standardFields: () => string[];
  referenceTargets: () => string[];
  listIds: () => string[];
  never: () => boolean;
  listId: (tab: number, section: number) => string;
  label: (text: string | null) => string;
  definitionOf: (key: string) => CfDefinition | undefined;
  selectEntity: (entity: CfEntity) => void;
  addTab: () => void;
  renameTab: (label: string) => void;
  removeTab: () => void;
  addSection: () => void;
  patchSection: (
    index: number,
    change: Partial<{
      label: string | null;
      collapsible: boolean;
      collapsed: boolean;
      columns: number;
    }>,
  ) => void;
  removeSection: (index: number) => void;
  dropped: <TData>(event: CdkDragDrop<TData>, tab: number, section: number) => void;
  newField: (type: CfFieldType, target?: { tab: number; section: number } | null) => void;
  edit: (definition: CfDefinition) => void;
  closeEditor: () => void;
  saveField: (payload: CfDefinitionPayload) => Promise<void>;
  archive: (definition: CfDefinition) => Promise<void>;
  restore: (definition: CfDefinition) => Promise<void>;
  saveLayout: () => Promise<void>;
}

interface MockBuilderStore {
  entity: WritableSignal<CfEntity>;
  layout: WritableSignal<CfLayout | null>;
  active: WritableSignal<CfDefinition[]>;
  archived: WritableSignal<CfDefinition[]>;
  saving: WritableSignal<boolean>;
  selectEntity: ReturnType<typeof vi.fn>;
  saveDefinition: ReturnType<typeof vi.fn>;
  archive: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  saveLayout: ReturnType<typeof vi.fn>;
}

interface MockLookupStore {
  catalogs: WritableSignal<CfDictionary['catalogs'] | null>;
  load: ReturnType<typeof vi.fn>;
}

const OK: CfOutcome = { ok: true, errors: {}, message: null };

describe('CustomFieldsBuilderComponent', () => {
  let fixture: ComponentFixture<CustomFieldsBuilderComponent>;
  let component: CustomFieldsBuilderComponent;
  let internals: BuilderComponentInternals;
  let storeMock: MockBuilderStore;
  let lookupMock: MockLookupStore;
  let i18nMock: {
    currentLanguage: WritableSignal<string>;
    translate: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    storeMock = {
      entity: signal<CfEntity>('customer'),
      layout: signal<CfLayout | null>(null),
      active: signal<CfDefinition[]>([
        makeDefinition('field_a', { is_required: true }),
        makeDefinition('field_b', {
          visibility_rule: {
            combinator: 'and',
            conditions: [{ field: 'country', operator: 'eq', value: 'CH' }],
          },
        }),
        makeDefinition('field_c', {
          required_rule: {
            combinator: 'and',
            conditions: [{ field: 'country', operator: 'eq', value: 'IT' }],
          },
        }),
        makeDefinition('field_d'),
      ]),
      archived: signal<CfDefinition[]>([
        makeDefinition('old_field', { archived_at: '2026-01-01T00:00:00Z' }),
      ]),
      saving: signal(false),
      selectEntity: vi.fn().mockResolvedValue(undefined),
      saveDefinition: vi.fn().mockResolvedValue(OK),
      archive: vi.fn().mockResolvedValue(OK),
      restore: vi.fn().mockResolvedValue(OK),
      saveLayout: vi.fn().mockResolvedValue(OK),
    };

    lookupMock = {
      catalogs: signal<CfDictionary['catalogs'] | null>(null),
      load: vi.fn().mockResolvedValue(undefined),
    };

    i18nMock = {
      currentLanguage: signal('en'),
      translate: vi.fn((key: string) => `t:${key}`),
    };

    TestBed.configureTestingModule({
      imports: [CustomFieldsBuilderComponent],
      providers: [
        provideNzIcons(icons),
        { provide: CustomFieldsBuilderStore, useValue: storeMock },
        { provide: CustomFieldsLookupStore, useValue: lookupMock },
        { provide: I18nService, useValue: i18nMock },
        {
          provide: CustomFieldsApiService,
          useValue: { evaluateFormula: vi.fn().mockReturnValue(of({ data: { result: 0 } })) },
        },
      ],
    });

    fixture = TestBed.createComponent(CustomFieldsBuilderComponent);
    component = fixture.componentInstance;
    internals = component as unknown as BuilderComponentInternals;
    fixture.detectChanges();
  });

  it('loads lookup catalogs and selects initial entity on init', () => {
    expect(lookupMock.load).toHaveBeenCalledTimes(1);
    expect(storeMock.selectEntity).toHaveBeenCalledWith('customer');
    expect(internals.layout()).toBeNull();
    expect(internals.standardFields()).toEqual([]);
    expect(internals.referenceTargets()).toEqual([]);
    expect(internals.listIds()).toEqual(['cf-palette']);
    expect(internals.never()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('t:CUSTOM_FIELDS.UI.loading');
  });

  it('computes standardFields, referenceTargets, listIds and syncs layout from store effect', () => {
    lookupMock.catalogs.set({
      entities: [
        {
          value: 'customer',
          label: 'Customer',
          standard_fields: ['country', 'vat_number'],
        },
      ],
      field_types: [],
      operators: [],
      reference_targets: ['invoice', 'product'],
      rule_combinators: ['and', 'or'],
    } as unknown as CfDictionary['catalogs']);

    internals.activeTab.set(5);
    storeMock.layout.set(makeLayout());
    fixture.detectChanges();

    expect(internals.standardFields()).toEqual(['country', 'vat_number']);
    expect(internals.referenceTargets()).toEqual(['invoice', 'product']);
    expect(internals.activeTab()).toBe(0);
    expect(internals.dirty()).toBe(false);
    expect(internals.listIds()).toEqual([
      'cf-palette',
      'cf-list-0-0',
      'cf-list-0-1',
      'cf-list-1-0',
    ]);

    storeMock.entity.set('invoice');
    fixture.detectChanges();
    expect(internals.standardFields()).toEqual([]);
  });

  it('formats labels, resolves definitions and resets state when switching entity', () => {
    expect(internals.label(null)).toBe('');
    expect(internals.label('CUSTOM_FIELDS.UI.new_tab')).toBe('t:CUSTOM_FIELDS.UI.new_tab');
    expect(internals.label('Plain Text')).toBe('Plain Text');

    expect(internals.definitionOf('field_a')?.id).toBe('id-field_a');
    expect(internals.definitionOf('missing')).toBeUndefined();

    internals.activeTab.set(1);
    internals.feedback.set('Saved');
    internals.selectEntity('invoice');

    expect(internals.activeTab()).toBe(0);
    expect(internals.feedback()).toBeNull();
    expect(storeMock.selectEntity).toHaveBeenCalledWith('invoice');
  });

  it('adds, renames and removes tabs while preserving fields', () => {
    storeMock.layout.set(makeLayout());
    fixture.detectChanges();

    internals.addTab();
    expect(internals.layout()?.tabs.length).toBe(3);
    expect(internals.activeTab()).toBe(2);
    expect(internals.dirty()).toBe(true);

    internals.renameTab('Renamed Tab');
    expect(internals.layout()?.tabs[2].label).toBe('Renamed Tab');

    // Remove tab at index 1 (Extra Tab -> moves field_d to tab 0 section 0)
    internals.activeTab.set(1);
    internals.removeTab();
    expect(internals.layout()?.tabs.length).toBe(2);
    expect(internals.activeTab()).toBe(0);
    expect(internals.layout()?.tabs[0].sections[0].fields).toContain('field_d');

    // Remove tab at index 0 (moves fields to remaining tab 0 section 0)
    internals.activeTab.set(0);
    internals.removeTab();
    expect(internals.layout()?.tabs.length).toBe(1);
    expect(internals.activeTab()).toBe(0);
    expect(internals.layout()?.tabs[0].sections[0].fields).toContain('field_a');
  });

  it('handles removeTab safely when target tab has no sections', () => {
    storeMock.layout.set({
      tabs: [
        { key: 't1', label: 'T1', sections: [] },
        {
          key: 't2',
          label: 'T2',
          sections: [
            {
              key: 's1',
              label: 'S1',
              collapsible: false,
              collapsed: false,
              columns: 1,
              fields: ['field_a'],
            },
          ],
        },
      ],
    });
    fixture.detectChanges();

    internals.activeTab.set(1);
    internals.removeTab();
    expect(internals.layout()?.tabs.length).toBe(1);
    expect(internals.activeTab()).toBe(0);
  });

  it('adds, patches and removes sections while preserving fields', () => {
    storeMock.layout.set(makeLayout());
    fixture.detectChanges();

    internals.addSection();
    expect(internals.layout()?.tabs[0].sections.length).toBe(3);
    expect(internals.dirty()).toBe(true);

    internals.patchSection(0, {
      label: 'Updated Basics',
      collapsible: true,
      collapsed: true,
      columns: 3,
    });
    const sec0 = internals.layout()?.tabs[0].sections[0];
    expect(sec0?.label).toBe('Updated Basics');
    expect(sec0?.collapsed).toBe(true);
    expect(sec0?.columns).toBe(3);

    // Remove section 1 -> field_c moves to section 0
    internals.removeSection(1);
    expect(internals.layout()?.tabs[0].sections[0].fields).toContain('field_c');

    // Remove section 0 -> remaining fields move to new section 0
    internals.removeSection(0);
    expect(internals.layout()?.tabs[0].sections.length).toBe(1);
    expect(internals.layout()?.tabs[0].sections[0].fields).toContain('field_a');
  });

  it('handles drag and drop from palette, within same section, and across sections', () => {
    storeMock.layout.set(makeLayout());
    fixture.detectChanges();

    // Drop from palette
    internals.dropped(
      {
        previousContainer: { data: 'palette' },
        container: { data: { tab: 0, section: 0 } },
        item: { data: 'number' },
        previousIndex: 0,
        currentIndex: 0,
      } as unknown as CdkDragDrop<unknown>,
      0,
      1,
    );
    expect(internals.editor()).toEqual({
      definition: null,
      type: 'number',
      target: { tab: 0, section: 1 },
    });

    // Drop within same container
    const sameContainer = { data: { tab: 0, section: 0 } };
    internals.dropped(
      {
        previousContainer: sameContainer,
        container: sameContainer,
        item: { data: 'field_a' },
        previousIndex: 0,
        currentIndex: 1,
      } as unknown as CdkDragDrop<unknown>,
      0,
      0,
    );
    expect(internals.layout()?.tabs[0].sections[0].fields).toEqual(['field_b', 'field_a']);

    // Drop across containers
    const otherContainer = { data: { tab: 0, section: 1 } };
    internals.dropped(
      {
        previousContainer: sameContainer,
        container: otherContainer,
        item: { data: 'field_b' },
        previousIndex: 0,
        currentIndex: 0,
      } as unknown as CdkDragDrop<unknown>,
      0,
      1,
    );
    expect(internals.layout()?.tabs[0].sections[0].fields).toEqual(['field_a']);
    expect(internals.layout()?.tabs[0].sections[1].fields).toEqual(['field_b', 'field_c']);
  });

  it('opens and closes editor for new and existing fields', () => {
    internals.editorErrors.set({ key: ['Old error'] });
    internals.activeTab.set(1);
    internals.newField('select');

    expect(internals.editorErrors()).toEqual({});
    expect(internals.editor()).toEqual({
      definition: null,
      type: 'select',
      target: { tab: 1, section: 0 },
    });

    const def = makeDefinition('field_a', { type: 'number' });
    internals.edit(def);
    expect(internals.editor()).toEqual({
      definition: def,
      type: 'number',
      target: null,
    });

    internals.closeEditor();
    expect(internals.editor()).toBeNull();
  });

  it('saves field: handles null editor, validation errors, edit, and create with layout placement', async () => {
    const payload: CfDefinitionPayload = {
      entity_type: 'customer',
      key: 'new_code',
      label: 'New Code',
      type: 'text',
      config: {},
      default_value: null,
      is_required: false,
      required_rule: null,
      visibility_rule: null,
      grid_span: 12,
      show_in_grid: false,
    };

    // 1. No active editor -> no-op
    await internals.saveField(payload);
    expect(storeMock.saveDefinition).not.toHaveBeenCalled();

    // 2. Validation failure
    internals.newField('text', { tab: 0, section: 0 });
    storeMock.saveDefinition.mockResolvedValueOnce({
      ok: false,
      errors: { key: ['Already taken'] },
      message: 'Already taken',
    });
    await internals.saveField(payload);
    expect(internals.editorErrors()).toEqual({ key: ['Already taken'] });
    expect(internals.editor()).not.toBeNull();

    // 3. Edit existing definition (does not call saveLayout)
    const existing = makeDefinition('field_a');
    internals.edit(existing);
    storeMock.saveDefinition.mockResolvedValueOnce(OK);
    await internals.saveField(payload);
    expect(storeMock.saveDefinition).toHaveBeenLastCalledWith(existing.id, payload);
    expect(internals.editor()).toBeNull();
    expect(internals.feedbackOk()).toBe(true);
    expect(internals.feedback()).toBe('t:CUSTOM_FIELDS.UI.field_saved');
    expect(storeMock.saveLayout).not.toHaveBeenCalled();

    // 4. Create new field when layout is null (does not call saveLayout)
    internals.newField('text', { tab: 0, section: 0 });
    storeMock.saveDefinition.mockResolvedValueOnce(OK);
    await internals.saveField(payload);
    expect(storeMock.saveLayout).not.toHaveBeenCalled();

    // 5. Create new field when layout exists -> places field and saves layout
    storeMock.layout.set(makeLayout());
    fixture.detectChanges();
    internals.newField('text', { tab: 0, section: 1 });
    storeMock.saveDefinition.mockResolvedValueOnce(OK);
    await internals.saveField(payload);
    expect(storeMock.saveLayout).toHaveBeenCalledTimes(1);
    const savedLayout = storeMock.saveLayout.mock.calls[0][0] as CfLayout;
    expect(savedLayout.tabs[0].sections[1].fields).toContain('new_code');
  });

  it('archives, restores, saves layout and displays success or error feedback', async () => {
    const def = makeDefinition('field_a');

    // Archive failure with explicit message
    storeMock.archive.mockResolvedValueOnce({
      ok: false,
      errors: {},
      message: 'Cannot archive',
    });
    await internals.archive(def);
    expect(internals.feedbackOk()).toBe(false);
    expect(internals.feedback()).toBe('Cannot archive');
    expect(storeMock.saveLayout).not.toHaveBeenCalled();

    // Archive success with layout -> removes field and saves layout
    storeMock.layout.set(makeLayout());
    fixture.detectChanges();
    storeMock.archive.mockResolvedValueOnce(OK);
    await internals.archive(def);
    expect(internals.feedbackOk()).toBe(true);
    expect(internals.feedback()).toBe('t:CUSTOM_FIELDS.UI.field_archived');
    expect(storeMock.saveLayout).toHaveBeenCalledTimes(1);
    const updatedLayout = storeMock.saveLayout.mock.calls[0][0] as CfLayout;
    expect(updatedLayout.tabs[0].sections[0].fields).not.toContain('field_a');

    // Restore failure with null message -> falls back to error_generic
    storeMock.restore.mockResolvedValueOnce({
      ok: false,
      errors: {},
      message: null,
    });
    await internals.restore(def);
    expect(internals.feedbackOk()).toBe(false);
    expect(internals.feedback()).toBe('t:CUSTOM_FIELDS.UI.error_generic');

    // Restore success
    storeMock.restore.mockResolvedValueOnce(OK);
    await internals.restore(def);
    expect(internals.feedbackOk()).toBe(true);
    expect(internals.feedback()).toBe('t:CUSTOM_FIELDS.UI.field_restored');

    // saveLayout when layout is null -> no-op
    storeMock.saveLayout.mockClear();
    internals.layout.set(null);
    await internals.saveLayout();
    expect(storeMock.saveLayout).not.toHaveBeenCalled();

    // saveLayout when layout is present
    storeMock.layout.set(makeLayout());
    fixture.detectChanges();
    await internals.saveLayout();
    expect(storeMock.saveLayout).toHaveBeenCalledTimes(1);
    expect(internals.feedback()).toBe('t:CUSTOM_FIELDS.UI.layout_saved');
  });

  it('handles template interactions: tabs, palette, archived list and feedback close', () => {
    storeMock.layout.set({
      ...makeLayout(),
      tabs: [
        {
          key: 'main',
          label: 'CUSTOM_FIELDS.UI.main_tab',
          sections: [
            {
              key: 'sec_1',
              label: 'Basics',
              collapsible: true,
              collapsed: false,
              columns: 2,
              fields: ['field_a', 'field_b', 'field_c', 'unknown_key'],
            },
          ],
        },
        {
          key: 'empty_tab',
          label: 'Empty Tab',
          sections: [
            {
              key: 'sec_empty',
              label: null,
              collapsible: false,
              collapsed: false,
              columns: 1,
              fields: [],
            },
          ],
        },
      ],
    });
    storeMock.archived.set([]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Label field_a');
    expect(host.textContent).toContain('t:CUSTOM_FIELDS.UI.no_archived');

    // Click second tab
    const tabButtons = host.querySelectorAll<HTMLButtonElement>('.tab-button');
    expect(tabButtons.length).toBe(2);
    tabButtons[1].click();
    fixture.detectChanges();
    expect(internals.activeTab()).toBe(1);
    expect(host.textContent).toContain('t:CUSTOM_FIELDS.UI.drop_here');

    // Click palette item
    const paletteItem = host.querySelector<HTMLElement>('.palette-item');
    paletteItem?.click();
    fixture.detectChanges();
    expect(internals.editor()).not.toBeNull();
    internals.closeEditor();
    fixture.detectChanges();

    // Show and close feedback alert
    internals.feedback.set('Test feedback');
    fixture.detectChanges();
    const closeBtn = host.querySelector<HTMLButtonElement>('.ant-alert-close-icon');
    closeBtn?.click();
    fixture.detectChanges();
    expect(internals.feedback()).toBeNull();
  });
});
