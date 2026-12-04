import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { RTI_COUNTERPARTY_TYPES, RTI_UNIT_STATUSES, RtiTimeline, RtiUnit } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RtiTypeSelectComponent, RtiWarehouseSelectComponent } from './rti-selects.component';
import { RtiUnitsStore } from './rti.stores';
import { activeFilters, isoDate, RtiProblem, unitStatusColor } from './rti.util';

/** Registry of the serialized units: search by serial / QR / RFID, filters, batch generator and the asset timeline drawer. */
@Component({
  selector: 'app-rti-units',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    NzTimelineModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RtiTypeSelectComponent,
    RtiWarehouseSelectComponent,
    TranslatePipe,
  ],
  providers: [RtiUnitsStore],
  styleUrl: './rti.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.RTI_UNITS' | translate"
      [subtitle]="'RTI.UI.units_hint' | translate"
    >
      <button
        nz-button
        type="button"
        header-actions
        data-test="generate-open"
        (click)="generateOpen.set(true)"
      >
        {{ 'RTI.UI.generate_batch' | translate }}
      </button>
      <button
        nz-button
        type="button"
        header-actions
        nzType="primary"
        data-test="unit-new"
        (click)="openUnit(null)"
      >
        {{ 'RTI.UI.new_unit' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="message.type"
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('RTI.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar" data-test="filters">
      <label class="field grow">
        <span>{{ 'RTI.UI.search_codes' | translate }}</span>
        <input
          nz-input
          data-test="unit-search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keyup.enter)="apply()"
        />
      </label>
      <div class="field">
        <span>{{ 'RTI.UI.col_type' | translate }}</span>
        <app-rti-type-select
          testId="filter-type"
          [value]="typeId()"
          (valueChange)="typeId.set($event); apply()"
        />
      </div>
      <label class="field">
        <span>{{ 'RTI.UI.col_status' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="filter-status"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); apply()"
        >
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'RTI.V.UNIT_STATUS.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'RTI.UI.col_holder' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="filter-holder"
          [ngModel]="holderType()"
          (ngModelChange)="holderType.set($event ?? null); apply()"
        >
          @for (value of holderTypes; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'RTI.V.HOLDER.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
      <label
        nz-checkbox
        data-test="filter-adr"
        [ngModel]="adrExpired()"
        (ngModelChange)="adrExpired.set($event); apply()"
        >{{ 'RTI.UI.filter_adr_expired' | translate }}</label
      >
      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
      <label
        nz-checkbox
        data-test="filter-sanitation"
        [ngModel]="sanitationDue()"
        (ngModelChange)="sanitationDue.set($event); apply()"
        >{{ 'RTI.UI.filter_sanitation_due' | translate }}</label
      >
      <button nz-button type="button" data-test="apply" (click)="apply()">
        {{ 'RTI.UI.apply' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="units-table"
        nzFrontPagination="false"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        (nzPageIndexChange)="page($event)"
      >
        <thead>
          <tr>
            <th>{{ 'RTI.UI.col_serial' | translate }}</th>
            <th>{{ 'RTI.UI.col_type' | translate }}</th>
            <th>{{ 'RTI.UI.col_status' | translate }}</th>
            <th>{{ 'RTI.UI.col_holder' | translate }}</th>
            <th class="num">{{ 'RTI.UI.col_cycles' | translate }}</th>
            <th>{{ 'RTI.UI.col_adr_expiry' | translate }}</th>
            <th>{{ 'RTI.UI.col_last_sanitized' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (unit of store.items(); track unit.id) {
            <tr [attr.data-test]="'unit-row-' + unit.serial_number">
              <td>
                {{ unit.serial_number }}
                @if (unit.rfid_epc) {
                  <div class="hint">RFID {{ unit.rfid_epc }}</div>
                }
              </td>
              <td>{{ unit.type?.code }}</td>
              <td>
                <nz-tag [nzColor]="color(unit)">{{
                  'RTI.V.UNIT_STATUS.' + unit.status | translate
                }}</nz-tag>
              </td>
              <td>
                {{ 'RTI.V.HOLDER.' + unit.current_holder_type | translate }}
                @if (unit.current_holder_id) {
                  <span class="hint">{{ unit.current_holder_id.slice(0, 8) }}</span>
                }
              </td>
              <td class="num">
                {{ unit.cycles_since_last_sanitation }} / {{ unit.total_cycles_count }}
              </td>
              <td [class.overdue]="unit.inspection_expired">
                {{ unit.next_inspection_due_at ?? '—' }}
              </td>
              <td>{{ unit.last_sanitized_at ? unit.last_sanitized_at.slice(0, 10) : '—' }}</td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [attr.data-test]="'timeline-' + unit.serial_number"
                  (click)="showTimeline(unit)"
                >
                  {{ 'RTI.UI.timeline' | translate }}
                </button>
                <button nz-button nzSize="small" type="button" (click)="openUnit(unit)">
                  {{ 'RTI.UI.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'RTI.UI.confirm_delete' | translate"
                  (nzOnConfirm)="remove(unit)"
                >
                  {{ 'RTI.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="unitOpen()"
      [nzTitle]="(editing() ? 'RTI.UI.edit_unit' : 'RTI.UI.new_unit') | translate"
      [nzOkText]="'RTI.UI.save' | translate"
      [nzCancelText]="'RTI.UI.cancel' | translate"
      [nzOkDisabled]="unitForm.invalid"
      [nzOkLoading]="saving()"
      (nzOnOk)="saveUnit()"
      (nzOnCancel)="unitOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalProblem(); as problem) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="unitForm" data-test="unit-form">
          @if (!editing()) {
            <div class="field wide">
              <span>{{ 'RTI.UI.col_type' | translate }}</span>
              <app-rti-type-select
                testId="unit-type"
                trackingMode="serialized"
                [value]="unitForm.controls.rti_container_type_id.value"
                (valueChange)="unitForm.controls.rti_container_type_id.setValue($event ?? '')"
              />
            </div>
          }
          <label class="field">
            <span>{{ 'RTI.UI.col_serial' | translate }}</span>
            <input nz-input formControlName="serial_number" data-test="unit-serial" />
          </label>
          <label class="field">
            <span>QR</span>
            <input nz-input formControlName="qr_code" data-test="unit-qr" />
          </label>
          <label class="field">
            <span>RFID EPC</span>
            <input nz-input formControlName="rfid_epc" data-test="unit-rfid" />
          </label>
          <div class="field">
            <span>{{ 'RTI.UI.warehouse' | translate }}</span>
            <app-rti-warehouse-select
              testId="unit-warehouse"
              [value]="unitForm.controls.warehouse_id.value"
              (valueChange)="unitForm.controls.warehouse_id.setValue($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'RTI.UI.last_inspection' | translate }}</span>
            <nz-date-picker formControlName="last_inspection_at"></nz-date-picker>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.next_inspection' | translate }}</span>
            <nz-date-picker formControlName="next_inspection_due_at"></nz-date-picker>
          </label>
          <label class="field wide">
            <span>{{ 'RTI.UI.notes' | translate }}</span>
            <input nz-input formControlName="notes" />
          </label>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="generateOpen()"
      [nzTitle]="'RTI.UI.generate_batch' | translate"
      [nzOkText]="'RTI.UI.generate' | translate"
      [nzCancelText]="'RTI.UI.cancel' | translate"
      [nzOkDisabled]="generateForm.invalid"
      [nzOkLoading]="saving()"
      (nzOnOk)="generate()"
      (nzOnCancel)="generateOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalProblem(); as problem) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="generateForm" data-test="generate-form">
          <div class="field wide">
            <span>{{ 'RTI.UI.col_type' | translate }}</span>
            <app-rti-type-select
              testId="generate-type"
              trackingMode="serialized"
              [value]="generateForm.controls.rti_container_type_id.value"
              (valueChange)="generateForm.controls.rti_container_type_id.setValue($event ?? '')"
            />
          </div>
          <label class="field">
            <span>{{ 'RTI.UI.prefix' | translate }}</span>
            <input nz-input formControlName="prefix" data-test="generate-prefix" />
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.start_at' | translate }}</span>
            <nz-input-number formControlName="start" [nzMin]="0"></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.count' | translate }}</span>
            <nz-input-number
              formControlName="count"
              [nzMin]="1"
              [nzMax]="500"
              data-test="generate-count"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.padding' | translate }}</span>
            <nz-input-number formControlName="padding" [nzMin]="1" [nzMax]="10"></nz-input-number>
          </label>
          <div class="field">
            <span>{{ 'RTI.UI.warehouse' | translate }}</span>
            <app-rti-warehouse-select
              testId="generate-warehouse"
              [value]="generateForm.controls.warehouse_id.value"
              (valueChange)="generateForm.controls.warehouse_id.setValue($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'RTI.UI.next_inspection' | translate }}</span>
            <nz-date-picker formControlName="next_inspection_due_at"></nz-date-picker>
          </label>
        </form>
      </ng-container>
    </nz-modal>

    <nz-drawer
      [nzVisible]="timeline() !== null"
      nzWidth="560"
      [nzTitle]="'RTI.UI.timeline_title' | translate: { serial: timelineSerial() }"
      (nzOnClose)="timeline.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (timeline(); as data) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1" data-test="timeline-unit">
            <nz-descriptions-item [nzTitle]="'RTI.UI.col_status' | translate">
              <nz-tag [nzColor]="color(data.unit)">{{
                'RTI.V.UNIT_STATUS.' + data.unit.status | translate
              }}</nz-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RTI.UI.col_type' | translate">{{
              data.unit.type?.name
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RTI.UI.last_load' | translate">
              {{ data.unit.last_contained_hazard_class ?? '—' }}
              @if (data.unit.allergen_flags?.length) {
                <span> · {{ data.unit.allergen_flags?.join(', ') }}</span>
              }
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RTI.UI.col_adr_expiry' | translate">{{
              data.unit.next_inspection_due_at ?? '—'
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RTI.UI.col_cycles' | translate"
              >{{ data.unit.cycles_since_last_sanitation }} /
              {{ data.unit.total_cycles_count }}</nz-descriptions-item
            >
          </nz-descriptions>

          @if (data.demurrage; as demurrage) {
            <h4 class="section-title">{{ 'RTI.UI.demurrage_state' | translate }}</h4>
            <div data-test="timeline-demurrage">
              @if (demurrage.since) {
                <p>
                  {{
                    'RTI.UI.demurrage_text'
                      | translate
                        : {
                            since: demurrage.since,
                            held: demurrage.days_held ?? 0,
                            free: (demurrage.free_days ?? 0) + (demurrage.grace_days ?? 0),
                          }
                  }}
                </p>
                <p [class.overdue]="(demurrage.days_remaining ?? 0) < 0">
                  {{
                    (demurrage.days_remaining ?? 0) >= 0
                      ? ('RTI.UI.days_left' | translate: { count: demurrage.days_remaining ?? 0 })
                      : ('RTI.UI.days_overdue' | translate: { count: demurrage.overdue_days ?? 0 })
                  }}
                  · {{ demurrage.accrued | number: '1.2-2' }} {{ demurrage.currency }}
                </p>
              } @else {
                <p>
                  {{
                    'RTI.UI.unbilled_allocations'
                      | translate: { count: demurrage.unbilled_allocations ?? 0 }
                  }}
                </p>
              }
            </div>
          }

          <h4 class="section-title">{{ 'RTI.UI.history' | translate }}</h4>
          <nz-timeline data-test="timeline-events">
            @for (event of data.events; track event.id) {
              <nz-timeline-item
                [nzColor]="
                  event.kind === 'cycle'
                    ? event.status === 'failed_quarantined'
                      ? 'red'
                      : 'green'
                    : 'blue'
                "
              >
                <div class="timeline-event">
                  <strong
                    >{{ event.at ? event.at.slice(0, 10) : '' }} ·
                    {{
                      (event.kind === 'cycle' ? 'RTI.V.CYCLE_TYPE.' : 'RTI.V.MOVEMENT.') +
                        event.type | translate
                    }}</strong
                  >
                  @if (event.number) {
                    <span>{{ event.number }}</span>
                  }
                  @if (event.hazard_class || event.allergen_flags?.length) {
                    <span class="hint"
                      >{{ event.hazard_class }} {{ event.allergen_flags?.join(', ') }}</span
                    >
                  }
                  @if (event.certificate_number) {
                    <span
                      >{{ 'RTI.UI.certificate' | translate }}: {{ event.certificate_number }}
                      @if (event.next_inspection_valid_until) {
                        → {{ event.next_inspection_valid_until }}
                      }
                    </span>
                  }
                  @if (event.status) {
                    <span class="hint">{{ 'RTI.V.CYCLE_STATUS.' + event.status | translate }}</span>
                  }
                  @if (event.notes) {
                    <span class="hint">{{ event.notes }}</span>
                  }
                </div>
              </nz-timeline-item>
            }
          </nz-timeline>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class RtiUnitsComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly store = inject(RtiUnitsStore);

  protected readonly statuses = RTI_UNIT_STATUSES;
  protected readonly holderTypes = ['warehouse', ...RTI_COUNTERPARTY_TYPES];

  protected readonly search = signal('');
  protected readonly typeId = signal<string | null>(null);
  protected readonly status = signal<string | null>(null);
  protected readonly holderType = signal<string | null>(null);
  protected readonly adrExpired = signal(false);
  protected readonly sanitationDue = signal(false);

  protected readonly feedback = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);
  protected readonly modalProblem = signal<RtiProblem | null>(null);
  protected readonly saving = signal(false);
  protected readonly unitOpen = signal(false);
  protected readonly generateOpen = signal(false);
  protected readonly editing = signal<RtiUnit | null>(null);
  protected readonly timeline = signal<RtiTimeline | null>(null);
  protected readonly timelineSerial = signal('');

  protected readonly unitForm = this.fb.group({
    rti_container_type_id: ['', Validators.required],
    serial_number: ['', [Validators.required, Validators.maxLength(80)]],
    qr_code: [''],
    rfid_epc: ['', Validators.pattern(/^[A-Fa-f0-9]*$/)],
    warehouse_id: this.fb.control<string | null>(null),
    last_inspection_at: this.fb.control<Date | null>(null),
    next_inspection_due_at: this.fb.control<Date | null>(null),
    notes: [''],
  });

  protected readonly generateForm = this.fb.group({
    rti_container_type_id: ['', Validators.required],
    prefix: [''],
    start: [1],
    count: [10, [Validators.required, Validators.min(1), Validators.max(500)]],
    padding: [6],
    warehouse_id: this.fb.control<string | null>(null),
    next_inspection_due_at: this.fb.control<Date | null>(null),
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected color(unit: RtiUnit): ReturnType<typeof unitStatusColor> {
    return unitStatusColor(unit.status);
  }

  protected apply(): void {
    void this.store.load(
      activeFilters({
        search: this.search(),
        rti_container_type_id: this.typeId() ?? undefined,
        status: this.status() ?? undefined,
        holder_type: this.holderType() ?? undefined,
        inspection_expired: this.adrExpired() || undefined,
        sanitation_due: this.sanitationDue() || undefined,
      }),
    );
  }

  protected page(index: number): void {
    void this.store.load({ ...this.store.filters(), page: index });
  }

  protected openUnit(unit: RtiUnit | null): void {
    this.editing.set(unit);
    this.modalProblem.set(null);
    if (unit === null) {
      this.unitForm.reset();
      this.unitForm.controls.rti_container_type_id.setValidators(Validators.required);
    } else {
      this.unitForm.controls.rti_container_type_id.clearValidators();
      this.unitForm.reset({
        rti_container_type_id: unit.rti_container_type_id,
        serial_number: unit.serial_number,
        qr_code: unit.qr_code ?? '',
        rfid_epc: unit.rfid_epc ?? '',
        warehouse_id: unit.current_warehouse_id,
        last_inspection_at: unit.last_inspection_at ? new Date(unit.last_inspection_at) : null,
        next_inspection_due_at: unit.next_inspection_due_at
          ? new Date(unit.next_inspection_due_at)
          : null,
        notes: unit.notes ?? '',
      });
    }
    this.unitForm.controls.rti_container_type_id.updateValueAndValidity();
    this.unitOpen.set(true);
  }

  protected async saveUnit(): Promise<void> {
    if (this.unitForm.invalid) {
      return;
    }
    const raw = this.unitForm.getRawValue();
    const editing = this.editing();
    this.saving.set(true);
    const outcome = await this.store.save(
      {
        ...(editing === null ? { rti_container_type_id: raw.rti_container_type_id } : {}),
        serial_number: raw.serial_number,
        qr_code: raw.qr_code === '' ? null : raw.qr_code,
        rfid_epc: raw.rfid_epc === '' ? null : raw.rfid_epc,
        ...(editing === null
          ? { warehouse_id: raw.warehouse_id }
          : { current_warehouse_id: raw.warehouse_id }),
        last_inspection_at: raw.last_inspection_at ? isoDate(raw.last_inspection_at) : null,
        next_inspection_due_at: raw.next_inspection_due_at
          ? isoDate(raw.next_inspection_due_at)
          : null,
        notes: raw.notes === '' ? null : raw.notes,
      },
      editing?.id ?? null,
    );
    this.saving.set(false);
    this.modalProblem.set(outcome.problem);
    if (outcome.ok) {
      this.unitOpen.set(false);
      this.feedback.set({ type: 'success', key: 'RTI.UI.saved', text: null });
    }
  }

  protected async generate(): Promise<void> {
    if (this.generateForm.invalid) {
      return;
    }
    const raw = this.generateForm.getRawValue();
    this.saving.set(true);
    const outcome = await this.store.generate({
      rti_container_type_id: raw.rti_container_type_id,
      prefix: raw.prefix === '' ? null : raw.prefix,
      start: raw.start,
      count: raw.count,
      padding: raw.padding,
      warehouse_id: raw.warehouse_id,
      next_inspection_due_at: raw.next_inspection_due_at
        ? isoDate(raw.next_inspection_due_at)
        : null,
    });
    this.saving.set(false);
    this.modalProblem.set(outcome.problem);
    if (outcome.ok) {
      this.generateOpen.set(false);
      this.feedback.set({ type: 'success', key: 'RTI.UI.generated', text: null });
    }
  }

  protected async remove(unit: RtiUnit): Promise<void> {
    const outcome = await this.store.remove(unit.id);
    this.feedback.set(
      outcome.ok
        ? null
        : { type: 'error', key: 'RTI.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected async showTimeline(unit: RtiUnit): Promise<void> {
    const outcome = await this.store.timeline(unit.id);
    if (outcome.value) {
      this.timelineSerial.set(unit.serial_number);
      this.timeline.set(outcome.value);
    } else {
      this.feedback.set({
        type: 'error',
        key: 'RTI.UI.load_error',
        text: outcome.problem?.detail ?? null,
      });
    }
  }
}
