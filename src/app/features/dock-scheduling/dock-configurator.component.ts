import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormsModule,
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
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { map, startWith } from 'rxjs';
import {
  DOCK_EQUIPMENT,
  DOCK_TYPES,
  DockEquipment,
  DockType,
  DockWeeklyHours,
  LoadingDock,
  LoadingDockPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { DockConfigStore, DockLookupsStore } from './dock-scheduling.stores';
import { DockSettingsFormComponent } from './dock-settings-form.component';
import {
  DEFAULT_SLOT_RULES,
  defaultDayHours,
  defaultWeeklyHours,
  DockProblem,
  estimateParts,
  slotRulesValid,
  WEEKDAY_KEYS,
  weeklyHoursValid,
} from './dock-scheduling.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/**
 * Loading dock configurator: the docks of each warehouse with their type, capacity and equipment, the opening hours of every weekday with the
 * breaks and the buffer between two trucks, and the rules that turn pallets and parcels into a slot length.
 */
@Component({
  selector: 'app-dock-configurator',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    DockSettingsFormComponent,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [DockConfigStore, DockLookupsStore],
  styleUrl: './dock-scheduling.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.DOCK_CONFIG' | translate"
      [subtitle]="'DOCK_SCHEDULING.UI.config_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-dock"
        (click)="openNew()"
      >
        {{ 'DOCK_SCHEDULING.UI.new_dock' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as problem) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="problem.detail ?? ('DOCK_SCHEDULING.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="docks-table"
        [nzData]="store.docks()"
        [nzFrontPagination]="false"
        [nzNoResult]="'DOCK_SCHEDULING.UI.no_docks' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'DOCK_SCHEDULING.UI.code' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.name' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.warehouse' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.dock_type' | translate }}</th>
            <th class="num">{{ 'DOCK_SCHEDULING.UI.hourly_capacity' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.equipment' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.status' | translate }}</th>
            <th>{{ 'DOCK_SCHEDULING.UI.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (dock of store.docks(); track dock.id) {
            <tr>
              <td>{{ dock.code }}</td>
              <td>{{ dock.name }}</td>
              <td>{{ dock.warehouse_name ?? '' }}</td>
              <td>{{ 'DOCK_SCHEDULING.UI.DOCK_TYPE.' + dock.dock_type | translate }}</td>
              <td class="num">{{ dock.hourly_capacity_pallets ?? '' }}</td>
              <td>
                @for (item of dock.required_equipment; track item) {
                  <nz-tag>{{ 'DOCK_SCHEDULING.UI.EQUIPMENT.' + item | translate }}</nz-tag>
                }
              </td>
              <td>
                <nz-tag [nzColor]="dock.is_active ? 'green' : 'default'">
                  {{
                    (dock.is_active ? 'DOCK_SCHEDULING.UI.active' : 'DOCK_SCHEDULING.UI.inactive')
                      | translate
                  }}
                </nz-tag>
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="edit"
                  (click)="openEdit(dock)"
                >
                  {{ 'DOCK_SCHEDULING.UI.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  data-test="delete"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'DOCK_SCHEDULING.UI.delete_confirm' | translate"
                  (nzOnConfirm)="remove(dock)"
                >
                  {{ 'DOCK_SCHEDULING.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-dock-settings-form />

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="760"
      [nzVisible]="open()"
      [nzTitle]="
        (editingId() ? 'DOCK_SCHEDULING.UI.edit_dock' : 'DOCK_SCHEDULING.UI.new_dock') | translate
      "
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (modalError(); as problem) {
          <nz-alert
            class="feedback"
            data-test="form-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('DOCK_SCHEDULING.UI.save_error' | translate)"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="form" data-test="dock-form">
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.warehouse' | translate }}</span>
            <nz-select formControlName="warehouse_id" data-test="dock-warehouse">
              @for (warehouse of lookups.warehouses(); track warehouse.id) {
                <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.code' | translate }}</span>
            <input nz-input formControlName="code" maxlength="20" data-test="dock-code" />
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.name' | translate }}</span>
            <input nz-input formControlName="name" data-test="dock-name" />
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.dock_type' | translate }}</span>
            <nz-select formControlName="dock_type" data-test="dock-type">
              @for (value of dockTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'DOCK_SCHEDULING.UI.DOCK_TYPE.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.hourly_capacity' | translate }}</span>
            <nz-input-number
              formControlName="hourly_capacity_pallets"
              [nzMin]="0"
              [nzMax]="9999"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.max_vehicle_length' | translate }}</span>
            <nz-input-number
              formControlName="max_vehicle_length_m"
              [nzMin]="0"
              [nzMax]="40"
              [nzStep]="0.5"
            ></nz-input-number>
          </label>
          <label class="field wide">
            <span>{{ 'DOCK_SCHEDULING.UI.equipment' | translate }}</span>
            <nz-select
              nzMode="multiple"
              formControlName="required_equipment"
              data-test="dock-equipment"
            >
              @for (value of equipmentValues; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'DOCK_SCHEDULING.UI.EQUIPMENT.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <div class="field">
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-checkbox formControlName="is_active">{{
              'DOCK_SCHEDULING.UI.active' | translate
            }}</label>
          </div>
        </form>

        <h4>{{ 'DOCK_SCHEDULING.UI.operating_hours' | translate }}</h4>
        <table class="hours-table" data-test="hours">
          <thead>
            <tr>
              <th>{{ 'DOCK_SCHEDULING.UI.weekday' | translate }}</th>
              <th>{{ 'DOCK_SCHEDULING.UI.open' | translate }}</th>
              <th>{{ 'DOCK_SCHEDULING.UI.opens_at' | translate }}</th>
              <th>{{ 'DOCK_SCHEDULING.UI.closes_at' | translate }}</th>
              <th>{{ 'DOCK_SCHEDULING.UI.breaks' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (key of weekdays; track key) {
              <tr>
                <td>{{ 'DOCK_SCHEDULING.UI.WEEKDAY.' + key | translate }}</td>
                <td>
                  <nz-switch
                    nzSize="small"
                    data-test="day-open"
                    [ngModel]="weekly()[key] !== null"
                    [attr.aria-label]="'DOCK_SCHEDULING.UI.WEEKDAY.' + key | translate"
                    (ngModelChange)="toggleDay(key, $event)"
                  ></nz-switch>
                </td>
                @if (weekly()[key]; as day) {
                  <td>
                    <input
                      nz-input
                      type="time"
                      [attr.aria-label]="'DOCK_SCHEDULING.UI.opens_at' | translate"
                      [value]="day.open"
                      (change)="setTime(key, 'open', $event)"
                    />
                  </td>
                  <td>
                    <input
                      nz-input
                      type="time"
                      [attr.aria-label]="'DOCK_SCHEDULING.UI.closes_at' | translate"
                      [value]="day.close"
                      (change)="setTime(key, 'close', $event)"
                    />
                  </td>
                  <td>
                    @for (pause of day.breaks; track $index) {
                      <div class="break-row">
                        <input
                          nz-input
                          type="time"
                          [attr.aria-label]="'DOCK_SCHEDULING.UI.break_start' | translate"
                          [value]="pause.start"
                          (change)="setBreak(key, $index, 'start', $event)"
                        />
                        <input
                          nz-input
                          type="time"
                          [attr.aria-label]="'DOCK_SCHEDULING.UI.break_end' | translate"
                          [value]="pause.end"
                          (change)="setBreak(key, $index, 'end', $event)"
                        />
                        <button
                          nz-button
                          nzSize="small"
                          nzDanger
                          type="button"
                          (click)="removeBreak(key, $index)"
                        >
                          {{ 'DOCK_SCHEDULING.UI.remove' | translate }}
                        </button>
                      </div>
                    }
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="add-break"
                      (click)="addBreak(key)"
                    >
                      {{ 'DOCK_SCHEDULING.UI.add_break' | translate }}
                    </button>
                  </td>
                } @else {
                  <td colspan="3" class="hint">{{ 'DOCK_SCHEDULING.UI.closed' | translate }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
        @if (!hoursValid()) {
          <p class="error-text" data-test="hours-error">
            {{ 'DOCK_SCHEDULING.UI.hours_invalid' | translate }}
          </p>
        }

        <form class="form-grid" [formGroup]="form">
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.buffer_minutes' | translate }}</span>
            <nz-input-number
              formControlName="buffer_minutes"
              [nzMin]="0"
              [nzMax]="240"
            ></nz-input-number>
          </label>
        </form>

        <h4>{{ 'DOCK_SCHEDULING.UI.slot_rules' | translate }}</h4>
        <form class="form-grid" [formGroup]="form" data-test="rules">
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.base_minutes' | translate }}</span>
            <nz-input-number
              formControlName="base_minutes"
              [nzMin]="0"
              [nzMax]="480"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.minutes_per_pallet' | translate }}</span>
            <nz-input-number
              formControlName="minutes_per_pallet"
              [nzMin]="0"
              [nzMax]="60"
              [nzStep]="0.5"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.minutes_per_parcel' | translate }}</span>
            <nz-input-number
              formControlName="minutes_per_parcel"
              [nzMin]="0"
              [nzMax]="30"
              [nzStep]="0.1"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.min_slot_minutes' | translate }}</span>
            <nz-input-number
              formControlName="min_slot_minutes"
              [nzMin]="1"
              [nzMax]="480"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.max_slot_minutes' | translate }}</span>
            <nz-input-number
              formControlName="max_slot_minutes"
              [nzMin]="1"
              [nzMax]="1440"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'DOCK_SCHEDULING.UI.grid_minutes' | translate }}</span>
            <nz-input-number
              formControlName="grid_minutes"
              [nzMin]="1"
              [nzMax]="120"
            ></nz-input-number>
          </label>
        </form>
        <p class="hint" data-test="rules-preview">
          {{
            'DOCK_SCHEDULING.UI.rules_preview'
              | translate: { pallets: previewPallets, minutes: preview().duration }
          }}
        </p>
        @if (!rulesValid()) {
          <p class="error-text" data-test="rules-error">
            {{ 'DOCK_SCHEDULING.UI.rules_invalid' | translate }}
          </p>
        }

        <div class="row-actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="save-dock"
            [disabled]="!canSave() || saving()"
            [nzLoading]="saving()"
            (click)="save()"
          >
            {{ 'DOCK_SCHEDULING.UI.save' | translate }}
          </button>
          <button nz-button type="button" (click)="close()">
            {{ 'DOCK_SCHEDULING.UI.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class DockConfiguratorComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly store = inject(DockConfigStore);
  protected readonly lookups = inject(DockLookupsStore);

  protected readonly dockTypes = DOCK_TYPES;
  protected readonly equipmentValues = DOCK_EQUIPMENT;
  protected readonly weekdays = WEEKDAY_KEYS;
  protected readonly previewPallets = 10;

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly modalError = signal<DockProblem | null>(null);
  protected readonly open = signal(false);
  protected readonly saving = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly weekly = signal<DockWeeklyHours>(defaultWeeklyHours());

  protected readonly form = this.fb.group({
    warehouse_id: ['', Validators.required],
    code: ['', [Validators.required, Validators.maxLength(20)]],
    name: ['', Validators.required],
    dock_type: this.fb.control<DockType>('hydraulic_ramp', Validators.required),
    hourly_capacity_pallets: this.fb.control<number | null>(null),
    max_vehicle_length_m: this.fb.control<number | null>(null),
    required_equipment: this.fb.control<DockEquipment[]>([]),
    is_active: [true],
    buffer_minutes: [10, [Validators.required, Validators.min(0)]],
    base_minutes: [DEFAULT_SLOT_RULES.base_minutes, Validators.required],
    minutes_per_pallet: [DEFAULT_SLOT_RULES.minutes_per_pallet, Validators.required],
    minutes_per_parcel: [DEFAULT_SLOT_RULES.minutes_per_parcel, Validators.required],
    min_slot_minutes: [DEFAULT_SLOT_RULES.min_slot_minutes, Validators.required],
    max_slot_minutes: [DEFAULT_SLOT_RULES.max_slot_minutes, Validators.required],
    grid_minutes: [DEFAULT_SLOT_RULES.grid_minutes, Validators.required],
  });

  private readonly value = toSignal(
    this.form.valueChanges.pipe(
      startWith(null),
      map(() => this.form.getRawValue()),
    ),
    { initialValue: this.form.getRawValue() },
  );

  protected readonly rules = computed(() => {
    const value = this.value();
    return {
      base_minutes: value.base_minutes ?? 0,
      minutes_per_pallet: value.minutes_per_pallet ?? 0,
      minutes_per_parcel: value.minutes_per_parcel ?? 0,
      min_slot_minutes: value.min_slot_minutes ?? 0,
      max_slot_minutes: value.max_slot_minutes ?? 0,
      grid_minutes: value.grid_minutes ?? 15,
    };
  });
  protected readonly preview = computed(() => estimateParts(this.rules(), this.previewPallets, 0));
  protected readonly rulesValid = computed(() => slotRulesValid(this.rules()));
  protected readonly hoursValid = computed(() => weeklyHoursValid(this.weekly()));
  protected readonly canSave = computed(
    () => this.value() !== null && this.form.valid && this.rulesValid() && this.hoursValid(),
  );

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.load();
  }

  protected openNew(): void {
    this.editingId.set(null);
    this.modalError.set(null);
    this.weekly.set(defaultWeeklyHours());
    this.form.reset({
      warehouse_id: this.lookups.warehouses()[0]?.id ?? '',
      dock_type: 'hydraulic_ramp',
      is_active: true,
      buffer_minutes: 10,
      ...DEFAULT_SLOT_RULES,
    });
    this.open.set(true);
  }

  protected openEdit(dock: LoadingDock): void {
    this.editingId.set(dock.id);
    this.modalError.set(null);
    this.weekly.set(structuredClone(dock.operating_hours.weekly));
    this.form.reset({
      warehouse_id: dock.warehouse_id,
      code: dock.code,
      name: dock.name,
      dock_type: dock.dock_type,
      hourly_capacity_pallets: dock.hourly_capacity_pallets,
      max_vehicle_length_m: dock.max_vehicle_length_m,
      required_equipment: dock.required_equipment,
      is_active: dock.is_active,
      buffer_minutes: dock.operating_hours.buffer_minutes,
      ...dock.slot_calculation_rules,
    });
    this.open.set(true);
  }

  protected close(): void {
    this.open.set(false);
  }

  protected toggleDay(key: string, open: boolean): void {
    this.weekly.update((weekly) => ({ ...weekly, [key]: open ? defaultDayHours() : null }));
  }

  protected setTime(key: string, field: 'open' | 'close', event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.weekly.update((weekly) => {
      const day = weekly[key];
      return day ? { ...weekly, [key]: { ...day, [field]: text } } : weekly;
    });
  }

  protected addBreak(key: string): void {
    this.weekly.update((weekly) => {
      const day = weekly[key];
      return day
        ? {
            ...weekly,
            [key]: { ...day, breaks: [...day.breaks, { start: '12:00', end: '12:30' }] },
          }
        : weekly;
    });
  }

  protected removeBreak(key: string, index: number): void {
    this.weekly.update((weekly) => {
      const day = weekly[key];
      return day
        ? {
            ...weekly,
            [key]: { ...day, breaks: day.breaks.filter((_, position) => position !== index) },
          }
        : weekly;
    });
  }

  protected setBreak(key: string, index: number, field: 'start' | 'end', event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.weekly.update((weekly) => {
      const day = weekly[key];
      return day
        ? {
            ...weekly,
            [key]: {
              ...day,
              breaks: day.breaks.map((pause, position) =>
                position === index ? { ...pause, [field]: text } : pause,
              ),
            },
          }
        : weekly;
    });
  }

  protected async save(): Promise<void> {
    const raw = this.form.getRawValue();
    const payload: LoadingDockPayload = {
      warehouse_id: raw.warehouse_id,
      code: raw.code.trim(),
      name: raw.name.trim(),
      dock_type: raw.dock_type,
      hourly_capacity_pallets: raw.hourly_capacity_pallets,
      max_vehicle_length_m: raw.max_vehicle_length_m,
      required_equipment: raw.required_equipment,
      operating_hours: { weekly: this.weekly(), buffer_minutes: raw.buffer_minutes },
      slot_calculation_rules: this.rules(),
      is_active: raw.is_active,
    };
    this.saving.set(true);
    this.modalError.set(null);
    const outcome = await this.store.save(payload, this.editingId());
    this.saving.set(false);
    if (outcome.ok) {
      this.open.set(false);
      this.feedback.set({ type: 'success', key: 'DOCK_SCHEDULING.UI.saved', text: null });
    } else {
      this.modalError.set(outcome.problem);
    }
  }

  protected async remove(dock: LoadingDock): Promise<void> {
    const outcome = await this.store.remove(dock.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'DOCK_SCHEDULING.UI.deleted', text: null }
        : {
            type: 'error',
            key: 'DOCK_SCHEDULING.UI.save_error',
            text: outcome.problem?.detail ?? null,
          },
    );
  }
}
