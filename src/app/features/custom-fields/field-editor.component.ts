import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CF_FIELD_TYPES,
  CfDefinition,
  CfDefinitionPayload,
  CfEntity,
  CfFieldConfig,
  CfFieldType,
  CfOption,
  CfRuleGroup,
  CustomFieldsApiService,
} from '@core';
import { TranslatePipe } from '@shared';
import { evaluateFormula, FORMULA_FUNCTIONS, formulaVariables } from './custom-fields.formula';
import { emptyRule, normalizeRule, slugifyKey } from './custom-fields.util';
import { CfFieldChoice, RuleBuilderComponent } from './rule-builder.component';

interface Draft {
  label: string;
  key: string;
  type: CfFieldType;
  isRequired: boolean;
  gridSpan: number;
  showInGrid: boolean;
  helpText: string;
  placeholder: string;
  defaultValue: string;
  options: CfOption[];
  min: number | null;
  max: number | null;
  precision: number;
  minLength: number | null;
  maxLength: number | null;
  pattern: string;
  multiline: boolean;
  includeTime: boolean;
  expression: string;
  targetEntity: string;
  visibility: CfRuleGroup;
  requiredRule: CfRuleGroup;
}

function draftOf(definition: CfDefinition | null): Draft {
  const config = definition?.config ?? {};
  return {
    label: definition?.label ?? '',
    key: definition?.key ?? '',
    type: definition?.type ?? 'text',
    isRequired: definition?.is_required ?? false,
    gridSpan: definition?.grid_span ?? 6,
    showInGrid: definition?.show_in_grid ?? false,
    helpText: config.help_text ?? '',
    placeholder: config.placeholder ?? '',
    defaultValue:
      definition?.default_value === null || definition?.default_value === undefined
        ? ''
        : String(definition.default_value),
    options: (config.options ?? []).map((option) => ({ ...option })),
    min: config.min ?? null,
    max: config.max ?? null,
    precision: config.precision ?? 0,
    minLength: config.min_length ?? null,
    maxLength: config.max_length ?? null,
    pattern: config.pattern ?? '',
    multiline: config.multiline ?? false,
    includeTime: config.include_time ?? false,
    expression: config.expression ?? '',
    targetEntity: config.target_entity ?? '',
    visibility: definition?.visibility_rule ?? emptyRule(),
    requiredRule: definition?.required_rule ?? emptyRule(),
  };
}

/**
 * Editor of one custom field definition: label and key, type specific settings (options, bounds, pattern, formula helper with live preview, reference
 * target), default value, placeholder and help text, and the conditional visibility and conditional required rules. The type and the key are fixed once
 * the field exists, because stored values depend on them.
 */
@Component({
  selector: 'app-cf-field-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NgTemplateOutlet,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
    RuleBuilderComponent,
    TranslatePipe,
  ],
  template: `
    <form nz-form nzLayout="vertical" (ngSubmit)="submit()" class="field-editor">
      <nz-form-item>
        <nz-form-label nzRequired>{{ 'CUSTOM_FIELDS.FIELD.label' | translate }}</nz-form-label>
        <nz-form-control [nzErrorTip]="firstError('label')">
          <input
            nz-input
            name="label"
            [ngModel]="draft().label"
            (ngModelChange)="setLabel($event)"
          />
        </nz-form-control>
      </nz-form-item>

      <div class="row">
        <nz-form-item>
          <nz-form-label nzRequired>{{ 'CUSTOM_FIELDS.FIELD.key' | translate }}</nz-form-label>
          <nz-form-control [nzErrorTip]="firstError('key')">
            <input
              nz-input
              name="key"
              [disabled]="!!definition()"
              [ngModel]="draft().key"
              (ngModelChange)="patch({ key: $event })"
            />
          </nz-form-control>
        </nz-form-item>
        <nz-form-item>
          <nz-form-label nzRequired>{{ 'CUSTOM_FIELDS.FIELD.type' | translate }}</nz-form-label>
          <nz-form-control [nzErrorTip]="firstError('type')">
            <nz-select
              name="type"
              [nzDisabled]="!!definition()"
              [ngModel]="draft().type"
              (ngModelChange)="patch({ type: $event })"
            >
              @for (type of types; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'CUSTOM_FIELDS.TYPE.' + type | translate" />
              }
            </nz-select>
          </nz-form-control>
        </nz-form-item>
      </div>

      @switch (draft().type) {
        @case ('text') {
          <div class="row">
            <nz-form-item>
              <nz-form-label>{{ 'CUSTOM_FIELDS.UI.min_length' | translate }}</nz-form-label>
              <nz-form-control
                ><nz-input-number
                  name="minLength"
                  [nzMin]="0"
                  [ngModel]="draft().minLength"
                  (ngModelChange)="patch({ minLength: $event })"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'CUSTOM_FIELDS.UI.max_length' | translate }}</nz-form-label>
              <nz-form-control
                ><nz-input-number
                  name="maxLength"
                  [nzMin]="1"
                  [ngModel]="draft().maxLength"
                  (ngModelChange)="patch({ maxLength: $event })"
              /></nz-form-control>
            </nz-form-item>
          </div>
          <nz-form-item>
            <nz-form-label>{{ 'CUSTOM_FIELDS.UI.pattern' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="firstError('config.pattern')"
              ><input
                nz-input
                name="pattern"
                [ngModel]="draft().pattern"
                (ngModelChange)="patch({ pattern: $event })"
            /></nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label>{{ 'CUSTOM_FIELDS.UI.multiline' | translate }}</nz-form-label>
            <nz-form-control
              ><nz-switch
                name="multiline"
                [ngModel]="draft().multiline"
                (ngModelChange)="patch({ multiline: $event })"
            /></nz-form-control>
          </nz-form-item>
        }
        @case ('number') {
          <div class="row">
            <nz-form-item>
              <nz-form-label>{{ 'CUSTOM_FIELDS.UI.min' | translate }}</nz-form-label>
              <nz-form-control
                ><nz-input-number
                  name="min"
                  [ngModel]="draft().min"
                  (ngModelChange)="patch({ min: $event })"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'CUSTOM_FIELDS.UI.max' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="firstError('config.max')"
                ><nz-input-number
                  name="max"
                  [ngModel]="draft().max"
                  (ngModelChange)="patch({ max: $event })"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'CUSTOM_FIELDS.UI.precision' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="firstError('config.precision')"
                ><nz-input-number
                  name="precision"
                  [nzMin]="0"
                  [nzMax]="6"
                  [ngModel]="draft().precision"
                  (ngModelChange)="patch({ precision: $event ?? 0 })"
              /></nz-form-control>
            </nz-form-item>
          </div>
        }
        @case ('date') {
          <nz-form-item>
            <nz-form-label>{{ 'CUSTOM_FIELDS.UI.include_time' | translate }}</nz-form-label>
            <nz-form-control
              ><nz-switch
                name="includeTime"
                [ngModel]="draft().includeTime"
                (ngModelChange)="patch({ includeTime: $event })"
            /></nz-form-control>
          </nz-form-item>
        }
        @case ('select') {
          <ng-container *ngTemplateOutlet="optionsTpl" />
        }
        @case ('multiselect') {
          <ng-container *ngTemplateOutlet="optionsTpl" />
        }
        @case ('entity_reference') {
          <nz-form-item>
            <nz-form-label nzRequired>{{
              'CUSTOM_FIELDS.UI.target_entity' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="firstError('config.target_entity')">
              <nz-select
                name="target"
                [ngModel]="draft().targetEntity"
                (ngModelChange)="patch({ targetEntity: $event })"
              >
                @for (target of referenceTargets(); track target) {
                  <nz-option
                    [nzValue]="target"
                    [nzLabel]="'CUSTOM_FIELDS.ENTITY.' + target | translate"
                  />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
        }
        @case ('formula') {
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'CUSTOM_FIELDS.UI.formula' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="firstError('config.expression')">
              <textarea
                nz-input
                rows="3"
                name="expression"
                [ngModel]="draft().expression"
                (ngModelChange)="patch({ expression: $event })"
              ></textarea>
            </nz-form-control>
          </nz-form-item>
          <div
            class="chips"
            role="group"
            [attr.aria-label]="'CUSTOM_FIELDS.UI.formula_variables' | translate"
          >
            @for (variable of variableChoices(); track variable.value) {
              <nz-tag
                class="chip"
                (click)="insert(variable.value)"
                role="button"
                tabindex="0"
                (keydown.enter)="insert(variable.value)"
                >{{ variable.label }}</nz-tag
              >
            }
            @for (fn of functions; track fn) {
              <nz-tag
                class="chip"
                nzColor="blue"
                (click)="insert(fn + '(')"
                role="button"
                tabindex="0"
                (keydown.enter)="insert(fn + '(')"
                >{{ fn }}()</nz-tag
              >
            }
          </div>
          <div class="preview">
            <strong>{{ 'CUSTOM_FIELDS.UI.formula_preview' | translate }}</strong>
            @for (variable of formula().variables; track variable) {
              <label class="sample">
                <span>{{ variable }}</span>
                <input
                  nz-input
                  nzSize="small"
                  [name]="'sample-' + variable"
                  [ngModel]="samples()[variable] ?? ''"
                  (ngModelChange)="setSample(variable, $event)"
                />
              </label>
            }
            @if (formula().error; as code) {
              <div class="error" role="alert">
                {{ 'CUSTOM_FIELDS.ERR.formula_' + code | translate }}
              </div>
            } @else {
              <div class="result">
                <output>{{ previewText() }}</output>
              </div>
            }
            <button
              nz-button
              nzSize="small"
              type="button"
              (click)="checkOnServer()"
              [disabled]="!!formula().error"
            >
              {{ 'CUSTOM_FIELDS.UI.formula_check_server' | translate }}
            </button>
            @if (serverResult() !== null) {
              <span class="server"
                >{{ 'CUSTOM_FIELDS.UI.formula_server_result' | translate }}:
                {{ serverResult() }}</span
              >
            }
          </div>
        }
      }

      @if (draft().type !== 'formula' && draft().type !== 'boolean') {
        <nz-form-item>
          <nz-form-label>{{ 'CUSTOM_FIELDS.FIELD.default_value' | translate }}</nz-form-label>
          <nz-form-control
            ><input
              nz-input
              name="default"
              [ngModel]="draft().defaultValue"
              (ngModelChange)="patch({ defaultValue: $event })"
          /></nz-form-control>
        </nz-form-item>
      }
      @if (
        draft().type === 'text' || draft().type === 'number' || draft().type === 'entity_reference'
      ) {
        <nz-form-item>
          <nz-form-label>{{ 'CUSTOM_FIELDS.UI.placeholder' | translate }}</nz-form-label>
          <nz-form-control
            ><input
              nz-input
              name="placeholder"
              [ngModel]="draft().placeholder"
              (ngModelChange)="patch({ placeholder: $event })"
          /></nz-form-control>
        </nz-form-item>
      }
      <nz-form-item>
        <nz-form-label>{{ 'CUSTOM_FIELDS.UI.help_text' | translate }}</nz-form-label>
        <nz-form-control
          ><input
            nz-input
            name="help"
            [ngModel]="draft().helpText"
            (ngModelChange)="patch({ helpText: $event })"
        /></nz-form-control>
      </nz-form-item>

      <div class="row">
        <nz-form-item>
          <nz-form-label>{{ 'CUSTOM_FIELDS.FIELD.grid_span' | translate }}</nz-form-label>
          <nz-form-control
            ><nz-input-number
              name="span"
              [nzMin]="1"
              [nzMax]="12"
              [ngModel]="draft().gridSpan"
              (ngModelChange)="patch({ gridSpan: $event ?? 6 })"
          /></nz-form-control>
        </nz-form-item>
        <nz-form-item>
          <nz-form-label>{{ 'CUSTOM_FIELDS.FIELD.show_in_grid' | translate }}</nz-form-label>
          <nz-form-control
            ><nz-switch
              name="grid"
              [ngModel]="draft().showInGrid"
              (ngModelChange)="patch({ showInGrid: $event })"
          /></nz-form-control>
        </nz-form-item>
        @if (draft().type !== 'formula') {
          <nz-form-item>
            <nz-form-label>{{ 'CUSTOM_FIELDS.FIELD.is_required' | translate }}</nz-form-label>
            <nz-form-control
              ><nz-switch
                name="required"
                [ngModel]="draft().isRequired"
                (ngModelChange)="patch({ isRequired: $event })"
            /></nz-form-control>
          </nz-form-item>
        }
      </div>

      <h4>{{ 'CUSTOM_FIELDS.FIELD.visibility_rule' | translate }}</h4>
      <p class="hint">{{ 'CUSTOM_FIELDS.UI.visibility_hint' | translate }}</p>
      <app-cf-rule-builder
        [rule]="draft().visibility"
        (ruleChange)="patch({ visibility: $event })"
        [fields]="ruleFields()"
      />
      @if (firstError('visibility_rule')) {
        <div class="error" role="alert">{{ firstError('visibility_rule') }}</div>
      }

      @if (draft().type !== 'formula') {
        <h4>{{ 'CUSTOM_FIELDS.FIELD.required_rule' | translate }}</h4>
        <p class="hint">{{ 'CUSTOM_FIELDS.UI.required_hint' | translate }}</p>
        <app-cf-rule-builder
          [rule]="draft().requiredRule"
          (ruleChange)="patch({ requiredRule: $event })"
          [fields]="ruleFields()"
        />
        @if (firstError('required_rule')) {
          <div class="error" role="alert">{{ firstError('required_rule') }}</div>
        }
      }

      <div class="actions">
        <button nz-button type="button" (click)="cancelled.emit()">
          {{ 'CUSTOM_FIELDS.UI.cancel' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="submit"
          [disabled]="!canSubmit()"
          [nzLoading]="saving()"
        >
          {{ 'CUSTOM_FIELDS.UI.save' | translate }}
        </button>
      </div>
    </form>

    <ng-template #optionsTpl>
      <h4>{{ 'CUSTOM_FIELDS.UI.options' | translate }}</h4>
      @for (option of draft().options; track $index; let index = $index) {
        <div class="option-row">
          <input
            nz-input
            [name]="'option-value-' + index"
            [ngModel]="option.value"
            (ngModelChange)="setOption(index, { value: $event })"
            [placeholder]="'CUSTOM_FIELDS.UI.option_value' | translate"
          />
          <input
            nz-input
            [name]="'option-label-' + index"
            [ngModel]="option.label"
            (ngModelChange)="setOption(index, { label: $event })"
            [placeholder]="'CUSTOM_FIELDS.UI.option_label' | translate"
          />
          <button nz-button nzType="text" nzDanger type="button" (click)="removeOption(index)">
            {{ 'CUSTOM_FIELDS.UI.rule_remove' | translate }}
          </button>
        </div>
      }
      @if (firstError('config.options')) {
        <div class="error" role="alert">{{ firstError('config.options') }}</div>
      }
      <button nz-button nzSize="small" type="button" (click)="addOption()">
        {{ 'CUSTOM_FIELDS.UI.add_option' | translate }}
      </button>
    </ng-template>
  `,
  styles: `
    .field-editor {
      display: flex;
      flex-direction: column;
    }
    .row {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
    }
    .row > * {
      flex: 1 1 160px;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 8px;
    }
    .chip {
      cursor: pointer;
    }
    .preview {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-bottom: 16px;
    }
    .sample {
      display: flex;
      gap: 4px;
      align-items: center;
    }
    .option-row {
      display: flex;
      gap: 8px;
      margin-bottom: 8px;
    }
    .hint {
      font-size: 12px;
      opacity: 0.7;
    }
    .error {
      color: var(--ant-error-color, #ff4d4f);
      font-size: 12px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
  `,
  host: { class: 'cf-field-editor' },
})
export class FieldEditorComponent {
  private readonly api = inject(CustomFieldsApiService);

  readonly definition = input<CfDefinition | null>(null);
  readonly entity = input.required<CfEntity>();
  /** Type chosen in the palette when a new field is created. */
  readonly presetType = input<CfFieldType>('text');
  readonly standardFields = input<string[]>([]);
  /** The other custom fields of the entity (rules and formulas read them). */
  readonly siblings = input<CfDefinition[]>([]);
  readonly referenceTargets = input<string[]>([]);
  readonly saving = input(false);
  /** Refusal of the API by field path (422), already localised. */
  readonly errors = input<Record<string, string[]>>({});
  readonly submitted = output<CfDefinitionPayload>();
  readonly cancelled = output<void>();

  protected readonly types = CF_FIELD_TYPES;
  protected readonly functions = FORMULA_FUNCTIONS;
  protected readonly draft = signal<Draft>(draftOf(null));
  protected readonly samples = signal<Record<string, string>>({});
  protected readonly serverResult = signal<string | null>(null);
  private keyEdited = false;

  protected readonly formula = computed(() => formulaVariables(this.draft().expression));

  protected readonly previewText = computed(() => {
    const context: Record<string, unknown> = {};
    for (const [name, text] of Object.entries(this.samples())) {
      this.assign(
        context,
        name,
        text === '' ? null : Number.isNaN(Number(text)) ? text : Number(text),
      );
    }
    try {
      const value = evaluateFormula(this.draft().expression, context);
      return value === null ? '—' : String(value);
    } catch {
      return '—';
    }
  });

  protected readonly ruleFields = computed<CfFieldChoice[]>(() => [
    ...this.standardFields().map((field) => ({ value: field, label: field })),
    ...this.siblings()
      .filter((sibling) => sibling.key !== this.draft().key)
      .map((sibling) => ({ value: `custom.${sibling.key}`, label: sibling.label })),
  ]);

  protected readonly variableChoices = computed<CfFieldChoice[]>(() => [
    ...this.standardFields().map((field) => ({ value: field, label: field })),
    ...this.siblings()
      .filter(
        (sibling) =>
          sibling.key !== this.draft().key &&
          (sibling.type === 'number' || sibling.type === 'formula' || sibling.type === 'date'),
      )
      .map((sibling) => ({ value: `custom.${sibling.key}`, label: sibling.label })),
  ]);

  protected readonly canSubmit = computed(() => {
    const draft = this.draft();
    return (
      draft.label.trim() !== '' &&
      (this.definition() !== null || /^[a-z][a-z0-9_]{0,62}$/.test(draft.key))
    );
  });

  constructor() {
    effect(() => {
      const base = draftOf(this.definition());
      this.draft.set(this.definition() ? base : { ...base, type: this.presetType() });
      this.keyEdited = this.definition() !== null;
      this.serverResult.set(null);
    });
  }

  protected patch(change: Partial<Draft>): void {
    if ('key' in change) {
      this.keyEdited = true;
    }
    this.draft.update((current) => ({ ...current, ...change }));
  }

  protected setLabel(label: string): void {
    this.draft.update((current) => ({
      ...current,
      label,
      key: this.keyEdited ? current.key : slugifyKey(label),
    }));
  }

  protected firstError(path: string): string {
    return this.errors()[path]?.[0] ?? '';
  }

  protected insert(text: string): void {
    this.patch({
      expression: `${this.draft().expression}${this.draft().expression === '' || this.draft().expression.endsWith(' ') ? '' : ' '}${text}`,
    });
  }

  protected setSample(variable: string, value: string): void {
    this.samples.update((current) => ({ ...current, [variable]: value }));
  }

  protected checkOnServer(): void {
    const context: Record<string, unknown> = {};
    for (const [name, text] of Object.entries(this.samples())) {
      this.assign(
        context,
        name,
        text === '' ? null : Number.isNaN(Number(text)) ? text : Number(text),
      );
    }
    this.api.evaluateFormula(this.entity(), this.draft().expression, context).subscribe({
      next: (answer) =>
        this.serverResult.set(answer.data.result === null ? '—' : String(answer.data.result)),
      error: () => this.serverResult.set(null),
    });
  }

  protected addOption(): void {
    this.draft.update((current) => ({
      ...current,
      options: [...current.options, { value: '', label: '' }],
    }));
  }

  protected removeOption(index: number): void {
    this.draft.update((current) => ({
      ...current,
      options: current.options.filter((_, position) => position !== index),
    }));
  }

  protected setOption(index: number, change: Partial<CfOption>): void {
    this.draft.update((current) => ({
      ...current,
      options: current.options.map((option, position) =>
        position === index ? { ...option, ...change } : option,
      ),
    }));
  }

  protected submit(): void {
    if (this.canSubmit()) {
      this.submitted.emit(this.payload());
    }
  }

  /** Dotted names (`custom.discount`) become nested objects, like the context the evaluator reads. */
  private assign(target: Record<string, unknown>, path: string, value: unknown): void {
    const segments = path.split('.');
    let cursor = target;
    for (const segment of segments.slice(0, -1)) {
      cursor[segment] = (cursor[segment] as Record<string, unknown> | undefined) ?? {};
      cursor = cursor[segment] as Record<string, unknown>;
    }
    cursor[segments[segments.length - 1]] = value;
  }

  private payload(): CfDefinitionPayload {
    const d = this.draft();
    const config: CfFieldConfig = {};
    if (d.helpText) {
      config.help_text = d.helpText;
    }
    if (d.placeholder) {
      config.placeholder = d.placeholder;
    }
    switch (d.type) {
      case 'text':
        Object.assign(config, {
          multiline: d.multiline,
          min_length: d.minLength,
          max_length: d.maxLength,
          pattern: d.pattern || null,
        });
        break;
      case 'number':
        Object.assign(config, { min: d.min, max: d.max, precision: d.precision });
        break;
      case 'date':
        config.include_time = d.includeTime;
        break;
      case 'select':
      case 'multiselect':
        config.options = d.options
          .filter((option) => option.value.trim() !== '')
          .map((option) => ({
            value: option.value.trim(),
            label: option.label.trim() || option.value.trim(),
          }));
        break;
      case 'entity_reference':
        config.target_entity = d.targetEntity;
        break;
      case 'formula':
        config.expression = d.expression;
        config.precision = d.precision;
        break;
      default:
        break;
    }
    const base: CfDefinitionPayload = {
      label: d.label.trim(),
      config,
      default_value:
        d.type === 'formula' || d.defaultValue === ''
          ? null
          : d.type === 'number'
            ? Number(d.defaultValue)
            : d.defaultValue,
      is_required: d.type === 'formula' ? false : d.isRequired,
      required_rule: d.type === 'formula' ? null : normalizeRule(d.requiredRule),
      visibility_rule: normalizeRule(d.visibility),
      grid_span: d.gridSpan,
      show_in_grid: d.showInGrid,
    };
    return this.definition()
      ? base
      : { ...base, entity_type: this.entity(), key: d.key, type: d.type };
  }
}
