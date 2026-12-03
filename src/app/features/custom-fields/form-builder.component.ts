import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CF_ENTITIES,
  CF_FIELD_TYPES,
  CfDefinition,
  CfDefinitionPayload,
  CfEntity,
  CfFieldType,
  CfLayout,
  I18nService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  blankSection,
  isDictionaryKey,
  newKey,
  placeField,
  removeField,
} from './custom-fields.util';
import {
  CfOutcome,
  CustomFieldsBuilderStore,
  CustomFieldsLookupStore,
} from './custom-fields.stores';
import { FieldEditorComponent } from './field-editor.component';

interface EditorState {
  definition: CfDefinition | null;
  type: CfFieldType;
  target: { tab: number; section: number } | null;
}

const PALETTE_ID = 'cf-palette';

/**
 * No-code form builder (administration): choose the entity, create, edit and archive custom fields with their type specific settings, and arrange them
 * with drag and drop into tabs, collapsible sections and ordered grid columns. Conditional visibility and required rules are set per field in the editor.
 * A field dropped from the palette opens the editor for the new field, in the section it was dropped on.
 */
@Component({
  selector: 'app-custom-fields-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    FieldEditorComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzInputModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'CUSTOM_FIELDS.UI.builder_title' | translate"
      [subtitle]="'CUSTOM_FIELDS.UI.builder_subtitle' | translate"
    />

    <div class="toolbar">
      <nz-radio-group
        [ngModel]="store.entity()"
        (ngModelChange)="selectEntity($event)"
        nzButtonStyle="solid"
        [attr.aria-label]="'CUSTOM_FIELDS.UI.entity' | translate"
      >
        @for (entity of entities; track entity) {
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio-button [nzValue]="entity">{{
            'CUSTOM_FIELDS.ENTITY.' + entity | translate
          }}</label>
        }
      </nz-radio-group>
      <span class="spacer"></span>
      <button
        nz-button
        nzType="primary"
        type="button"
        (click)="saveLayout()"
        [disabled]="!dirty() || store.saving()"
        [nzLoading]="store.saving()"
      >
        {{ 'CUSTOM_FIELDS.UI.save_layout' | translate }}
      </button>
    </div>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        [nzType]="feedbackOk() ? 'success' : 'error'"
        [nzMessage]="message"
        nzShowIcon
        nzCloseable
        (nzOnClose)="feedback.set(null)"
      />
    }

    <div class="builder">
      <!-- Palette of field types -->
      <nz-card class="palette" [nzTitle]="'CUSTOM_FIELDS.UI.palette' | translate">
        <div
          cdkDropList
          id="cf-palette"
          [cdkDropListData]="'palette'"
          [cdkDropListConnectedTo]="listIds()"
          [cdkDropListSortingDisabled]="true"
          [cdkDropListEnterPredicate]="never"
        >
          @for (type of types; track type) {
            <div
              class="palette-item"
              cdkDrag
              [cdkDragData]="type"
              tabindex="0"
              role="button"
              (keydown.enter)="newField(type)"
              (click)="newField(type)"
            >
              {{ 'CUSTOM_FIELDS.TYPE.' + type | translate }}
            </div>
          }
        </div>
        <p class="hint">{{ 'CUSTOM_FIELDS.UI.palette_hint' | translate }}</p>
      </nz-card>

      <!-- Layout: tabs, sections, fields -->
      <div class="canvas">
        @if (layout(); as current) {
          <div class="tabs-bar" role="tablist">
            @for (tab of current.tabs; track tab.key; let index = $index) {
              <button
                type="button"
                role="tab"
                class="tab-button"
                [class.active]="index === activeTab()"
                [attr.aria-selected]="index === activeTab()"
                (click)="activeTab.set(index)"
              >
                {{ label(tab.label) }}
              </button>
            }
            <button nz-button nzSize="small" type="button" (click)="addTab()">
              {{ 'CUSTOM_FIELDS.UI.add_tab' | translate }}
            </button>
          </div>

          @if (current.tabs[activeTab()]; as tab) {
            <div class="tab-settings">
              <input
                nz-input
                class="tab-name"
                [ngModel]="label(tab.label)"
                (ngModelChange)="renameTab($event)"
                [attr.aria-label]="'CUSTOM_FIELDS.UI.tab_name' | translate"
              />
              @if (current.tabs.length > 1) {
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'CUSTOM_FIELDS.UI.confirm_remove_tab' | translate"
                  (nzOnConfirm)="removeTab()"
                >
                  {{ 'CUSTOM_FIELDS.UI.remove_tab' | translate }}
                </button>
              }
            </div>

            @for (section of tab.sections; track section.key; let sectionIndex = $index) {
              <nz-card class="section-card" [nzTitle]="sectionTitle" [nzExtra]="sectionTools">
                <ng-template #sectionTitle>
                  <input
                    nz-input
                    nzSize="small"
                    [ngModel]="label(section.label)"
                    (ngModelChange)="patchSection(sectionIndex, { label: $event })"
                    [placeholder]="'CUSTOM_FIELDS.UI.section_name' | translate"
                    [attr.aria-label]="'CUSTOM_FIELDS.UI.section_name' | translate"
                  />
                </ng-template>
                <ng-template #sectionTools>
                  <label class="tool"
                    >{{ 'CUSTOM_FIELDS.UI.collapsible' | translate }}
                    <nz-switch
                      nzSize="small"
                      [ngModel]="section.collapsible"
                      (ngModelChange)="patchSection(sectionIndex, { collapsible: $event })"
                  /></label>
                  @if (section.collapsible) {
                    <label class="tool"
                      >{{ 'CUSTOM_FIELDS.UI.collapsed' | translate }}
                      <nz-switch
                        nzSize="small"
                        [ngModel]="section.collapsed"
                        (ngModelChange)="patchSection(sectionIndex, { collapsed: $event })"
                    /></label>
                  }
                  <nz-select
                    class="columns"
                    nzSize="small"
                    [ngModel]="section.columns"
                    (ngModelChange)="patchSection(sectionIndex, { columns: $event })"
                    [attr.aria-label]="'CUSTOM_FIELDS.UI.columns' | translate"
                  >
                    @for (n of [1, 2, 3, 4]; track n) {
                      <nz-option
                        [nzValue]="n"
                        [nzLabel]="n + ' ' + ('CUSTOM_FIELDS.UI.columns_short' | translate)"
                      />
                    }
                  </nz-select>
                  @if (tab.sections.length > 1) {
                    <button
                      nz-button
                      nzType="text"
                      nzDanger
                      nzSize="small"
                      type="button"
                      (click)="removeSection(sectionIndex)"
                    >
                      {{ 'CUSTOM_FIELDS.UI.remove_section' | translate }}
                    </button>
                  }
                </ng-template>

                <div
                  cdkDropList
                  class="field-list"
                  [id]="listId(activeTab(), sectionIndex)"
                  [cdkDropListData]="{ tab: activeTab(), section: sectionIndex }"
                  [cdkDropListConnectedTo]="listIds()"
                  (cdkDropListDropped)="dropped($event, activeTab(), sectionIndex)"
                >
                  @for (key of section.fields; track key) {
                    @if (definitionOf(key); as definition) {
                      <div class="field-chip" cdkDrag [cdkDragData]="key">
                        <span class="handle" cdkDragHandle aria-hidden="true">⠿</span>
                        <span class="chip-main">
                          <strong>{{ definition.label }}</strong>
                          <small>{{ definition.key }}</small>
                        </span>
                        <nz-tag>{{ 'CUSTOM_FIELDS.TYPE.' + definition.type | translate }}</nz-tag>
                        @if (definition.is_required) {
                          <nz-tag nzColor="red">{{
                            'CUSTOM_FIELDS.FIELD.is_required' | translate
                          }}</nz-tag>
                        }
                        @if (definition.visibility_rule || definition.required_rule) {
                          <nz-tag nzColor="gold">{{
                            'CUSTOM_FIELDS.UI.conditional' | translate
                          }}</nz-tag>
                        }
                        <button
                          nz-button
                          nzType="link"
                          nzSize="small"
                          type="button"
                          (click)="edit(definition)"
                        >
                          {{ 'CUSTOM_FIELDS.UI.edit' | translate }}
                        </button>
                        <button
                          nz-button
                          nzType="link"
                          nzDanger
                          nzSize="small"
                          type="button"
                          nz-popconfirm
                          [nzPopconfirmTitle]="'CUSTOM_FIELDS.UI.confirm_archive' | translate"
                          (nzOnConfirm)="archive(definition)"
                        >
                          {{ 'CUSTOM_FIELDS.UI.archive' | translate }}
                        </button>
                      </div>
                    }
                  } @empty {
                    <div class="empty-section">{{ 'CUSTOM_FIELDS.UI.drop_here' | translate }}</div>
                  }
                </div>
              </nz-card>
            }
            <button nz-button type="button" (click)="addSection()">
              {{ 'CUSTOM_FIELDS.UI.add_section' | translate }}
            </button>
          }
        } @else {
          <p>{{ 'CUSTOM_FIELDS.UI.loading' | translate }}</p>
        }
      </div>

      <!-- Archived fields -->
      <nz-card class="archived" [nzTitle]="'CUSTOM_FIELDS.UI.archived' | translate">
        @for (definition of store.archived(); track definition.id) {
          <div class="archived-row">
            <span
              >{{ definition.label }} <small>({{ definition.key }})</small></span
            >
            <button
              nz-button
              nzType="link"
              nzSize="small"
              type="button"
              (click)="restore(definition)"
            >
              {{ 'CUSTOM_FIELDS.UI.restore' | translate }}
            </button>
          </div>
        } @empty {
          <p class="hint">{{ 'CUSTOM_FIELDS.UI.no_archived' | translate }}</p>
        }
      </nz-card>
    </div>

    <nz-drawer
      [nzVisible]="editor() !== null"
      nzPlacement="right"
      [nzWidth]="640"
      [nzTitle]="
        (editor()?.definition ? 'CUSTOM_FIELDS.UI.edit_field' : 'CUSTOM_FIELDS.UI.new_field')
          | translate
      "
      (nzOnClose)="closeEditor()"
    >
      <ng-container *nzDrawerContent>
        @if (editor(); as state) {
          <app-cf-field-editor
            [definition]="state.definition"
            [entity]="store.entity()"
            [presetType]="state.type"
            [standardFields]="standardFields()"
            [siblings]="store.active()"
            [referenceTargets]="referenceTargets()"
            [saving]="store.saving()"
            [errors]="editorErrors()"
            (submitted)="saveField($event)"
            (cancelled)="closeEditor()"
          />
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      display: flex;
      gap: 12px;
      align-items: center;
      margin-bottom: 16px;
    }
    .spacer {
      flex: 1;
    }
    .feedback {
      margin-bottom: 12px;
    }
    .builder {
      display: grid;
      grid-template-columns: 220px minmax(0, 1fr) 260px;
      gap: 16px;
      align-items: start;
    }
    @media (max-width: 1100px) {
      .builder {
        grid-template-columns: 1fr;
      }
    }
    .palette-item {
      padding: 8px 12px;
      margin-bottom: 8px;
      border: 1px dashed rgba(0, 0, 0, 0.3);
      border-radius: 6px;
      cursor: grab;
      background: rgba(255, 255, 255, 0.9);
    }
    .tabs-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 8px;
    }
    .tab-button {
      padding: 4px 12px;
      border: 1px solid rgba(0, 0, 0, 0.2);
      border-radius: 6px 6px 0 0;
      background: transparent;
      cursor: pointer;
    }
    .tab-button.active {
      border-color: var(--ant-primary-color, #1677ff);
      font-weight: 600;
    }
    .tab-settings {
      display: flex;
      gap: 8px;
      margin-bottom: 12px;
    }
    .tab-name {
      max-width: 280px;
    }
    .section-card {
      margin-bottom: 12px;
    }
    .tool {
      margin-right: 12px;
      font-size: 12px;
    }
    .columns {
      width: 90px;
    }
    .field-list {
      min-height: 56px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .field-chip {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      border: 1px solid rgba(0, 0, 0, 0.15);
      border-radius: 6px;
      background: #fff;
    }
    .chip-main {
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .handle {
      cursor: grab;
    }
    .empty-section {
      padding: 16px;
      text-align: center;
      border: 2px dashed rgba(0, 0, 0, 0.2);
      border-radius: 6px;
      opacity: 0.7;
    }
    .archived-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .hint {
      font-size: 12px;
      opacity: 0.7;
    }
    .drag-placeholder {
      min-height: 32px;
      border: 2px dashed var(--ant-primary-color, #1677ff);
    }
    .cdk-drag-preview {
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      background: #fff;
    }
  `,
})
export class CustomFieldsBuilderComponent implements OnInit {
  protected readonly store = inject(CustomFieldsBuilderStore);
  private readonly lookup = inject(CustomFieldsLookupStore);
  private readonly i18n = inject(I18nService);

  protected readonly entities = CF_ENTITIES;
  protected readonly types = CF_FIELD_TYPES;
  protected readonly layout = signal<CfLayout | null>(null);
  protected readonly dirty = signal(false);
  protected readonly activeTab = signal(0);
  protected readonly editor = signal<EditorState | null>(null);
  protected readonly editorErrors = signal<Record<string, string[]>>({});
  protected readonly feedback = signal<string | null>(null);
  protected readonly feedbackOk = signal(true);

  protected readonly standardFields = computed(
    () =>
      this.lookup.catalogs()?.entities.find((entity) => entity.value === this.store.entity())
        ?.standard_fields ?? [],
  );
  protected readonly referenceTargets = computed(
    () => this.lookup.catalogs()?.reference_targets ?? [],
  );
  protected readonly listIds = computed(() => {
    const ids = [PALETTE_ID];
    (this.layout()?.tabs ?? []).forEach((tab, tabIndex) =>
      tab.sections.forEach((_, sectionIndex) => ids.push(this.listId(tabIndex, sectionIndex))),
    );
    return ids;
  });
  /** The palette only gives: nothing can be dropped on it. */
  protected readonly never = (): boolean => false;

  constructor() {
    effect(() => {
      const stored = this.store.layout();
      this.layout.set(stored ? structuredClone(stored) : null);
      this.dirty.set(false);
      if (stored && this.activeTab() >= stored.tabs.length) {
        this.activeTab.set(0);
      }
    });
  }

  ngOnInit(): void {
    void this.lookup.load();
    void this.store.selectEntity(this.store.entity());
  }

  protected listId(tab: number, section: number): string {
    return `cf-list-${tab}-${section}`;
  }

  protected label(text: string | null): string {
    return text === null ? '' : isDictionaryKey(text) ? this.i18n.translate(text) : text;
  }

  protected definitionOf(key: string): CfDefinition | undefined {
    return this.store.active().find((definition) => definition.key === key);
  }

  protected selectEntity(entity: CfEntity): void {
    this.activeTab.set(0);
    this.feedback.set(null);
    void this.store.selectEntity(entity);
  }

  // --- Layout editing ---

  private mutate(change: (layout: CfLayout) => CfLayout): void {
    this.layout.update((current) => (current ? change(structuredClone(current)) : current));
    this.dirty.set(true);
  }

  protected addTab(): void {
    this.mutate((layout) => {
      const key = newKey(
        'tab',
        layout.tabs.map((tab) => tab.key),
      );
      layout.tabs.push({
        key,
        label: this.i18n.translate('CUSTOM_FIELDS.UI.new_tab'),
        sections: [blankSection('section_1')],
      });
      this.activeTab.set(layout.tabs.length - 1);
      return layout;
    });
  }

  protected renameTab(label: string): void {
    this.mutate((layout) => {
      layout.tabs[this.activeTab()].label = label;
      return layout;
    });
  }

  protected removeTab(): void {
    this.mutate((layout) => {
      const index = this.activeTab();
      const [removed] = layout.tabs.splice(index, 1);
      const target = layout.tabs[Math.max(0, index - 1)]?.sections[0];
      if (removed && target) {
        removed.sections.forEach((section) => target.fields.push(...section.fields));
      }
      this.activeTab.set(Math.max(0, index - 1));
      return layout;
    });
  }

  protected addSection(): void {
    this.mutate((layout) => {
      const tab = layout.tabs[this.activeTab()];
      tab.sections.push(
        blankSection(
          newKey(
            'section',
            tab.sections.map((section) => section.key),
          ),
        ),
      );
      return layout;
    });
  }

  protected patchSection(
    index: number,
    change: Partial<{
      label: string | null;
      collapsible: boolean;
      collapsed: boolean;
      columns: number;
    }>,
  ): void {
    this.mutate((layout) => {
      const section = layout.tabs[this.activeTab()].sections[index];
      Object.assign(section, change);
      return layout;
    });
  }

  protected removeSection(index: number): void {
    this.mutate((layout) => {
      const sections = layout.tabs[this.activeTab()].sections;
      const [removed] = sections.splice(index, 1);
      const target = sections[Math.max(0, index - 1)];
      if (removed && target) {
        target.fields.push(...removed.fields);
      }
      return layout;
    });
  }

  protected dropped<TData>(event: CdkDragDrop<TData>, tab: number, section: number): void {
    if (event.previousContainer.data === 'palette') {
      this.newField(event.item.data as CfFieldType, { tab, section });
      return;
    }
    const key = event.item.data as string;
    if (event.previousContainer === event.container) {
      this.mutate((layout) => {
        moveItemInArray(
          layout.tabs[tab].sections[section].fields,
          event.previousIndex,
          event.currentIndex,
        );
        return layout;
      });
    } else {
      this.mutate((layout) => placeField(layout, key, tab, section, event.currentIndex));
    }
  }

  // --- Fields ---

  protected newField(
    type: CfFieldType,
    target: { tab: number; section: number } | null = null,
  ): void {
    this.editorErrors.set({});
    this.editor.set({
      definition: null,
      type,
      target: target ?? { tab: this.activeTab(), section: 0 },
    });
  }

  protected edit(definition: CfDefinition): void {
    this.editorErrors.set({});
    this.editor.set({ definition, type: definition.type, target: null });
  }

  protected closeEditor(): void {
    this.editor.set(null);
  }

  protected async saveField(payload: CfDefinitionPayload): Promise<void> {
    const state = this.editor();
    if (!state) {
      return;
    }
    const outcome = await this.store.saveDefinition(state.definition?.id ?? null, payload);
    if (!outcome.ok) {
      this.editorErrors.set(outcome.errors);
      return;
    }
    this.editor.set(null);
    this.say(outcome, 'CUSTOM_FIELDS.UI.field_saved');
    if (!state.definition && payload.key && state.target) {
      // A new field goes where it was dropped: place it, then store the layout.
      const target = state.target;
      const key = payload.key;
      const current = this.layout();
      if (current) {
        await this.store.saveLayout(placeField(current, key, target.tab, target.section));
      }
    }
  }

  protected async archive(definition: CfDefinition): Promise<void> {
    const current = this.layout();
    const outcome = await this.store.archive(definition.id);
    this.say(outcome, 'CUSTOM_FIELDS.UI.field_archived');
    if (outcome.ok && current) {
      await this.store.saveLayout(removeField(current, definition.key));
    }
  }

  protected async restore(definition: CfDefinition): Promise<void> {
    this.say(await this.store.restore(definition.id), 'CUSTOM_FIELDS.UI.field_restored');
  }

  protected async saveLayout(): Promise<void> {
    const current = this.layout();
    if (current) {
      this.say(await this.store.saveLayout(current), 'CUSTOM_FIELDS.UI.layout_saved');
    }
  }

  private say(outcome: CfOutcome, successKey: string): void {
    this.feedbackOk.set(outcome.ok);
    this.feedback.set(
      outcome.ok
        ? this.i18n.translate(successKey)
        : (outcome.message ?? this.i18n.translate('CUSTOM_FIELDS.UI.error_generic')),
    );
  }
}
