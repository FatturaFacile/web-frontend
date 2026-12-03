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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { EamCatalogService, EamEnumPipe } from './eam-catalog.service';
import { EamAssetSelectComponent, EamItemSelectComponent } from './eam-selects.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import {
  EAM_TRIGGER_TYPES,
  EamChecklistStep,
  EamItemLookup,
  EamPlan,
  EamPlanPayload,
  EamPlanTask,
  EamTriggerType,
} from './eam.models';
import { EamPlansStore } from './eam.stores';
import {
  addChecklistTask,
  addLotoStep,
  blankToNull,
  cleanSteps,
  cleanTasks,
  moveStep,
  removeStep,
  renumberSteps,
  triggerFields,
} from './eam.util';

/** A line of the spare parts kit being edited: the item (with the labels the picker returned) and the quantity. */
export interface KitDraft {
  warehouse_item_id: string | null;
  quantity: number;
  label: string;
}

/** Builds the kit lines the API accepts from the editor rows (rows without an item or a quantity are dropped). */
export function kitPayload(
  rows: readonly KitDraft[],
): { warehouse_item_id: string; quantity: number }[] {
  return rows
    .filter((row) => row.warehouse_item_id !== null && row.quantity > 0)
    .map((row) => ({ warehouse_item_id: row.warehouse_item_id as string, quantity: row.quantity }));
}

/** Create / edit modal of a preventive plan: the fields change with the trigger type; checklist, spare parts kit and the LOTO procedure are edited inline. */
@Component({
  selector: 'app-eam-plan-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamAssetSelectComponent,
    EamEnumPipe,
    EamItemSelectComponent,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    ReactiveFormsModule,
  ],
  styleUrl: './eam.scss',
  template: `
    <nz-modal
      nzWidth="920px"
      [nzVisible]="visible()"
      [nzTitle]="(plan() ? 'EAM.UI.edit_plan' : 'EAM.UI.new_plan') | eamT"
      [nzFooter]="footerTpl"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="plan-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="plan-form">
          <div class="field wide">
            <span>{{ 'EAM.UI.col_asset' | eamT }}</span>
            <app-eam-asset-select
              testId="plan-asset"
              [allowClear]="false"
              [value]="form.controls.asset_id.value"
              (valueChange)="form.controls.asset_id.setValue($event ?? '')"
            />
          </div>
          <label class="field">
            <span>{{ 'EAM.UI.col_code' | eamT }}</span>
            <input nz-input formControlName="plan_code" data-test="plan-code" />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.col_title' | eamT }}</span>
            <input nz-input formControlName="title" data-test="plan-title" />
          </label>
          <label class="field wide">
            <span>{{ 'EAM.UI.description' | eamT }}</span>
            <textarea nz-input rows="2" formControlName="description"></textarea>
          </label>

          <label class="field">
            <span>{{ 'EAM.UI.trigger_type' | eamT }}</span>
            <nz-select formControlName="trigger_type" data-test="plan-trigger">
              @for (value of triggers; track value) {
                <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'triggerType'"></nz-option>
              }
            </nz-select>
          </label>
          @if (fields().calendar) {
            <label class="field">
              <span>{{ 'EAM.UI.calendar_interval_days' | eamT }}</span>
              <nz-input-number
                style="width: 100%"
                formControlName="calendar_interval_days"
                data-test="plan-calendar-days"
                [nzMin]="1"
              />
            </label>
          }
          @if (fields().hours) {
            <label class="field">
              <span>{{ 'EAM.UI.hours_interval' | eamT }}</span>
              <nz-input-number
                style="width: 100%"
                formControlName="hours_interval"
                data-test="plan-hours"
                [nzMin]="1"
              />
            </label>
          }
          @if (fields().strokes) {
            <label class="field">
              <span>{{ 'EAM.UI.strokes_interval' | eamT }}</span>
              <nz-input-number
                style="width: 100%"
                formControlName="strokes_interval"
                data-test="plan-strokes"
                [nzMin]="1"
              />
            </label>
          }
          @if (fields().iot) {
            <label class="field">
              <span>{{ 'EAM.UI.iot_metric_key' | eamT }}</span>
              <input nz-input formControlName="iot_metric_key" data-test="plan-iot-key" />
            </label>
            <label class="field">
              <span>{{ 'EAM.UI.iot_threshold_value' | eamT }}</span>
              <nz-input-number
                style="width: 100%"
                formControlName="iot_threshold_value"
                data-test="plan-iot-threshold"
              />
            </label>
          }
          <label class="field">
            <span>{{ 'EAM.UI.estimated_downtime_minutes' | eamT }}</span>
            <nz-input-number
              style="width: 100%"
              formControlName="estimated_downtime_minutes"
              [nzMin]="0"
            />
          </label>
          <label class="field">
            <span>{{ 'EAM.UI.col_active' | eamT }}</span>
            <nz-switch formControlName="is_active" />
          </label>
        </form>

        <h3 class="section-title">{{ 'EAM.UI.checklist' | eamT }}</h3>
        <div data-test="plan-checklist">
          @for (
            task of tasks();
            track $index;
            let index = $index;
            let first = $first;
            let last = $last
          ) {
            <div class="step-row">
              <span class="num">{{ task.step }}</span>
              <input
                nz-input
                [attr.aria-label]="'EAM.UI.checklist_step' | eamT"
                [placeholder]="'EAM.UI.checklist_step' | eamT"
                [ngModel]="task.description"
                (ngModelChange)="setTask(index, { description: $event })"
              />
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label
                nz-checkbox
                [ngModel]="task.mandatory"
                (ngModelChange)="setTask(index, { mandatory: $event })"
              >
                {{ 'EAM.UI.mandatory' | eamT }}
              </label>
              <span class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [disabled]="first"
                  [attr.aria-label]="'EAM.UI.move_up' | eamT"
                  (click)="moveTask(index, -1)"
                >
                  ↑
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [disabled]="last"
                  [attr.aria-label]="'EAM.UI.move_down' | eamT"
                  (click)="moveTask(index, 1)"
                >
                  ↓
                </button>
                <button nz-button nzSize="small" nzDanger type="button" (click)="removeTask(index)">
                  {{ 'EAM.UI.remove' | eamT }}
                </button>
              </span>
            </div>
          }
          <button
            nz-button
            type="button"
            class="add-line"
            data-test="plan-add-task"
            (click)="addTask()"
          >
            {{ 'EAM.UI.add_step' | eamT }}
          </button>
        </div>

        <h3 class="section-title">{{ 'EAM.UI.spare_parts_kit' | eamT }}</h3>
        <div data-test="plan-kit">
          @for (row of kit(); track $index; let index = $index) {
            <div class="kit-row">
              <app-eam-item-select
                [testId]="'plan-kit-item-' + index"
                [value]="row.warehouse_item_id"
                (picked)="pickKitItem(index, $event)"
              />
              <nz-input-number
                [attr.aria-label]="'EAM.UI.quantity' | eamT"
                [nzMin]="0"
                [ngModel]="row.quantity"
                (ngModelChange)="setKit(index, { quantity: $event ?? 0 })"
              />
              <button nz-button nzDanger type="button" (click)="removeKit(index)">
                {{ 'EAM.UI.remove' | eamT }}
              </button>
            </div>
            @if (row.label) {
              <p class="hint">{{ row.label }}</p>
            }
          }
          <button
            nz-button
            type="button"
            class="add-line"
            data-test="plan-add-kit"
            (click)="addKit()"
          >
            {{ 'EAM.UI.add_kit_item' | eamT }}
          </button>
        </div>

        <h3 class="section-title">{{ 'EAM.UI.loto_procedure' | eamT }}</h3>
        <label class="field">
          <span>{{ 'EAM.UI.requires_loto' | eamT }}</span>
          <nz-switch
            data-test="plan-requires-loto"
            [ngModel]="requiresLoto()"
            (ngModelChange)="requiresLoto.set($event)"
          />
        </label>
        @if (requiresLoto()) {
          <div class="form-grid" data-test="plan-loto">
            <label class="field wide">
              <span>{{ 'EAM.UI.loto_template' | eamT }}</span>
              <nz-select
                nzAllowClear
                data-test="plan-loto-template"
                [nzPlaceHolder]="'EAM.UI.select_placeholder' | eamT"
                [ngModel]="lotoTemplate()"
                (ngModelChange)="applyTemplate($event)"
              >
                @for (template of lotoTemplates(); track template.code) {
                  <nz-option [nzValue]="template.code" [nzLabel]="template.title"></nz-option>
                }
              </nz-select>
            </label>
          </div>
          @for (
            step of lotoSteps();
            track $index;
            let index = $index;
            let first = $first;
            let last = $last
          ) {
            <div class="step-row">
              <span class="num">{{ step.step }}</span>
              <input
                nz-input
                [attr.aria-label]="'EAM.UI.loto_step' | eamT"
                [placeholder]="'EAM.UI.loto_step' | eamT"
                [ngModel]="step.text"
                (ngModelChange)="setLotoStep(index, $event)"
              />
              <span class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [disabled]="first"
                  [attr.aria-label]="'EAM.UI.move_up' | eamT"
                  (click)="moveLoto(index, -1)"
                >
                  ↑
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [disabled]="last"
                  [attr.aria-label]="'EAM.UI.move_down' | eamT"
                  (click)="moveLoto(index, 1)"
                >
                  ↓
                </button>
              </span>
              <button nz-button nzSize="small" nzDanger type="button" (click)="removeLoto(index)">
                {{ 'EAM.UI.remove' | eamT }}
              </button>
            </div>
          }
          <button
            nz-button
            type="button"
            class="add-line"
            data-test="plan-add-loto"
            (click)="addLoto()"
          >
            {{ 'EAM.UI.add_step' | eamT }}
          </button>
          <label class="field wide">
            <span>{{ 'EAM.UI.loto_notes' | eamT }}</span>
            <textarea
              nz-input
              rows="2"
              [ngModel]="lotoNotes()"
              (ngModelChange)="lotoNotes.set($event)"
            ></textarea>
          </label>
        }
      </ng-container>
    </nz-modal>

    <ng-template #footerTpl>
      <button nz-button type="button" (click)="visible.set(false)">
        {{ 'EAM.UI.cancel' | eamT }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="plan-save"
        [disabled]="!canSave()"
        [nzLoading]="busy()"
        (click)="submit()"
      >
        {{ 'EAM.UI.save' | eamT }}
      </button>
    </ng-template>
  `,
})
export class EamPlanFormComponent {
  private readonly store = inject(EamPlansStore);
  private readonly catalog = inject(EamCatalogService);
  private readonly texts = inject(EamTranslationService);

  readonly visible = model(false);
  readonly plan = input<EamPlan | null>(null);
  readonly saved = output<EamPlan>();

  protected readonly triggers = EAM_TRIGGER_TYPES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = new FormGroup({
    asset_id: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    plan_code: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    title: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl<string | null>(null),
    trigger_type: new FormControl<EamTriggerType>('CalendarDays', { nonNullable: true }),
    calendar_interval_days: new FormControl<number | null>(null),
    hours_interval: new FormControl<number | null>(null),
    strokes_interval: new FormControl<number | null>(null),
    iot_metric_key: new FormControl<string | null>(null),
    iot_threshold_value: new FormControl<number | null>(null),
    estimated_downtime_minutes: new FormControl<number | null>(null),
    is_active: new FormControl<boolean>(true, { nonNullable: true }),
  });

  protected readonly tasks = signal<EamPlanTask[]>([]);
  protected readonly kit = signal<KitDraft[]>([]);
  protected readonly requiresLoto = signal(false);
  protected readonly lotoTemplate = signal<string | null>(null);
  protected readonly lotoSteps = signal<EamChecklistStep[]>([]);
  protected readonly lotoNotes = signal<string | null>(null);
  /** Bumped by every change of the form, so the derived signals and the save button follow it. */
  private readonly revision = signal(0);

  protected readonly fields = computed(() => {
    this.revision();
    return triggerFields(this.form.controls.trigger_type.value);
  });

  protected readonly lotoTemplates = computed(() => this.catalog.templatesFor('loto'));

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.revision.update((value) => value + 1));

    effect(() => {
      if (this.visible()) {
        untracked(() => this.reset());
      }
    });
  }

  /** The plan needs an asset, a code, a title and the interval of its trigger. */
  protected canSave(): boolean {
    this.revision();
    const value = this.form.getRawValue();
    const fields = triggerFields(value.trigger_type);
    const positive = (number: number | null): boolean => number !== null && number > 0;
    const interval =
      (fields.calendar && positive(value.calendar_interval_days)) ||
      (fields.hours && positive(value.hours_interval)) ||
      (fields.strokes && positive(value.strokes_interval)) ||
      (fields.iot &&
        blankToNull(value.iot_metric_key) !== null &&
        value.iot_threshold_value !== null);

    return this.form.valid && interval;
  }

  // --- Checklist ---

  protected addTask(): void {
    this.tasks.update((tasks) => addChecklistTask(tasks));
  }

  protected setTask(index: number, patch: Partial<EamPlanTask>): void {
    this.tasks.update((tasks) =>
      tasks.map((task, position) => (position === index ? { ...task, ...patch } : task)),
    );
  }

  protected moveTask(index: number, delta: number): void {
    this.tasks.update((tasks) => moveStep(tasks, index, delta));
  }

  protected removeTask(index: number): void {
    this.tasks.update((tasks) => removeStep(tasks, index));
  }

  // --- Spare parts kit ---

  protected addKit(): void {
    this.kit.update((rows) => [...rows, { warehouse_item_id: null, quantity: 1, label: '' }]);
  }

  protected setKit(index: number, patch: Partial<KitDraft>): void {
    this.kit.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    );
  }

  protected pickKitItem(index: number, item: EamItemLookup | null): void {
    this.setKit(index, {
      warehouse_item_id: item?.id ?? null,
      label: item ? `${item.sku} — ${item.name}` : '',
    });
  }

  protected removeKit(index: number): void {
    this.kit.update((rows) => rows.filter((_row, position) => position !== index));
  }

  // --- LOTO ---

  /** Copies the steps of a catalog template; they stay editable afterwards. */
  protected applyTemplate(code: string | null): void {
    this.lotoTemplate.set(code);
    const template = this.lotoTemplates().find((entry) => entry.code === code);
    if (template) {
      this.lotoSteps.set(renumberSteps(template.steps.map((entry) => ({ ...entry }))));
    }
  }

  protected addLoto(): void {
    this.lotoSteps.update((steps) => addLotoStep(steps));
  }

  protected setLotoStep(index: number, text: string): void {
    this.lotoSteps.update((steps) =>
      steps.map((step, position) => (position === index ? { ...step, text } : step)),
    );
  }

  protected moveLoto(index: number, delta: number): void {
    this.lotoSteps.update((steps) => moveStep(steps, index, delta));
  }

  protected removeLoto(index: number): void {
    this.lotoSteps.update((steps) => removeStep(steps, index));
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();
    const fields = triggerFields(value.trigger_type);
    const requiresLoto = this.requiresLoto();

    const payload: EamPlanPayload = {
      asset_id: value.asset_id,
      plan_code: value.plan_code.trim(),
      title: value.title.trim(),
      description: blankToNull(value.description),
      trigger_type: value.trigger_type,
      calendar_interval_days: fields.calendar ? value.calendar_interval_days : null,
      hours_interval: fields.hours ? value.hours_interval : null,
      strokes_interval: fields.strokes ? value.strokes_interval : null,
      iot_metric_key: fields.iot ? blankToNull(value.iot_metric_key) : null,
      iot_threshold_value: fields.iot ? value.iot_threshold_value : null,
      checklist_tasks: cleanTasks(this.tasks()),
      required_spare_parts_kit: kitPayload(this.kit()),
      estimated_downtime_minutes: value.estimated_downtime_minutes,
      requires_loto: requiresLoto,
      safety_lockout_procedure_loto: requiresLoto
        ? {
            template_code: this.lotoTemplate(),
            steps: cleanSteps(this.lotoSteps()),
            notes: blankToNull(this.lotoNotes()),
          }
        : null,
      is_active: value.is_active,
    };

    this.busy.set(true);
    this.error.set(null);
    const outcome = await this.store.save(payload, this.plan()?.id ?? null);
    this.busy.set(false);

    if (outcome.ok && outcome.value !== null) {
      this.visible.set(false);
      this.saved.emit(outcome.value);
    } else {
      this.error.set(outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error'));
    }
  }

  private reset(): void {
    const plan = this.plan();
    this.error.set(null);
    this.form.reset({
      asset_id: plan?.asset_id ?? '',
      plan_code: plan?.plan_code ?? '',
      title: plan?.title ?? '',
      description: plan?.description ?? null,
      trigger_type: plan?.trigger_type ?? 'CalendarDays',
      calendar_interval_days: plan?.calendar_interval_days ?? null,
      hours_interval: plan?.hours_interval ?? null,
      strokes_interval: plan?.strokes_interval ?? null,
      iot_metric_key: plan?.iot_metric_key ?? null,
      iot_threshold_value: plan?.iot_threshold_value ?? null,
      estimated_downtime_minutes: plan?.estimated_downtime_minutes ?? null,
      is_active: plan?.is_active ?? true,
    });
    this.tasks.set(renumberSteps((plan?.checklist_tasks ?? []).map((task) => ({ ...task }))));
    this.kit.set(
      (plan?.required_spare_parts_kit ?? []).map((line) => ({
        warehouse_item_id: line.warehouse_item_id,
        quantity: line.quantity,
        label: [line.sku, line.name].filter((part) => !!part).join(' — '),
      })),
    );
    this.requiresLoto.set(plan?.requires_loto ?? false);
    this.lotoTemplate.set(plan?.safety_lockout_procedure_loto?.template_code ?? null);
    this.lotoSteps.set(
      renumberSteps(
        (plan?.safety_lockout_procedure_loto?.steps ?? []).map((step) => ({ ...step })),
      ),
    );
    this.lotoNotes.set(plan?.safety_lockout_procedure_loto?.notes ?? null);
    this.revision.update((value) => value + 1);
  }
}
