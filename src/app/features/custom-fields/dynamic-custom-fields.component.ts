import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import {
  CfDefinition,
  CfEntity,
  CfLayoutSection,
  CfReferenceOption,
  CustomFieldsApiService,
  I18nService,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  buildContext,
  CfValues,
  computeFormulas,
  displayValue,
  isDictionaryKey,
  isRequired,
  isVisible,
  validateValue,
} from './custom-fields.util';
import { CustomFieldsFormStore } from './custom-fields.stores';

/**
 * Runtime renderer of the custom fields of an entity: tabs, collapsible sections and grid columns of the saved layout, conditional visibility and
 * conditional required rules in real time, live preview of the formula fields and client side validation with the same checks as the API.
 * Usage: `<app-dynamic-custom-fields entity="customer" [(values)]="customFields" [context]="standardFields" (validChange)="..." />`.
 */
@Component({
  selector: 'app-dynamic-custom-fields',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NgTemplateOutlet,
    NzCollapseModule,
    NzDatePickerModule,
    NzGridModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzTabsModule,
    TranslatePipe,
  ],
  template: `
    @if (form(); as current) {
      @if (current.fields.length > 0) {
        @if (current.layout.tabs.length > 1) {
          <nz-tabs>
            @for (tab of current.layout.tabs; track tab.key) {
              <nz-tab [nzTitle]="tabTitle">
                <ng-template #tabTitle>{{ label(tab.label) }}</ng-template>
                <ng-container
                  *ngTemplateOutlet="sectionsTpl; context: { $implicit: tab.sections }"
                />
              </nz-tab>
            }
          </nz-tabs>
        } @else {
          <ng-container
            *ngTemplateOutlet="
              sectionsTpl;
              context: { $implicit: current.layout.tabs[0]?.sections ?? [] }
            "
          />
        }
      }
    }

    <ng-template #sectionsTpl let-sections>
      @for (section of sections; track section.key) {
        @if (visibleFields(section).length > 0) {
          @if (section.collapsible) {
            <nz-collapse class="cf-section" [nzBordered]="false">
              <nz-collapse-panel [nzHeader]="sectionHeader" [nzActive]="!section.collapsed">
                <ng-template #sectionHeader>{{ label(section.label) }}</ng-template>
                <ng-container *ngTemplateOutlet="fieldsTpl; context: { $implicit: section }" />
              </nz-collapse-panel>
            </nz-collapse>
          } @else {
            <section class="cf-section">
              @if (section.label) {
                <h4 class="cf-section-title">{{ label(section.label) }}</h4>
              }
              <ng-container *ngTemplateOutlet="fieldsTpl; context: { $implicit: section }" />
            </section>
          }
        }
      }
    </ng-template>

    <ng-template #fieldsTpl let-section>
      <div nz-row [nzGutter]="16">
        @for (field of visibleFields(section); track field.key) {
          <div
            nz-col
            [nzXs]="24"
            [nzMd]="span(field)"
            class="cf-field"
            [attr.data-field]="field.key"
          >
            <label class="cf-label" [attr.for]="'cf-' + field.key">
              {{ field.label }}
              @if (required(field)) {
                <span class="cf-required" aria-hidden="true">*</span>
              }
            </label>

            @switch (field.type) {
              @case ('text') {
                @if (field.config.multiline) {
                  <textarea
                    nz-input
                    rows="3"
                    [id]="'cf-' + field.key"
                    [ngModel]="values()[field.key] ?? ''"
                    (ngModelChange)="set(field.key, $event)"
                    [disabled]="disabled()"
                    [placeholder]="field.config.placeholder ?? ''"
                  ></textarea>
                } @else {
                  <input
                    nz-input
                    [id]="'cf-' + field.key"
                    [ngModel]="values()[field.key] ?? ''"
                    (ngModelChange)="set(field.key, $event)"
                    [disabled]="disabled()"
                    [placeholder]="field.config.placeholder ?? ''"
                  />
                }
              }
              @case ('number') {
                <nz-input-number
                  class="cf-number"
                  [nzId]="'cf-' + field.key"
                  [ngModel]="numberOf(field)"
                  (ngModelChange)="set(field.key, $event)"
                  [nzMin]="minOf(field)"
                  [nzMax]="maxOf(field)"
                  [nzPrecision]="field.config.precision ?? 0"
                  [nzDisabled]="disabled()"
                />
              }
              @case ('date') {
                <nz-date-picker
                  class="cf-date"
                  [nzShowTime]="!!field.config.include_time"
                  [ngModel]="dateOf(field)"
                  (ngModelChange)="setDate(field, $event)"
                  [nzDisabled]="disabled()"
                />
              }
              @case ('boolean') {
                <nz-switch
                  [ngModel]="values()[field.key] === true"
                  (ngModelChange)="set(field.key, $event)"
                  [nzDisabled]="disabled()"
                />
              }
              @case ('select') {
                <nz-select
                  class="cf-select"
                  nzAllowClear
                  [ngModel]="values()[field.key] ?? null"
                  (ngModelChange)="set(field.key, $event)"
                  [nzDisabled]="disabled()"
                >
                  @for (option of field.config.options ?? []; track option.value) {
                    <nz-option [nzValue]="option.value" [nzLabel]="option.label" />
                  }
                </nz-select>
              }
              @case ('multiselect') {
                <nz-select
                  class="cf-select"
                  nzMode="multiple"
                  nzAllowClear
                  [ngModel]="values()[field.key] ?? []"
                  (ngModelChange)="set(field.key, $event)"
                  [nzDisabled]="disabled()"
                >
                  @for (option of field.config.options ?? []; track option.value) {
                    <nz-option [nzValue]="option.value" [nzLabel]="option.label" />
                  }
                </nz-select>
              }
              @case ('entity_reference') {
                <nz-select
                  class="cf-select"
                  nzShowSearch
                  nzServerSearch
                  nzAllowClear
                  [ngModel]="values()[field.key] ?? null"
                  (ngModelChange)="set(field.key, $event)"
                  (nzOnSearch)="searchReference(field, $event)"
                  [nzDisabled]="disabled()"
                >
                  @for (option of referenceOptions(field); track option.id) {
                    <nz-option [nzValue]="option.id" [nzLabel]="option.label" />
                  }
                </nz-select>
              }
              @case ('formula') {
                <output class="cf-formula" [id]="'cf-' + field.key">{{
                  formulaText(field)
                }}</output>
              }
            }

            @if (field.config.help_text) {
              <div class="cf-help">{{ field.config.help_text }}</div>
            }
            @if (showErrors() && errors()[field.key]; as error) {
              <div class="cf-error" role="alert">{{ error | translate }}</div>
            }
          </div>
        }
      </div>
    </ng-template>
  `,
  styles: `
    .cf-section {
      margin-bottom: 12px;
    }
    .cf-section-title {
      margin: 8px 0;
    }
    .cf-field {
      margin-bottom: 12px;
    }
    .cf-label {
      display: block;
      margin-bottom: 4px;
      font-weight: 500;
    }
    .cf-required {
      color: var(--ant-error-color, #ff4d4f);
      margin-left: 2px;
    }
    .cf-number,
    .cf-date,
    .cf-select {
      width: 100%;
    }
    .cf-formula {
      display: block;
      min-height: 32px;
      padding: 4px 11px;
      border-radius: 6px;
      background: rgba(0, 0, 0, 0.04);
    }
    .cf-help {
      font-size: 12px;
      opacity: 0.7;
    }
    .cf-error {
      font-size: 12px;
      color: var(--ant-error-color, #ff4d4f);
    }
  `,
})
export class DynamicCustomFieldsComponent {
  private readonly store = inject(CustomFieldsFormStore);
  private readonly api = inject(CustomFieldsApiService);
  private readonly i18n = inject(I18nService);

  readonly entity = input.required<CfEntity>();
  /** Custom values of the record; the fields of the saved form write into this object (formula fields are never written). */
  readonly values = model<CfValues>({});
  /** Standard fields of the host form (customer type, country, totals...): read by the visibility rules and the formulas. */
  readonly context = input<CfValues>({});
  /** Display labels of the stored values (entity references) as answered by the API. */
  readonly display = input<Record<string, unknown>>({});
  readonly disabled = input(false);
  readonly showErrors = input(true);
  readonly validChange = output<boolean>();

  protected readonly form = computed(() => this.store.forms()[this.entity()] ?? null);
  private readonly definitions = computed<CfDefinition[]>(() => this.form()?.fields ?? []);
  private readonly formulas = computed(() =>
    computeFormulas(this.definitions(), this.context(), this.values()),
  );
  private readonly ruleContext = computed(() =>
    buildContext(this.context(), { ...this.values(), ...this.formulas() }),
  );
  private readonly searched = signal<Record<string, CfReferenceOption[]>>({});

  /** First problem (translation key) of each visible field. */
  readonly errors = computed<Record<string, string>>(() => {
    const result: Record<string, string> = {};
    const context = this.ruleContext();
    for (const definition of this.definitions()) {
      if (!isVisible(definition, context)) {
        continue;
      }
      const problem = validateValue(
        definition,
        this.values()[definition.key],
        isRequired(definition, context),
      );
      if (problem) {
        result[definition.key] = problem;
      }
    }
    return result;
  });

  readonly isValid = computed(() => Object.keys(this.errors()).length === 0);

  constructor() {
    effect(() => {
      const entity = this.entity();
      // The store reads and writes its loading state: tracked, a form that fails to load is asked for again without end.
      untracked(() => void this.store.load(entity));
    });
    effect(() => {
      this.validChange.emit(this.isValid());
    });
  }

  protected label(text: string | null): string {
    return text === null ? '' : isDictionaryKey(text) ? this.i18n.translate(text) : text;
  }

  protected span(field: CfDefinition): number {
    return Math.min(24, Math.max(2, field.grid_span * 2));
  }

  protected visibleFields(section: CfLayoutSection): CfDefinition[] {
    const byKey = new Map(this.definitions().map((definition) => [definition.key, definition]));
    const context = this.ruleContext();
    return section.fields
      .map((key) => byKey.get(key))
      .filter(
        (definition): definition is CfDefinition => !!definition && isVisible(definition, context),
      );
  }

  protected required(field: CfDefinition): boolean {
    return isRequired(field, this.ruleContext());
  }

  protected set(key: string, value: unknown): void {
    this.values.update((current) => {
      const next = { ...current };
      if (
        value === null ||
        value === undefined ||
        value === '' ||
        (Array.isArray(value) && value.length === 0)
      ) {
        delete next[key];
      } else {
        next[key] = value;
      }
      return next;
    });
  }

  protected numberOf(field: CfDefinition): number | null {
    const value = this.values()[field.key];
    return value === undefined || value === null || value === '' ? null : Number(value);
  }

  protected minOf(field: CfDefinition): number {
    return field.config.min ?? Number.MIN_SAFE_INTEGER;
  }

  protected maxOf(field: CfDefinition): number {
    return field.config.max ?? Number.MAX_SAFE_INTEGER;
  }

  protected dateOf(field: CfDefinition): Date | null {
    const value = this.values()[field.key];
    if (typeof value !== 'string' || value === '') {
      return null;
    }
    const date = new Date(field.config.include_time ? value : `${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  protected setDate(field: CfDefinition, date: Date | null): void {
    if (!date) {
      this.set(field.key, null);
      return;
    }
    const pad = (n: number): string => String(n).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    this.set(
      field.key,
      field.config.include_time
        ? `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}:00`
        : day,
    );
  }

  protected formulaText(field: CfDefinition): string {
    const value = this.formulas()[field.key];
    return displayValue(field, value);
  }

  protected referenceOptions(field: CfDefinition): CfReferenceOption[] {
    const options = [...(this.searched()[field.key] ?? [])];
    const current = this.values()[field.key];
    if (typeof current === 'string' && !options.some((option) => option.id === current)) {
      options.unshift({ id: current, label: String(this.display()[field.key] ?? current) });
    }
    return options;
  }

  protected searchReference(field: CfDefinition, term: string): void {
    const target = field.config.target_entity;
    if (!target) {
      return;
    }
    this.api.searchReferences(target, term).subscribe({
      next: (answer) =>
        this.searched.update((current) => ({ ...current, [field.key]: answer.data })),
    });
  }
}
