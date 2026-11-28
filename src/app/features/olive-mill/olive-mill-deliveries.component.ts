import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OM_CERTIFICATIONS,
  OM_COMMODITIES,
  OM_DELIVERY_STATUSES,
  OM_PROCESSING_MODES,
  OmCertification,
  OmCommodity,
  OmDelivery,
  OmDeliveryPayload,
  OmDeliveryStatus,
  OmProcessingMode,
  PermissionsService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OliveMillFarmerSelectComponent } from './olive-mill-farmer-select.component';
import { OliveDeliveriesStore } from './olive-mill.stores';
import {
  deliveryStatusColor,
  netWeightKg,
  OLIVE_MILL_MODULE,
  OmOutcome,
  toNumber,
  totalTareKg,
} from './olive-mill.util';

/**
 * Deliveries and weighbridge: the list of the lots and the fast entry drawer (farmer with quick create, crop, cultivar, certification, crate counter
 * with the live tare and net weight, the booking of the hopper slot) and the manual SMS reminder.
 */
@Component({
  selector: 'app-olive-mill-deliveries',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    OliveMillFarmerSelectComponent,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [OliveDeliveriesStore],
  styleUrl: './olive-mill.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OLIVE_MILL_DELIVERIES' | translate"
      [subtitle]="'oliveMill.section.deliveriesSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (notice(); as text) {
      <nz-alert
        class="feedback"
        nzType="success"
        nzShowIcon
        nzCloseable
        [nzMessage]="text | translate"
      ></nz-alert>
    }
    @if (failure(); as problem) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="problem.key | translate: problem.params"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="om-d-search">
        <span>{{ 'oliveMill.filter.search' | translate }}</span>
        <input nz-input id="om-d-search" [(ngModel)]="search" (keyup.enter)="reload()" />
      </label>
      <label class="field" for="om-d-status">
        <span>{{ 'oliveMill.filter.status' | translate }}</span>
        <nz-select nzId="om-d-status" nzAllowClear [(ngModel)]="status" (ngModelChange)="reload()">
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'oliveMill.deliveryStatus.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="om-d-commodity">
        <span>{{ 'oliveMill.filter.commodity' | translate }}</span>
        <nz-select
          nzId="om-d-commodity"
          nzAllowClear
          [(ngModel)]="commodityFilter"
          (ngModelChange)="reload()"
        >
          @for (value of commodities; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'oliveMill.commodity.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="new-delivery"
          (click)="openForm(null)"
        >
          {{ 'oliveMill.action.newDelivery' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table #table nzSize="small" [nzData]="store.items()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th scope="col">{{ 'oliveMill.column.lot' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.deliveredAt' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.farmer' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.commodity' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.certification' | translate }}</th>
            <th scope="col" class="numeric">{{ 'oliveMill.column.netWeight' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.slot' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.status' | translate }}</th>
            <th scope="col">{{ 'oliveMill.column.sms' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr [attr.data-test]="'delivery-' + row.id">
              <td>{{ row.lot_code }}</td>
              <td>{{ row.delivered_at | date: 'short' }}</td>
              <td>
                {{ row.farmer_name ?? '-' }}
                <nz-tag>{{ 'oliveMill.processingMode.' + row.processing_mode | translate }}</nz-tag>
              </td>
              <td>
                {{ 'oliveMill.commodity.' + row.commodity | translate }}
                @if (row.cultivar) {
                  <small class="hint">{{ row.cultivar }}</small>
                }
              </td>
              <td>{{ 'oliveMill.certification.' + row.certification | translate }}</td>
              <td class="numeric">
                {{ row.net_weight_kg === null ? '-' : (num(row.net_weight_kg) | number: '1.0-3') }}
              </td>
              <td>
                {{ row.scheduled_at ? (row.scheduled_at | date: 'short') : '-' }}
                @if (row.hopper_line) {
                  <nz-tag>{{ row.hopper_line }}</nz-tag>
                }
              </td>
              <td>
                <nz-tag [nzColor]="statusColor(row.status)">{{
                  'oliveMill.deliveryStatus.' + row.status | translate
                }}</nz-tag>
              </td>
              <td>
                @if (row.sms_status) {
                  <nz-tag [nzColor]="row.sms_status === 'SENT' ? 'green' : 'red'">{{
                    'oliveMill.smsStatus.' + row.sms_status | translate
                  }}</nz-tag>
                }
              </td>
              <td>
                @if (canWrite && editable(row)) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'edit-' + row.id"
                    (click)="openForm(row)"
                  >
                    {{ 'oliveMill.action.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'sms-' + row.id"
                    (click)="sms(row)"
                  >
                    {{ 'oliveMill.action.sendSms' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'oliveMill.action.confirmCancel' | translate"
                    (nzOnConfirm)="cancel(row)"
                    [attr.data-test]="'cancel-' + row.id"
                  >
                    {{ 'oliveMill.action.cancel' | translate }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="10">{{ 'oliveMill.empty.deliveries' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="formOpen()"
      nzPlacement="right"
      [nzWidth]="680"
      [nzTitle]="'oliveMill.section.delivery' | translate"
      (nzOnClose)="formOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form nz-form nzLayout="vertical" [formGroup]="form" (ngSubmit)="submit()">
          <div class="form-grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-f-mode">{{
                'oliveMill.field.processingMode' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="om-f-mode" formControlName="processing_mode">
                  @for (value of modes; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'oliveMill.processingMode.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-f-commodity">{{
                'oliveMill.field.commodity' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="om-f-commodity" formControlName="commodity">
                  @for (value of commodities; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'oliveMill.commodity.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            @if (form.controls.processing_mode.value === 'CONTO_TERZI') {
              <nz-form-item class="wide">
                <nz-form-label nzRequired nzFor="om-f-farmer">{{
                  'oliveMill.field.farmer' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <app-olive-mill-farmer-select
                    inputId="om-f-farmer"
                    [value]="form.controls.farmer_contact_id.value"
                    (valueChange)="form.controls.farmer_contact_id.setValue($event ?? '')"
                    (phoneKnown)="prefillPhone($event)"
                  ></app-olive-mill-farmer-select>
                </nz-form-control>
              </nz-form-item>
            }
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-f-at">{{
                'oliveMill.field.deliveredAt' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-f-at" type="datetime-local" formControlName="delivered_at"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-f-cert">{{
                'oliveMill.field.certification' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="om-f-cert" formControlName="certification">
                  @for (value of certifications; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'oliveMill.certification.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-f-cultivar">{{
                'oliveMill.field.cultivar' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-f-cultivar" formControlName="cultivar"
              /></nz-form-control>
            </nz-form-item>
            @if (form.controls.commodity.value === 'CEREALI') {
              <nz-form-item>
                <nz-form-label nzFor="om-f-grain">{{
                  'oliveMill.field.grainType' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="om-f-grain" formControlName="grain_type"
                /></nz-form-control>
              </nz-form-item>
            }
            <nz-form-item>
              <nz-form-label nzFor="om-f-muni">{{
                'oliveMill.field.originMunicipality' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-f-muni" formControlName="origin_municipality"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-f-cad">{{
                'oliveMill.field.cadastralReference' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-f-cad" formControlName="cadastral_reference"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-f-sian">{{
                'oliveMill.field.sianOriginCode' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-f-sian" formControlName="sian_origin_code"
              /></nz-form-control>
            </nz-form-item>
          </div>

          <h4 class="section-title">{{ 'oliveMill.section.booking' | translate }}</h4>
          <div class="form-grid">
            <nz-form-item>
              <nz-form-label nzFor="om-f-slot">{{
                'oliveMill.field.scheduledAt' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="om-f-slot"
                  type="datetime-local"
                  formControlName="scheduled_at"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-f-dur">{{
                'oliveMill.field.estimatedDuration' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="om-f-dur"
                  type="number"
                  min="5"
                  formControlName="estimated_duration_minutes"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-f-line">{{
                'oliveMill.field.hopperLine' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-f-line" formControlName="hopper_line"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-f-phone">{{
                'oliveMill.field.smsPhone' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-f-phone" formControlName="sms_recipient_phone"
              /></nz-form-control>
            </nz-form-item>
          </div>

          <h4 class="section-title">{{ 'oliveMill.section.weighbridge' | translate }}</h4>
          <label
            for="om-f-weigh"
            nzId="om-f-weigh"
            nz-checkbox
            formControlName="weigh_now"
            data-test="weigh-now"
            >{{ 'oliveMill.field.weighNow' | translate }}</label
          >
          @if (form.controls.weigh_now.value) {
            <div class="form-grid">
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-f-gross">{{
                  'oliveMill.field.grossWeight' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-f-gross"
                    type="number"
                    min="0"
                    step="0.001"
                    formControlName="gross_weight_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-f-tare">{{
                  'oliveMill.field.vehicleTare' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-f-tare"
                    type="number"
                    min="0"
                    step="0.001"
                    formControlName="tare_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-f-crates">{{
                  'oliveMill.field.crateCount' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-f-crates"
                    type="number"
                    min="0"
                    formControlName="crate_count"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-f-crate-tare">{{
                  'oliveMill.field.crateUnitTare' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-f-crate-tare"
                    type="number"
                    min="0"
                    step="0.001"
                    formControlName="crate_unit_tare_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-f-ticket">{{
                  'oliveMill.field.ticket' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="om-f-ticket" formControlName="weighbridge_ticket"
                /></nz-form-control>
              </nz-form-item>
            </div>
            <div class="summary-grid" data-test="weight-summary">
              <span
                >{{ 'oliveMill.field.totalTare' | translate }}:
                <strong>{{ tare() | number: '1.0-3' }} kg</strong></span
              >
              <span>
                {{ 'oliveMill.field.netWeight' | translate }}:
                <strong [class.error]="net() <= 0" data-test="net-weight"
                  >{{ net() | number: '1.0-3' }} kg</strong
                >
              </span>
            </div>
          }

          <nz-form-item>
            <nz-form-label nzFor="om-f-notes">{{
              'oliveMill.field.notes' | translate
            }}</nz-form-label>
            <nz-form-control>
              <textarea nz-input id="om-f-notes" rows="2" formControlName="notes"></textarea>
            </nz-form-control>
          </nz-form-item>

          <div class="drawer-actions">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-delivery"
              [disabled]="form.invalid || (form.controls.weigh_now.value && net() <= 0)"
            >
              {{ 'oliveMill.action.save' | translate }}
            </button>
            <button nz-button type="button" (click)="formOpen.set(false)">
              {{ 'oliveMill.action.close' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
})
export class OliveMillDeliveriesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  protected readonly store = inject(OliveDeliveriesStore);
  protected readonly canWrite = inject(PermissionsService).canWrite(OLIVE_MILL_MODULE);

  protected readonly modes = OM_PROCESSING_MODES;
  protected readonly commodities = OM_COMMODITIES;
  protected readonly certifications = OM_CERTIFICATIONS;
  protected readonly statuses = OM_DELIVERY_STATUSES;

  protected search = '';
  protected status: OmDeliveryStatus | null = null;
  protected commodityFilter: OmCommodity | null = null;

  protected readonly notice = signal<string | null>(null);
  protected readonly failure = signal<{ key: string; params: Record<string, string> } | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<string | null>(null);

  protected readonly num = toNumber;
  protected readonly statusColor = deliveryStatusColor;

  protected readonly form = this.fb.nonNullable.group({
    processing_mode: ['CONTO_TERZI' as OmProcessingMode, Validators.required],
    commodity: ['OLIVE' as OmCommodity, Validators.required],
    farmer_contact_id: [''],
    delivered_at: ['', Validators.required],
    certification: ['EVO' as OmCertification, Validators.required],
    cultivar: [''],
    grain_type: [''],
    origin_municipality: [''],
    cadastral_reference: [''],
    sian_origin_code: [''],
    scheduled_at: [''],
    estimated_duration_minutes: [60 as number | null],
    hopper_line: [''],
    sms_recipient_phone: [''],
    notes: [''],
    weigh_now: [false],
    gross_weight_kg: [0],
    tare_kg: [0],
    crate_count: [0],
    crate_unit_tare_kg: [0],
    weighbridge_ticket: [''],
  });

  private readonly values = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly tare = computed(() => {
    const v = this.values();
    return totalTareKg(
      toNumber(v.tare_kg),
      toNumber(v.crate_count),
      toNumber(v.crate_unit_tare_kg),
    );
  });

  protected readonly net = computed(() => {
    const v = this.values();
    return netWeightKg(
      toNumber(v.gross_weight_kg),
      toNumber(v.tare_kg),
      toNumber(v.crate_count),
      toNumber(v.crate_unit_tare_kg),
    );
  });

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    void this.store.load({
      search: this.search,
      status: this.status,
      commodity: this.commodityFilter,
    });
  }

  protected editable(row: OmDelivery): boolean {
    return row.status === 'BOOKED' || row.status === 'WEIGHED';
  }

  protected prefillPhone(phone: string | null): void {
    if (phone !== null && this.form.controls.sms_recipient_phone.value === '') {
      this.form.controls.sms_recipient_phone.setValue(phone);
    }
  }

  protected openForm(row: OmDelivery | null): void {
    this.failure.set(null);
    this.editing.set(row?.id ?? null);
    this.form.reset({
      processing_mode: row?.processing_mode ?? 'CONTO_TERZI',
      commodity: row?.commodity ?? 'OLIVE',
      farmer_contact_id: row?.farmer_contact_id ?? '',
      delivered_at: (row?.delivered_at ?? new Date().toISOString()).slice(0, 16),
      certification: row?.certification ?? 'EVO',
      cultivar: row?.cultivar ?? '',
      grain_type: row?.grain_type ?? '',
      origin_municipality: row?.origin_municipality ?? '',
      cadastral_reference: row?.cadastral_reference ?? '',
      sian_origin_code: row?.sian_origin_code ?? '',
      scheduled_at: row?.scheduled_at?.slice(0, 16) ?? '',
      estimated_duration_minutes: row?.estimated_duration_minutes ?? 60,
      hopper_line: row?.hopper_line ?? '',
      sms_recipient_phone: row?.sms_recipient_phone ?? '',
      notes: row?.notes ?? '',
      weigh_now: false,
      gross_weight_kg: toNumber(row?.gross_weight_kg),
      tare_kg: toNumber(row?.tare_kg),
      crate_count: row?.crate_count ?? 0,
      crate_unit_tare_kg: toNumber(row?.crate_unit_tare_kg),
      weighbridge_ticket: row?.weighbridge_ticket ?? '',
    });
    this.formOpen.set(true);
  }

  protected async submit(): Promise<void> {
    const v = this.form.getRawValue();
    const payload: OmDeliveryPayload = {
      delivered_at: v.delivered_at,
      processing_mode: v.processing_mode,
      commodity: v.commodity,
      grain_type: v.commodity === 'CEREALI' && v.grain_type !== '' ? v.grain_type : null,
      farmer_contact_id:
        v.processing_mode === 'CONTO_TERZI' && v.farmer_contact_id !== ''
          ? v.farmer_contact_id
          : null,
      cultivar: v.cultivar === '' ? null : v.cultivar,
      origin_municipality: v.origin_municipality === '' ? null : v.origin_municipality,
      cadastral_reference: v.cadastral_reference === '' ? null : v.cadastral_reference,
      sian_origin_code: v.sian_origin_code === '' ? null : v.sian_origin_code,
      certification: v.certification,
      scheduled_at: v.scheduled_at === '' ? null : v.scheduled_at,
      estimated_duration_minutes: v.scheduled_at === '' ? null : v.estimated_duration_minutes,
      hopper_line: v.hopper_line === '' ? null : v.hopper_line,
      sms_recipient_phone: v.sms_recipient_phone === '' ? null : v.sms_recipient_phone,
      notes: v.notes === '' ? null : v.notes,
      weighing: v.weigh_now
        ? {
            gross_weight_kg: toNumber(v.gross_weight_kg),
            tare_kg: toNumber(v.tare_kg),
            crate_count: toNumber(v.crate_count),
            crate_unit_tare_kg: toNumber(v.crate_unit_tare_kg),
            weighbridge_ticket: v.weighbridge_ticket === '' ? null : v.weighbridge_ticket,
          }
        : null,
    };
    const outcome = await this.store.save(payload, this.editing());
    this.report(outcome, 'oliveMill.message.deliverySaved');
    if (outcome.ok) {
      this.formOpen.set(false);
      this.reload();
    }
  }

  protected async sms(row: OmDelivery): Promise<void> {
    const outcome = await this.store.sendSms(row.id);
    this.report(outcome, 'oliveMill.message.smsSent');
    this.reload();
  }

  protected async cancel(row: OmDelivery): Promise<void> {
    const outcome = await this.store.cancel(row.id);
    this.report(outcome, 'oliveMill.message.deliveryCancelled');
    this.reload();
  }

  private report(outcome: OmOutcome, success: string): void {
    this.failure.set(
      outcome.ok
        ? null
        : { key: outcome.errorKey ?? 'oliveMill.error.unknown', params: outcome.params },
    );
    this.notice.set(outcome.ok ? success : null);
  }
}
