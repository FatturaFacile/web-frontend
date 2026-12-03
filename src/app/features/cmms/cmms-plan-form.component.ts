import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import {
  FormArray,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  CMMS_PRIORITIES,
  CMMS_TASK_TYPES,
  CMMS_TIME_UNITS,
  CMMS_TRIGGER_TYPES,
  CmmsPlan,
  CmmsPlanPayload,
  CmmsPriority,
  CmmsTaskType,
  CmmsTimeUnit,
  CmmsTriggerType,
} from '@core';
import { TranslatePipe } from '@shared';
import { CmmsAssetSelectComponent, CmmsProductSelectComponent } from './cmms-selects.component';
import { CmmsPlansStore } from './cmms.stores';

function taskGroup(fb: NonNullableFormBuilder) {
  return fb.group({
    title: ['', Validators.required],
    description: [''],
    task_type: ['boolean' as CmmsTaskType],
    unit: [''],
    min_value: new FormControl<number | null>(null),
    max_value: new FormControl<number | null>(null),
    is_required: [true],
  });
}

function partGroup(fb: NonNullableFormBuilder) {
  return fb.group({
    product_id: ['', Validators.required],
    quantity: [1, [Validators.required, Validators.min(0.001)]],
  });
}

type TaskGroup = ReturnType<typeof taskGroup>;
type PartGroup = ReturnType<typeof partGroup>;

/** Plan builder: time, usage or hybrid trigger, safety / LOTO, the ordered checklist (measurement, check, note) and the required spare parts. */
@Component({
  selector: 'app-cmms-plan-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmmsAssetSelectComponent,
    CmmsProductSelectComponent,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './cmms.scss',
  template: `
    <nz-drawer
      nzWidth="880"
      [nzVisible]="visible()"
      [nzTitle]="(plan() ? 'CMMS.UI.edit_plan' : 'CMMS.UI.new_plan') | translate"
      [nzFooter]="footerTpl"
      (nzOnClose)="visible.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (error(); as text) {
          <nz-alert
            class="feedback"
            data-test="plan-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text | translate"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="plan-form">
          <label class="field">
            <span>{{ 'CMMS.UI.col_code' | translate }}</span>
            <input nz-input formControlName="code" data-test="plan-code" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.col_name' | translate }}</span>
            <input nz-input formControlName="name" data-test="plan-name" />
          </label>
          <div class="field">
            <span>{{ 'CMMS.UI.col_asset' | translate }}</span>
            <app-cmms-asset-select
              testId="plan-asset"
              [value]="form.controls.asset_id.value"
              (valueChange)="form.controls.asset_id.setValue($event ?? '')"
            />
          </div>
          <label class="field">
            <span>{{ 'CMMS.UI.col_priority' | translate }}</span>
            <nz-select formControlName="priority">
              @for (value of priorities; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.PRIORITY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.col_trigger' | translate }}</span>
            <nz-select formControlName="trigger_type" data-test="plan-trigger">
              @for (value of triggers; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.TRIGGER_TYPE.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (usesTime()) {
            <label class="field">
              <span>{{ 'CMMS.UI.time_interval' | translate }}</span>
              <nz-input-number
                formControlName="time_interval"
                [nzMin]="1"
                data-test="plan-time-interval"
              />
            </label>
            <label class="field">
              <span>{{ 'CMMS.UI.time_unit' | translate }}</span>
              <nz-select formControlName="time_unit">
                @for (value of units; track value) {
                  <nz-option
                    [nzValue]="value"
                    [nzLabel]="'CMMS.V.TIME_UNIT.' + value | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          }
          @if (usesUsage()) {
            <label class="field">
              <span>{{ 'CMMS.UI.usage_interval' | translate }}</span>
              <nz-input-number
                formControlName="usage_interval"
                [nzMin]="1"
                data-test="plan-usage-interval"
              />
            </label>
          }
          <label class="field">
            <span>{{ 'CMMS.UI.advance_notice_days' | translate }}</span>
            <nz-input-number formControlName="advance_notice_days" [nzMin]="0" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.tolerance_days' | translate }}</span>
            <nz-input-number formControlName="tolerance_days" [nzMin]="0" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.estimated_duration' | translate }}</span>
            <nz-input-number formControlName="estimated_duration_minutes" [nzMin]="0" />
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.required_skills' | translate }}</span>
            <nz-select
              nzMode="tags"
              formControlName="required_skills"
              data-test="plan-skills"
            ></nz-select>
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.safety_instructions' | translate }}</span>
            <textarea nz-input rows="2" formControlName="safety_instructions"></textarea>
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.loto_procedure' | translate }}</span>
            <textarea nz-input rows="2" formControlName="loto_procedure"></textarea>
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.description' | translate }}</span>
            <textarea nz-input rows="2" formControlName="description"></textarea>
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label class="field wide" nz-checkbox formControlName="is_active">{{
            'CMMS.UI.is_active' | translate
          }}</label>
        </form>

        <h4 class="section-title">{{ 'CMMS.UI.checklist' | translate }}</h4>
        <nz-table
          nzSize="small"
          data-test="plan-tasks"
          [nzData]="tasks.controls"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>#</th>
              <th>{{ 'CMMS.UI.col_title' | translate }}</th>
              <th>{{ 'CMMS.UI.col_type' | translate }}</th>
              <th>{{ 'CMMS.UI.task_unit' | translate }}</th>
              <th>{{ 'CMMS.UI.task_min' | translate }}</th>
              <th>{{ 'CMMS.UI.task_max' | translate }}</th>
              <th>{{ 'CMMS.UI.task_required' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (task of tasks.controls; track task; let i = $index) {
              <tr [formGroup]="task">
                <td>{{ i + 1 }}</td>
                <td>
                  <input nz-input formControlName="title" [attr.data-test]="'task-title-' + i" />
                </td>
                <td>
                  <nz-select formControlName="task_type">
                    @for (value of taskTypes; track value) {
                      <nz-option
                        [nzValue]="value"
                        [nzLabel]="'CMMS.V.TASK_TYPE.' + value | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </td>
                <td><input nz-input formControlName="unit" /></td>
                <td><nz-input-number formControlName="min_value" /></td>
                <td><nz-input-number formControlName="max_value" /></td>
                <td><input type="checkbox" formControlName="is_required" /></td>
                <td>
                  <button nz-button nzSize="small" type="button" (click)="moveTask(i, -1)">
                    ↑
                  </button>
                  <button nz-button nzSize="small" type="button" (click)="moveTask(i, 1)">↓</button>
                  <button nz-button nzSize="small" type="button" (click)="removeTask(i)">
                    {{ 'CMMS.UI.remove' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <button nz-button type="button" class="add-line" data-test="add-task" (click)="addTask()">
          {{ 'CMMS.UI.add_task' | translate }}
        </button>

        <h4 class="section-title">{{ 'CMMS.UI.required_parts' | translate }}</h4>
        <nz-table
          nzSize="small"
          data-test="plan-parts"
          [nzData]="parts.controls"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'CMMS.UI.col_product' | translate }}</th>
              <th class="num">{{ 'CMMS.UI.col_qty' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (part of parts.controls; track part; let i = $index) {
              <tr [formGroup]="part">
                <td>
                  <app-cmms-product-select
                    [testId]="'part-product-' + i"
                    [value]="part.controls.product_id.value"
                    (valueChange)="part.controls.product_id.setValue($event ?? '')"
                  />
                </td>
                <td class="num"><nz-input-number formControlName="quantity" [nzMin]="0" /></td>
                <td>
                  <button nz-button nzSize="small" type="button" (click)="removePart(i)">
                    {{ 'CMMS.UI.remove' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <button nz-button type="button" class="add-line" data-test="add-part" (click)="addPart()">
          {{ 'CMMS.UI.add_part' | translate }}
        </button>
      </ng-container>
    </nz-drawer>

    <ng-template #footerTpl>
      <button nz-button type="button" (click)="visible.set(false)">
        {{ 'CMMS.UI.cancel' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="plan-save"
        [disabled]="!valid()"
        [nzLoading]="busy()"
        (click)="save()"
      >
        {{ 'CMMS.UI.save' | translate }}
      </button>
    </ng-template>
  `,
})
export class CmmsPlanFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly store = inject(CmmsPlansStore);

  readonly visible = model(false);
  readonly plan = input<CmmsPlan | null>(null);
  readonly saved = output<CmmsPlan>();

  protected readonly priorities = CMMS_PRIORITIES;
  protected readonly triggers = CMMS_TRIGGER_TYPES;
  protected readonly units = CMMS_TIME_UNITS;
  protected readonly taskTypes = CMMS_TASK_TYPES;
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly revision = signal(0);

  protected readonly form = this.fb.group({
    code: ['', Validators.required],
    name: ['', Validators.required],
    asset_id: ['', Validators.required],
    priority: ['normal' as CmmsPriority],
    trigger_type: ['time' as CmmsTriggerType],
    time_interval: new FormControl<number | null>(1),
    time_unit: ['months' as CmmsTimeUnit],
    usage_interval: new FormControl<number | null>(null),
    advance_notice_days: [7],
    tolerance_days: [3],
    estimated_duration_minutes: new FormControl<number | null>(null),
    required_skills: [[] as string[]],
    safety_instructions: [''],
    loto_procedure: [''],
    description: [''],
    is_active: [true],
    tasks: this.fb.array<TaskGroup>([]),
    parts: this.fb.array<PartGroup>([]),
  });

  protected get tasks(): FormArray<TaskGroup> {
    return this.form.controls.tasks;
  }

  protected get parts(): FormArray<PartGroup> {
    return this.form.controls.parts;
  }

  constructor() {
    this.form.valueChanges.subscribe(() => this.revision.update((n) => n + 1));

    effect(() => {
      if (this.visible()) {
        this.reset(this.plan());
      }
    });
  }

  protected usesTime(): boolean {
    this.revision();
    return this.form.controls.trigger_type.value !== 'usage';
  }

  protected usesUsage(): boolean {
    this.revision();
    return this.form.controls.trigger_type.value !== 'time';
  }

  /** The trigger needs its interval: time or hybrid a time interval, usage or hybrid a usage interval. */
  protected valid(): boolean {
    this.revision();
    const value = this.form.getRawValue();
    const timeOk = !this.usesTime() || (value.time_interval ?? 0) > 0;
    const usageOk = !this.usesUsage() || (value.usage_interval ?? 0) > 0;
    return this.form.valid && timeOk && usageOk;
  }

  protected addTask(): void {
    this.tasks.push(taskGroup(this.fb));
  }

  protected removeTask(index: number): void {
    this.tasks.removeAt(index);
  }

  protected moveTask(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.tasks.length) {
      return;
    }
    const control = this.tasks.at(index);
    this.tasks.removeAt(index);
    this.tasks.insert(target, control);
  }

  protected addPart(): void {
    this.parts.push(partGroup(this.fb));
  }

  protected removePart(index: number): void {
    this.parts.removeAt(index);
  }

  private reset(plan: CmmsPlan | null): void {
    this.error.set(null);
    this.tasks.clear();
    this.parts.clear();
    for (const task of plan?.tasks ?? []) {
      const group = taskGroup(this.fb);
      group.patchValue({
        title: task.title,
        description: task.description ?? '',
        task_type: task.task_type,
        unit: task.unit ?? '',
        min_value: task.min_value,
        max_value: task.max_value,
        is_required: task.is_required,
      });
      this.tasks.push(group);
    }
    for (const part of plan?.parts ?? []) {
      const group = partGroup(this.fb);
      group.patchValue({ product_id: part.product_id, quantity: part.quantity });
      this.parts.push(group);
    }
    this.form.patchValue({
      code: plan?.code ?? '',
      name: plan?.name ?? '',
      asset_id: plan?.asset_id ?? '',
      priority: plan?.priority ?? 'normal',
      trigger_type: plan?.trigger_type ?? 'time',
      time_interval: plan?.time_interval ?? 1,
      time_unit: plan?.time_unit ?? 'months',
      usage_interval: plan?.usage_interval ?? null,
      advance_notice_days: plan?.advance_notice_days ?? 7,
      tolerance_days: plan?.tolerance_days ?? 3,
      estimated_duration_minutes: plan?.estimated_duration_minutes ?? null,
      required_skills: plan?.required_skills ?? [],
      safety_instructions: plan?.safety_instructions ?? '',
      loto_procedure: plan?.loto_procedure ?? '',
      description: plan?.description ?? '',
      is_active: plan?.is_active ?? true,
    });
  }

  protected payload(): CmmsPlanPayload {
    const value = this.form.getRawValue();
    const blank = (text: string): string | null => (text.trim() === '' ? null : text.trim());
    const time = value.trigger_type !== 'usage';
    const usage = value.trigger_type !== 'time';

    return {
      code: value.code.trim(),
      name: value.name.trim(),
      asset_id: value.asset_id,
      priority: value.priority,
      trigger_type: value.trigger_type,
      time_interval: time ? value.time_interval : null,
      time_unit: time ? value.time_unit : null,
      usage_interval: usage ? value.usage_interval : null,
      advance_notice_days: value.advance_notice_days,
      tolerance_days: value.tolerance_days,
      estimated_duration_minutes: value.estimated_duration_minutes,
      required_skills: value.required_skills,
      safety_instructions: blank(value.safety_instructions),
      loto_procedure: blank(value.loto_procedure),
      description: blank(value.description),
      is_active: value.is_active,
      tasks: value.tasks.map((task, index) => ({
        sequence: index + 1,
        title: task.title.trim(),
        description: blank(task.description),
        task_type: task.task_type,
        unit: task.task_type === 'measurement' ? blank(task.unit) : null,
        min_value: task.task_type === 'measurement' ? task.min_value : null,
        max_value: task.task_type === 'measurement' ? task.max_value : null,
        is_required: task.is_required,
      })),
      parts: value.parts.map((part) => ({ product_id: part.product_id, quantity: part.quantity })),
    };
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    const outcome = await this.store.save(this.payload(), this.plan()?.id ?? null);
    this.busy.set(false);

    if (!outcome.ok || outcome.value === null) {
      this.error.set(outcome.problem?.detail ?? 'CMMS.UI.save_error');
      return;
    }

    this.visible.set(false);
    this.saved.emit(outcome.value);
  }
}
