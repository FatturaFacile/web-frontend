import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { map, startWith } from 'rxjs';
import {
  DOCK_DIRECTIONS,
  DOCK_DRIVER_LANGUAGES,
  DOCK_EQUIPMENT,
  DOCK_REFERENCE_TYPES,
  DockAppointment,
  DockAppointmentPayload,
  DockAvailability,
  DockDirection,
  DockDriverLanguage,
  DockEquipment,
  DockReferenceType,
  DockSlotEstimate,
  DockWarehouseRef,
  LoadingDock,
} from '@core';
import { AdrLoadPanelComponent, TranslatePipe } from '@shared';
import { DockSchedulerStore } from './dock-scheduling.stores';
import {
  absoluteBookingUrl,
  copyText,
  DockProblem,
  estimateParts,
  isoDate,
  normalizePlate,
  parseIsoDate,
  timeOf,
} from './dock-scheduling.util';

interface PickedSlot {
  dockId: string;
  dockCode: string;
  start: string;
}

/**
 * Quick-create drawer of the scheduler (and the reschedule drawer when an appointment is given): cargo, carrier and driver data, the live
 * duration estimate from the rules of the dock, the availability picker and, once saved, the link the carrier opens to book or confirm.
 */
@Component({
  selector: 'app-dock-appointment-drawer',
  imports: [
    AdrLoadPanelComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './dock-scheduling.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="560"
      [nzVisible]="open()"
      [nzTitle]="
        (appointment()
          ? 'DOCK_SCHEDULING.UI.reschedule_title'
          : 'DOCK_SCHEDULING.UI.new_appointment'
        ) | translate
      "
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (appointment(); as current) {
          @if (current.adr?.has_dangerous_goods) {
            <app-adr-load-panel class="feedback" data-test="drawer-adr" [assessment]="current.adr" />
          }
        }
        @if (error(); as problem) {
          <nz-alert
            class="feedback"
            data-test="drawer-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('DOCK_SCHEDULING.UI.save_error' | translate)"
          ></nz-alert>
        }

        @if (created(); as done) {
          <nz-alert
            class="feedback"
            data-test="created"
            nzType="success"
            nzShowIcon
            [nzMessage]="
              'DOCK_SCHEDULING.UI.created' | translate: { reference: done.booking_reference }
            "
          ></nz-alert>
          @if (linkUrl(); as url) {
            <div class="field wide">
              <span>{{ 'DOCK_SCHEDULING.UI.booking_link' | translate }}</span>
              <div class="link-box">
                <input nz-input readonly data-test="link-url" [value]="url" />
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  data-test="copy-link"
                  (click)="copyLink()"
                >
                  {{ 'DOCK_SCHEDULING.UI.copy_link' | translate }}
                </button>
              </div>
              <p class="hint">{{ 'DOCK_SCHEDULING.UI.booking_link_hint' | translate }}</p>
            </div>
          }
          <button nz-button type="button" data-test="done" (click)="close()">
            {{ 'DOCK_SCHEDULING.UI.close' | translate }}
          </button>
        } @else {
          <form class="form-grid" [formGroup]="form" data-test="appointment-form">
            @if (!appointment()) {
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.reference_type' | translate }}</span>
                <nz-select formControlName="reference_type" data-test="reference-type">
                  @for (value of referenceTypes; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'DOCK_SCHEDULING.UI.REFERENCE_TYPE.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.reference_number' | translate }}</span>
                <input nz-input formControlName="reference_number" data-test="reference-number" />
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.direction' | translate }}</span>
                <nz-select formControlName="direction">
                  @for (value of directions; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'DOCK_SCHEDULING.UI.DIRECTION.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.warehouse' | translate }}</span>
                <nz-select formControlName="warehouse_id" data-test="warehouse">
                  @for (warehouse of warehouses(); track warehouse.id) {
                    <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.name"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.pallet_count' | translate }}</span>
                <nz-input-number
                  formControlName="pallet_count"
                  data-test="pallets"
                  [nzMin]="0"
                  [nzMax]="999"
                ></nz-input-number>
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.parcel_count' | translate }}</span>
                <nz-input-number
                  formControlName="parcel_count"
                  data-test="parcels"
                  [nzMin]="0"
                  [nzMax]="9999"
                ></nz-input-number>
              </label>
              <div class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.requirements' | translate }}</span>
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-checkbox formControlName="requires_cold_chain" data-test="cold-chain">
                  {{ 'DOCK_SCHEDULING.UI.requires_cold_chain' | translate }}
                </label>
              </div>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.equipment_needed' | translate }}</span>
                <nz-select nzMode="multiple" formControlName="special_equipment_needed">
                  @for (value of equipment; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'DOCK_SCHEDULING.UI.EQUIPMENT.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field wide">
                <span>{{ 'DOCK_SCHEDULING.UI.cargo_notes' | translate }}</span>
                <textarea nz-input rows="2" formControlName="cargo_notes"></textarea>
              </label>
            }

            <div class="estimate-box wide" data-test="estimate">
              <span>{{ 'DOCK_SCHEDULING.UI.estimated_duration' | translate }}</span>
              <div class="estimate-minutes" data-test="estimate-minutes">
                {{ 'DOCK_SCHEDULING.UI.minutes_value' | translate: { minutes: durationMinutes() } }}
              </div>
              <p class="hint" data-test="estimate-formula">
                {{
                  'DOCK_SCHEDULING.UI.estimate_formula'
                    | translate
                      : {
                          base: formula().base,
                          perPallet: formula().perPallet,
                          pallets: formula().pallets,
                        }
                }}
              </p>
            </div>

            <label class="field">
              <span>{{ 'DOCK_SCHEDULING.UI.dock' | translate }}</span>
              <nz-select nzAllowClear formControlName="loading_dock_id" data-test="dock">
                <nz-option
                  [nzValue]="''"
                  [nzLabel]="'DOCK_SCHEDULING.UI.any_dock' | translate"
                ></nz-option>
                @for (dock of docksOfWarehouse(); track dock.id) {
                  <nz-option
                    [nzValue]="dock.id"
                    [nzLabel]="dock.code + ' · ' + dock.name"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'DOCK_SCHEDULING.UI.date' | translate }}</span>
              <nz-date-picker
                formControlName="date"
                data-test="date"
                [nzAllowClear]="true"
              ></nz-date-picker>
            </label>

            <div class="field wide">
              <span>{{ 'DOCK_SCHEDULING.UI.available_slots' | translate }}</span>
              <nz-spin [nzSpinning]="loadingSlots()">
                <div class="slot-picker" data-test="slots">
                  @for (entry of availability()?.docks ?? []; track entry.dock.id) {
                    @if (entry.slots.length > 0) {
                      <span class="slot-dock">{{ entry.dock.code }} · {{ entry.dock.name }}</span>
                      @for (slot of entry.slots; track slot.start) {
                        <button
                          type="button"
                          class="slot"
                          data-test="slot"
                          [class.picked]="
                            picked()?.start === slot.start && picked()?.dockId === entry.dock.id
                          "
                          (click)="pick(entry.dock.id, entry.dock.code, slot.start)"
                        >
                          {{ time(slot.start) }}–{{ time(slot.end) }}
                        </button>
                      }
                    }
                  } @empty {
                    <span class="hint">{{ 'DOCK_SCHEDULING.UI.pick_date_hint' | translate }}</span>
                  }
                </div>
                @if (availability() && !hasSlots()) {
                  <p class="hint" data-test="no-slots">
                    {{ 'DOCK_SCHEDULING.UI.no_slots' | translate }}
                  </p>
                }
              </nz-spin>
              @if (picked(); as slot) {
                <nz-tag nzColor="blue" data-test="picked-slot">
                  {{ slot.dockCode }} · {{ time(slot.start) }}
                </nz-tag>
              }
            </div>

            @if (!appointment()) {
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.carrier' | translate }}</span>
                <input nz-input formControlName="carrier_company_name" />
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.tractor_plate' | translate }}</span>
                <input nz-input formControlName="tractor_plate" data-test="tractor-plate" />
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.trailer_plate' | translate }}</span>
                <input nz-input formControlName="trailer_plate" />
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.driver_name' | translate }}</span>
                <input nz-input formControlName="driver_name" />
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.driver_phone' | translate }}</span>
                <input nz-input type="tel" formControlName="driver_phone" />
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.driver_email' | translate }}</span>
                <input nz-input type="email" formControlName="driver_email" />
              </label>
              <label class="field">
                <span>{{ 'DOCK_SCHEDULING.UI.driver_language' | translate }}</span>
                <nz-select formControlName="driver_language">
                  @for (value of languages; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'DOCK_SCHEDULING.UI.LANGUAGE.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <div class="field wide">
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label nz-checkbox formControlName="send_link" data-test="send-link">
                  {{ 'DOCK_SCHEDULING.UI.send_link' | translate }}
                </label>
              </div>
            }
          </form>

          <div class="row-actions">
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="save"
              [disabled]="!canSubmit() || saving()"
              [nzLoading]="saving()"
              (click)="submit()"
            >
              {{
                (appointment()
                  ? 'DOCK_SCHEDULING.UI.reschedule'
                  : 'DOCK_SCHEDULING.UI.create_appointment'
                ) | translate
              }}
            </button>
            <button nz-button type="button" data-test="cancel" (click)="close()">
              {{ 'DOCK_SCHEDULING.UI.cancel' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class DockAppointmentDrawerComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly store = inject(DockSchedulerStore);
  private readonly destroyRef = inject(DestroyRef);

  readonly open = input(false);
  /** The appointment to move; `null` opens the quick-create form. */
  readonly appointment = input<DockAppointment | null>(null);
  readonly docks = input<readonly LoadingDock[]>([]);
  readonly warehouses = input<readonly DockWarehouseRef[]>([]);
  readonly initialDate = input<string>(isoDate(new Date()));
  readonly initialDockId = input<string | null>(null);

  readonly closed = output<void>();
  readonly saved = output<DockAppointment>();

  protected readonly referenceTypes = DOCK_REFERENCE_TYPES;
  protected readonly directions = DOCK_DIRECTIONS;
  protected readonly equipment = DOCK_EQUIPMENT;
  protected readonly languages = DOCK_DRIVER_LANGUAGES;

  protected readonly form = this.fb.group({
    reference_type: this.fb.control<DockReferenceType>('manual', Validators.required),
    reference_number: [''],
    direction: this.fb.control<DockDirection>('inbound'),
    warehouse_id: [''],
    loading_dock_id: [''],
    date: new FormControl<Date | null>(null),
    pallet_count: [1, [Validators.required, Validators.min(0)]],
    parcel_count: [0, Validators.min(0)],
    requires_cold_chain: [false],
    special_equipment_needed: this.fb.control<DockEquipment[]>([]),
    cargo_notes: [''],
    carrier_company_name: [''],
    tractor_plate: [''],
    trailer_plate: [''],
    driver_name: [''],
    driver_phone: [''],
    driver_email: [''],
    driver_language: this.fb.control<DockDriverLanguage>('it'),
    send_link: [true],
  });

  private readonly value = toSignal(
    this.form.valueChanges.pipe(
      startWith(null),
      map(() => this.form.getRawValue()),
    ),
    { initialValue: this.form.getRawValue() },
  );

  protected readonly estimate = signal<DockSlotEstimate | null>(null);
  protected readonly availability = signal<DockAvailability | null>(null);
  protected readonly loadingSlots = signal(false);
  protected readonly picked = signal<PickedSlot | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<DockProblem | null>(null);
  protected readonly created = signal<DockAppointment | null>(null);

  protected readonly selectedDock = computed(() => {
    const id = this.value().loading_dock_id;
    return id ? (this.docks().find((dock) => dock.id === id) ?? null) : null;
  });

  protected readonly docksOfWarehouse = computed(() => {
    const warehouseId = this.appointment()?.warehouse_id ?? this.value().warehouse_id;
    return this.docks().filter(
      (dock) => dock.is_active && (!warehouseId || dock.warehouse_id === warehouseId),
    );
  });

  /** Local formula from the rules of the dock (15 min + 2 min per pallet unless the dock says otherwise). */
  protected readonly parts = computed(() =>
    estimateParts(
      this.selectedDock()?.slot_calculation_rules ?? null,
      this.value().pallet_count ?? 0,
      this.value().parcel_count ?? 0,
    ),
  );

  protected readonly durationMinutes = computed(
    () => this.estimate()?.duration_minutes ?? this.parts().duration,
  );

  protected readonly formula = computed(() => {
    const rules = this.selectedDock()?.slot_calculation_rules;
    return {
      base: rules?.base_minutes ?? 15,
      perPallet: rules?.minutes_per_pallet ?? 2,
      pallets: this.value().pallet_count ?? 0,
    };
  });

  protected readonly hasSlots = computed(() =>
    (this.availability()?.docks ?? []).some((entry) => entry.slots.length > 0),
  );

  protected readonly linkUrl = computed(() => {
    const link = this.created()?.booking_link;
    return link ? absoluteBookingUrl(link.path) : null;
  });

  protected readonly canSubmit = computed(() => {
    if (this.appointment()) {
      return this.picked() !== null;
    }
    const value = this.value();
    const hasWarehouse = !!value.warehouse_id || this.selectedDock() !== null;
    return this.form.valid && hasWarehouse && (value.pallet_count ?? 0) >= 0;
  });

  private timer: ReturnType<typeof setTimeout> | null = null;
  private sequence = 0;

  constructor() {
    effect(() => {
      if (this.open()) {
        const appointment = this.appointment();
        const date = this.initialDate();
        const dockId = this.initialDockId();
        untracked(() => this.prepare(appointment, date, dockId));
      }
    });
    effect(() => {
      this.value();
      if (!this.open()) {
        return;
      }
      untracked(() => this.schedule(() => void this.refresh()));
    });
    this.destroyRef.onDestroy(() => {
      if (this.timer !== null) {
        clearTimeout(this.timer);
      }
    });
  }

  protected time(iso: string): string {
    return timeOf(iso);
  }

  protected pick(dockId: string, dockCode: string, start: string): void {
    this.picked.set({ dockId, dockCode, start });
  }

  protected close(): void {
    this.closed.emit();
  }

  protected async copyLink(): Promise<void> {
    const url = this.linkUrl();
    if (url !== null) {
      await copyText(url);
    }
  }

  protected async submit(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    const slot = this.picked();
    const existing = this.appointment();
    const outcome = existing
      ? await this.store.reschedule(existing.id, {
          loading_dock_id: slot?.dockId ?? null,
          scheduled_start_at: slot?.start ?? '',
        })
      : await this.store.create(this.payload(slot));
    this.saving.set(false);
    if (outcome.ok && outcome.value) {
      this.saved.emit(outcome.value);
      if (existing) {
        this.close();
      } else {
        this.created.set(outcome.value);
      }
    } else {
      this.error.set(outcome.problem);
    }
  }

  private payload(slot: PickedSlot | null): DockAppointmentPayload {
    const raw = this.form.getRawValue();
    const text = (value: string): string | null => (value.trim() === '' ? null : value.trim());
    const dockId = slot?.dockId ?? (raw.loading_dock_id || null);
    return {
      loading_dock_id: dockId,
      direction: raw.direction,
      scheduled_start_at: slot?.start ?? null,
      reference_type: raw.reference_type,
      reference_number: text(raw.reference_number),
      pallet_count: raw.pallet_count,
      parcel_count: raw.parcel_count,
      cargo_notes: text(raw.cargo_notes),
      requires_cold_chain: raw.requires_cold_chain,
      special_equipment_needed: raw.special_equipment_needed,
      carrier_company_name: text(raw.carrier_company_name),
      tractor_plate: text(normalizePlate(raw.tractor_plate)),
      trailer_plate: text(normalizePlate(raw.trailer_plate)),
      driver_name: text(raw.driver_name),
      driver_phone: text(raw.driver_phone),
      driver_email: text(raw.driver_email),
      driver_language: raw.driver_language,
      warehouse_id: dockId
        ? (this.selectedDock()?.warehouse_id ?? (raw.warehouse_id || null))
        : raw.warehouse_id || null,
      send_link: raw.send_link,
    };
  }

  private prepare(appointment: DockAppointment | null, date: string, dockId: string | null): void {
    this.error.set(null);
    this.created.set(null);
    this.picked.set(null);
    this.availability.set(null);
    this.estimate.set(null);
    const firstWarehouse = this.warehouses()[0]?.id ?? '';
    const dock = dockId ? this.docks().find((candidate) => candidate.id === dockId) : undefined;
    this.form.reset(
      {
        reference_type: appointment?.reference_type ?? 'manual',
        reference_number: appointment?.reference_number ?? '',
        direction: appointment?.direction ?? 'inbound',
        warehouse_id: appointment?.warehouse_id ?? dock?.warehouse_id ?? firstWarehouse,
        loading_dock_id: appointment?.loading_dock_id ?? dockId ?? '',
        pallet_count: appointment?.pallet_count ?? 1,
        parcel_count: appointment?.parcel_count ?? 0,
        requires_cold_chain: appointment?.requires_cold_chain ?? false,
        special_equipment_needed: appointment?.special_equipment_needed ?? [],
        cargo_notes: appointment?.cargo_notes ?? '',
        carrier_company_name: appointment?.carrier_company_name ?? '',
        tractor_plate: appointment?.tractor_plate ?? '',
        trailer_plate: appointment?.trailer_plate ?? '',
        driver_name: appointment?.driver_name ?? '',
        driver_phone: appointment?.driver_phone ?? '',
        driver_email: appointment?.driver_email ?? '',
        driver_language: appointment?.driver_language ?? 'it',
        send_link: true,
      },
      { emitEvent: false },
    );
    this.form.controls.date.setValue(parseIsoDate(appointment?.appointment_date ?? date));
  }

  private schedule(work: () => void): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(work, 300);
  }

  private async refresh(): Promise<void> {
    const value = this.form.getRawValue();
    const ticket = ++this.sequence;
    const dockId = value.loading_dock_id || undefined;
    const estimate = await this.store.estimate({
      loading_dock_id: dockId,
      pallet_count: value.pallet_count ?? 0,
      parcel_count: value.parcel_count ?? 0,
    });
    if (ticket !== this.sequence) {
      return;
    }
    this.estimate.set(estimate.ok ? estimate.value : null);
    if (!value.date) {
      this.availability.set(null);
      return;
    }
    this.loadingSlots.set(true);
    const existing = this.appointment();
    const availability = await this.store.availabilityFor({
      date: isoDate(value.date),
      loading_dock_id: dockId,
      warehouse_id: existing?.warehouse_id ?? (value.warehouse_id || undefined),
      pallet_count: value.pallet_count ?? 0,
      parcel_count: value.parcel_count ?? 0,
      requires_cold_chain: value.requires_cold_chain ? 1 : 0,
      equipment: value.special_equipment_needed,
      exclude_appointment_id: existing?.id,
    });
    if (ticket !== this.sequence) {
      return;
    }
    this.loadingSlots.set(false);
    this.availability.set(availability.ok ? availability.value : null);
    const current = this.picked();
    if (
      current &&
      !(availability.value?.docks ?? []).some((entry) =>
        entry.slots.some((slot) => slot.start === current.start),
      )
    ) {
      this.picked.set(null);
    }
  }
}
