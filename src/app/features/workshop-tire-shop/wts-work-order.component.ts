import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSliderModule } from 'ng-zorro-antd/slider';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  AuthStore,
  WTS_BAY_TYPES,
  WTS_TIRE_CATEGORIES,
  WtsBayType,
  WtsCountry,
  WtsDamageMark,
  WtsLaborLine,
  WtsPartLine,
  WtsTimeLog,
  WtsVehicle,
  WtsWorkOrder,
  WtsWorkOrderPayload,
  WtsWorkOrderStatus,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsLookupStore, WtsWorkOrderStore } from './workshop-tire-shop.stores';
import {
  blankToNull,
  canTransition,
  dateOf,
  depositColor,
  feedbackOf,
  formatMinutes,
  isoOf,
  logMinutes,
  openTimeLog,
  regulatoryKind,
  regulatoryNoteKey,
  splitInvoiceLines,
  startTimeLog,
  stopTimeLogs,
  T,
  tireLineComplete,
  totalMinutes,
  workOrderColor,
  WtsFeedback,
  WtsOutcome,
  ymd,
} from './workshop-tire-shop.util';
import { WtsContactSelectComponent } from './wts-contact-select.component';
import { WtsDamageMapComponent } from './wts-damage-map.component';
import { WtsFeedbackComponent } from './wts-feedback.component';
import { WtsVehicleSelectComponent } from './wts-vehicle-select.component';

interface OrderForm {
  vehicleId: string | null;
  customerId: string | null;
  bayId: string | null;
  kind: WtsBayType;
  start: Date | null;
  end: Date | null;
  mileage: number | null;
  fuel: number;
  damage: WtsDamageMark[];
  courtesyId: string | null;
  depositId: string | null;
  logs: WtsTimeLog[];
  labor: WtsLaborLine[];
  parts: WtsPartLine[];
  notes: string;
}

function blankForm(vehicleId: string | null): OrderForm {
  return {
    vehicleId,
    customerId: null,
    bayId: null,
    kind: 'mechanic',
    start: null,
    end: null,
    mileage: null,
    fuel: 50,
    damage: [],
    courtesyId: null,
    depositId: null,
    logs: [],
    labor: [],
    parts: [],
    notes: '',
  };
}

function formOf(order: WtsWorkOrder): OrderForm {
  return {
    vehicleId: order.vehicle_id,
    customerId: order.customer_id,
    bayId: order.bay_id,
    kind: order.service_kind,
    start: dateOf(order.scheduled_start),
    end: dateOf(order.scheduled_end),
    mileage: order.intake_mileage_km,
    fuel: order.fuel_level_percentage ?? 50,
    damage: (order.walkaround_damage ?? []).map((mark) => ({
      ...mark,
      photo_urls: [...(mark.photo_urls ?? [])],
    })),
    courtesyId: order.courtesy_car_vehicle_id,
    depositId: order.linked_tire_deposit_id,
    logs: (order.technician_time_logs ?? []).map((log) => ({ ...log })),
    labor: (order.labor_lines ?? []).map((line) => ({ ...line })),
    parts: (order.part_lines ?? []).map((line) => ({ ...line })),
    notes: order.notes ?? '',
  };
}

/** The refreshing interval of the running timer of the technician. */
export const TIMER_TICK_MS = 30_000;

/**
 * Work order: the intake (mileage, fuel level, damage markers on the 2D silhouette with photos, courtesy car), the labour and part lines (tire
 * lines carry the weight and category that drive PFU in Italy and vRG in Switzerland), the stored tires with their readiness, the technician
 * time tracker, the status machine, and the invoice preview with its statutory lines and the conversion to an invoice.
 */
@Component({
  selector: 'app-wts-work-order',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSliderModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsContactSelectComponent,
    WtsDamageMapComponent,
    WtsFeedbackComponent,
    WtsVehicleSelectComponent,
  ],
  providers: [WtsWorkOrderStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.WTS_WORK_ORDER' | translate"
      [subtitle]="store.order()?.order_number ?? ''"
    >
      <div header-actions>
        <a nz-button routerLink="/workshop-tire-shop/work-orders">{{
          T + '.btn.back' | translate
        }}</a>
      </div>
    </app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>
    @for (warning of store.warnings(); track $index) {
      <nz-alert
        class="feedback"
        nzShowIcon
        nzType="warning"
        data-test="order-warning"
        [nzMessage]="warning.message ?? ('workshopTireShop.warning.' + warning.code | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (form(); as f) {
        @if (store.order(); as order) {
          <div class="actions section" data-test="status-bar">
            <nz-tag [nzColor]="statusColor(order.status)" data-test="order-status">{{
              T + '.enum.WORK_ORDER_STATUS.' + order.status | translate
            }}</nz-tag>
            @if (transitions().length > 0) {
              <span class="hint">{{ T + '.btn.transition' | translate }}:</span>
            }
            @for (target of transitions(); track target) {
              <button
                nz-button
                nzSize="small"
                type="button"
                [attr.data-test]="'to-' + target"
                [disabled]="store.saving()"
                (click)="move(target)"
              >
                {{ T + '.enum.WORK_ORDER_STATUS.' + target | translate }}
              </button>
            }
            @if (order.invoice_number) {
              <nz-tag nzColor="purple">{{
                T + '.invoice.invoiced' | translate: { number: order.invoice_number }
              }}</nz-tag>
            }
          </div>
        }

        <fieldset class="order-fields" [disabled]="locked()">
          <nz-card class="section" [nzTitle]="T + '.order.title' | translate">
            <div class="form-grid">
              <div class="field">
                <span>{{ T + '.order.vehicle' | translate }}</span>
                <app-wts-vehicle-select
                  inputId="wts-order-vehicle"
                  [value]="f.vehicleId"
                  (valueChange)="patch({ vehicleId: $event })"
                  (vehicleChange)="vehiclePicked($event)"
                ></app-wts-vehicle-select>
              </div>
              <div class="field">
                <span>{{ T + '.order.customer' | translate }}</span>
                <app-wts-contact-select
                  inputId="wts-order-customer"
                  [value]="f.customerId"
                  (valueChange)="patch({ customerId: $event })"
                ></app-wts-contact-select>
              </div>
              <label class="field">
                <span>{{ T + '.order.serviceKind' | translate }}</span>
                <nz-select
                  [ngModel]="f.kind"
                  (ngModelChange)="patch({ kind: $event })"
                  data-test="o-kind"
                >
                  @for (type of bayTypes; track type) {
                    <nz-option
                      [nzValue]="type"
                      [nzLabel]="T + '.enum.BAY_TYPE.' + type | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ T + '.order.bay' | translate }}</span>
                <nz-select
                  nzAllowClear
                  [ngModel]="f.bayId"
                  (ngModelChange)="patch({ bayId: $event ?? null })"
                  data-test="o-bay"
                >
                  @for (bay of lookup.activeBays(); track bay.id) {
                    <nz-option
                      [nzValue]="bay.id"
                      [nzLabel]="bay.code + ' · ' + bay.name"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ T + '.order.start' | translate }}</span>
                <nz-date-picker
                  [nzShowTime]="{ nzFormat: 'HH:mm' }"
                  [ngModel]="f.start"
                  (ngModelChange)="patch({ start: $event })"
                  data-test="o-start"
                ></nz-date-picker>
              </label>
              <label class="field">
                <span>{{ T + '.order.end' | translate }}</span>
                <nz-date-picker
                  [nzShowTime]="{ nzFormat: 'HH:mm' }"
                  [ngModel]="f.end"
                  (ngModelChange)="patch({ end: $event })"
                  data-test="o-end"
                ></nz-date-picker>
              </label>
              <div class="field">
                <span>{{ T + '.order.courtesyCar' | translate }}</span>
                <app-wts-vehicle-select
                  inputId="wts-order-courtesy"
                  [excludeId]="f.vehicleId"
                  [value]="f.courtesyId"
                  (valueChange)="patch({ courtesyId: $event })"
                ></app-wts-vehicle-select>
              </div>
              <label class="field">
                <span>{{ T + '.order.linkedDeposit' | translate }}</span>
                <nz-select
                  nzAllowClear
                  [ngModel]="f.depositId"
                  (ngModelChange)="patch({ depositId: $event ?? null })"
                  data-test="o-deposit"
                >
                  @for (deposit of store.deposits(); track deposit.id) {
                    <nz-option
                      [nzValue]="deposit.id"
                      [nzLabel]="deposit.deposit_code + ' · ' + deposit.tire_size"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            </div>
          </nz-card>

          <nz-card
            class="section"
            [nzTitle]="T + '.readiness.title' | translate"
            data-test="readiness"
          >
            @if (store.readiness()?.picking_triggered) {
              <nz-alert
                nzShowIcon
                nzType="info"
                class="feedback"
                data-test="picking-triggered"
                [nzMessage]="T + '.readiness.pickingTriggered' | translate"
              ></nz-alert>
            }
            <nz-tag [nzColor]="readinessColor()" data-test="readiness-tag">{{
              readinessKey() | translate
            }}</nz-tag>
            @if (linked(); as deposit) {
              <span class="hint">{{ deposit.deposit_code }} · {{ deposit.bin_barcode }}</span>
            }
          </nz-card>

          <nz-card class="section" [nzTitle]="T + '.order.intake' | translate">
            <div class="form-grid">
              <label class="field">
                <span>{{ T + '.order.mileage' | translate }}</span>
                <nz-input-number
                  [nzMin]="0"
                  [ngModel]="f.mileage"
                  (ngModelChange)="patch({ mileage: $event })"
                  data-test="o-mileage"
                ></nz-input-number>
              </label>
              <label class="field">
                <span>{{ T + '.order.fuel' | translate }}: {{ f.fuel }}</span>
                <nz-slider
                  [nzMin]="0"
                  [nzMax]="100"
                  [nzStep]="5"
                  [ngModel]="f.fuel"
                  (ngModelChange)="patch({ fuel: $event })"
                  data-test="o-fuel"
                ></nz-slider>
              </label>
            </div>
            <app-wts-damage-map
              [marks]="f.damage"
              [readonly]="locked()"
              (marksChange)="patch({ damage: $event })"
            ></app-wts-damage-map>
          </nz-card>

          <nz-card class="section" [nzTitle]="T + '.labor.title' | translate">
            @for (line of f.labor; track $index) {
              <div class="line-card" [attr.data-test]="'labor-' + $index">
                <label class="field">
                  <span>{{ T + '.labor.code' | translate }}</span>
                  <input
                    nz-input
                    [ngModel]="line.labor_guide_code"
                    (ngModelChange)="patchLabor($index, { labor_guide_code: $event })"
                  />
                </label>
                <label class="field grow">
                  <span>{{ T + '.labor.description' | translate }}</span>
                  <input
                    nz-input
                    [ngModel]="line.description"
                    (ngModelChange)="patchLabor($index, { description: $event })"
                  />
                </label>
                <label class="field">
                  <span>{{ T + '.labor.hours' | translate }}</span>
                  <nz-input-number
                    [nzMin]="0"
                    [nzStep]="0.25"
                    [ngModel]="line.hours"
                    (ngModelChange)="patchLabor($index, { hours: $event ?? 0 })"
                  ></nz-input-number>
                </label>
                <label class="field">
                  <span>{{ T + '.labor.rate' | translate }}</span>
                  <nz-input-number
                    [nzMin]="0"
                    [ngModel]="line.hourly_rate"
                    (ngModelChange)="patchLabor($index, { hourly_rate: $event ?? 0 })"
                  ></nz-input-number>
                </label>
                <label class="field">
                  <span>{{ T + '.labor.vat' | translate }}</span>
                  <nz-input-number
                    [nzMin]="0"
                    [nzMax]="100"
                    [ngModel]="line.vat_rate"
                    (ngModelChange)="patchLabor($index, { vat_rate: $event ?? 0 })"
                  ></nz-input-number>
                </label>
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  type="button"
                  (click)="removeLabor($index)"
                >
                  {{ T + '.btn.delete' | translate }}
                </button>
              </div>
            }
            <button nz-button type="button" data-test="add-labor" (click)="addLabor()">
              {{ T + '.btn.addLine' | translate }}
            </button>
          </nz-card>

          <nz-card class="section" [nzTitle]="T + '.part.title' | translate">
            @for (line of f.parts; track $index) {
              <div class="line-card" [attr.data-test]="'part-' + $index">
                <label class="field">
                  <span>{{ T + '.part.sku' | translate }}</span>
                  <input
                    nz-input
                    [ngModel]="line.sku"
                    (ngModelChange)="patchPart($index, { sku: $event })"
                  />
                </label>
                <label class="field grow">
                  <span>{{ T + '.part.description' | translate }}</span>
                  <input
                    nz-input
                    [ngModel]="line.description"
                    (ngModelChange)="patchPart($index, { description: $event })"
                  />
                </label>
                <label class="field">
                  <span>{{ T + '.part.quantity' | translate }}</span>
                  <nz-input-number
                    [nzMin]="0"
                    [ngModel]="line.quantity"
                    (ngModelChange)="patchPart($index, { quantity: $event ?? 0 })"
                  ></nz-input-number>
                </label>
                <label class="field">
                  <span>{{ T + '.part.price' | translate }}</span>
                  <nz-input-number
                    [nzMin]="0"
                    [ngModel]="line.unit_price"
                    (ngModelChange)="patchPart($index, { unit_price: $event ?? 0 })"
                  ></nz-input-number>
                </label>
                <label class="field">
                  <span>{{ T + '.part.vat' | translate }}</span>
                  <nz-input-number
                    [nzMin]="0"
                    [nzMax]="100"
                    [ngModel]="line.vat_rate"
                    (ngModelChange)="patchPart($index, { vat_rate: $event ?? 0 })"
                  ></nz-input-number>
                </label>
                <label class="field">
                  <span>{{ T + '.part.lot' | translate }}</span>
                  <input
                    nz-input
                    [ngModel]="line.batch_lot"
                    (ngModelChange)="patchPart($index, { batch_lot: $event })"
                  />
                </label>
                <label class="field">
                  <span>{{ T + '.part.isTire' | translate }}</span>
                  <nz-switch
                    [ngModel]="line.is_tire"
                    (ngModelChange)="
                      patchPart($index, {
                        is_tire: $event,
                        tire_category: $event ? (line.tire_category ?? 'passenger') : null,
                      })
                    "
                    data-test="part-is-tire"
                  ></nz-switch>
                </label>
                @if (line.is_tire) {
                  <label class="field">
                    <span>{{ T + '.part.isNew' | translate }}</span>
                    <nz-switch
                      [ngModel]="line.is_new_tire"
                      (ngModelChange)="patchPart($index, { is_new_tire: $event })"
                    ></nz-switch>
                  </label>
                  <label class="field">
                    <span>{{ T + '.part.weight' | translate }}</span>
                    <nz-input-number
                      [nzMin]="0"
                      [nzStep]="0.1"
                      [ngModel]="line.tire_weight_kg"
                      (ngModelChange)="patchPart($index, { tire_weight_kg: $event })"
                      data-test="part-weight"
                    ></nz-input-number>
                  </label>
                  <label class="field">
                    <span>{{ T + '.part.category' | translate }}</span>
                    <nz-select
                      [ngModel]="line.tire_category"
                      (ngModelChange)="patchPart($index, { tire_category: $event })"
                      data-test="part-category"
                    >
                      @for (category of categories; track category) {
                        <nz-option
                          [nzValue]="category"
                          [nzLabel]="T + '.enum.TIRE_CATEGORY.' + category | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                }
                @if (line.stock_reserved) {
                  <nz-tag nzColor="blue">{{ T + '.part.reserved' | translate }}</nz-tag>
                }
                @if (line.stock_issued) {
                  <nz-tag nzColor="green">{{ T + '.part.issued' | translate }}</nz-tag>
                }
                <button
                  nz-button
                  nzDanger
                  nzSize="small"
                  type="button"
                  (click)="removePart($index)"
                >
                  {{ T + '.btn.delete' | translate }}
                </button>
              </div>
            }
            <button nz-button type="button" data-test="add-part" (click)="addPart()">
              {{ T + '.btn.addLine' | translate }}
            </button>
          </nz-card>

          <nz-card
            class="section"
            [nzTitle]="T + '.order.timeLogs' | translate"
            data-test="time-logs"
          >
            <div class="actions">
              @if (running()) {
                <button
                  nz-button
                  nzType="primary"
                  nzDanger
                  type="button"
                  data-test="timer-stop"
                  (click)="stopTimer()"
                >
                  {{ T + '.order.timerStop' | translate }}
                </button>
              } @else {
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  data-test="timer-start"
                  (click)="startTimer()"
                >
                  {{ T + '.order.timerStart' | translate }}
                </button>
              }
              <strong data-test="timer-total">{{ total() }}</strong>
            </div>
            <nz-table nzSize="small" [nzData]="f.logs" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ T + '.order.technician' | translate }}</th>
                  <th>{{ T + '.order.startedAt' | translate }}</th>
                  <th>{{ T + '.order.endedAt' | translate }}</th>
                  <th>{{ T + '.general.total' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (log of f.logs; track $index) {
                  <tr>
                    <td>
                      {{
                        log.technician_user_id === userId() ? userName() : log.technician_user_id
                      }}
                    </td>
                    <td>{{ log.started_at | date: 'short' }}</td>
                    <td>{{ log.ended_at | date: 'short' }}</td>
                    <td>{{ duration(log) }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>

          <nz-card class="section">
            <label class="field">
              <span>{{ T + '.order.notes' | translate }}</span>
              <textarea
                nz-input
                rows="3"
                data-test="o-notes"
                [ngModel]="f.notes"
                (ngModelChange)="patch({ notes: $event })"
              ></textarea>
            </label>
          </nz-card>
        </fieldset>

        @if (!locked()) {
          <div class="actions section">
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="order-save"
              [nzLoading]="store.saving()"
              [disabled]="!valid()"
              (click)="save()"
            >
              {{ (isNew() ? T + '.btn.create' : T + '.btn.save') | translate }}
            </button>
          </div>
        }

        @if (store.order(); as order) {
          @if (invoiceable(order)) {
            <nz-card
              class="section"
              [nzTitle]="T + '.invoice.title' | translate"
              data-test="invoice"
            >
              <div class="toolbar">
                <label class="field">
                  <span>{{ T + '.invoice.date' | translate }}</span>
                  <nz-date-picker
                    [ngModel]="invoiceDate()"
                    (ngModelChange)="invoiceDate.set($event)"
                    data-test="invoice-date"
                  ></nz-date-picker>
                </label>
                <button
                  nz-button
                  type="button"
                  data-test="invoice-preview"
                  [disabled]="store.saving()"
                  (click)="preview()"
                >
                  {{ T + '.btn.previewInvoice' | translate }}
                </button>
                @if (order.status === 'completed') {
                  <button
                    nz-button
                    nzType="primary"
                    type="button"
                    data-test="invoice-create"
                    [disabled]="store.saving()"
                    (click)="invoice()"
                  >
                    {{ T + '.btn.convert' | translate }}
                  </button>
                }
              </div>
              @if (store.invoice(); as result) {
                @if (result.already_invoiced) {
                  <nz-alert
                    nzShowIcon
                    nzType="info"
                    class="feedback"
                    data-test="already-invoiced"
                    [nzMessage]="T + '.invoice.alreadyInvoiced' | translate"
                  ></nz-alert>
                }
                @if (result.invoice) {
                  <nz-alert
                    nzShowIcon
                    nzType="success"
                    class="feedback"
                    data-test="invoiced"
                    [nzMessage]="
                      T + '.invoice.invoiced' | translate: { number: result.invoice.number }
                    "
                  ></nz-alert>
                }
                <p class="hint">
                  {{ T + '.invoice.jurisdiction' | translate }}:
                  {{ T + '.enum.COUNTRY_CODE.' + result.jurisdiction | translate }} ·
                  {{ result.currency }}
                </p>
                @let groups = grouped(result.lines);
                <nz-table
                  nzSize="small"
                  data-test="invoice-lines"
                  [nzData]="result.lines"
                  [nzShowPagination]="false"
                >
                  <thead>
                    <tr>
                      <th>{{ T + '.invoice.lines' | translate }}</th>
                      <th>{{ T + '.part.quantity' | translate }}</th>
                      <th>{{ T + '.part.price' | translate }}</th>
                      <th>{{ T + '.general.net' | translate }}</th>
                      <th>{{ T + '.general.vat' | translate }}</th>
                      <th>{{ T + '.general.gross' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (line of groups.labor; track $index) {
                      <tr data-kind="labor">
                        <td>{{ line.description }}</td>
                        <td>{{ line.quantity }}</td>
                        <td>{{ line.unit_price }}</td>
                        <td>{{ line.net }}</td>
                        <td>{{ line.vat }}</td>
                        <td>{{ line.gross }}</td>
                      </tr>
                    }
                    @for (line of groups.parts; track $index) {
                      <tr data-kind="part">
                        <td>{{ line.description }}</td>
                        <td>{{ line.quantity }}</td>
                        <td>{{ line.unit_price }}</td>
                        <td>{{ line.net }}</td>
                        <td>{{ line.vat }}</td>
                        <td>{{ line.gross }}</td>
                      </tr>
                    }
                    @if (groups.regulatory.length > 0) {
                      <tr class="group-row">
                        <td colspan="6">
                          <strong>{{ T + '.invoice.regulatory' | translate }}</strong>
                        </td>
                      </tr>
                    }
                    @for (line of groups.regulatory; track $index) {
                      <tr data-kind="regulatory" [attr.data-regulatory]="regulatory(line)">
                        <td>
                          <nz-tag nzColor="orange">{{ line.code }}</nz-tag> {{ line.description }}
                        </td>
                        <td>{{ line.quantity }}</td>
                        <td>{{ line.unit_price }}</td>
                        <td>{{ line.net }}</td>
                        <td>{{ line.vat }}</td>
                        <td>{{ line.gross }}</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
                @if (groups.regulatory.length > 0) {
                  <p class="hint" data-test="regulatory-note">
                    {{ noteKey(result.jurisdiction) | translate }}
                    {{ T + '.general.indicative' | translate }}
                  </p>
                }
                <div class="totals" data-test="invoice-totals">
                  <span>{{ T + '.general.net' | translate }}: {{ result.totals.net }}</span>
                  <span>{{ T + '.general.vat' | translate }}: {{ result.totals.vat }}</span>
                  <strong
                    >{{ T + '.general.gross' | translate }}: {{ result.totals.gross }}
                    {{ result.currency }}</strong
                  >
                </div>
              }
            </nz-card>
          }
        }
      }
    </nz-spin>
  `,
})
export class WtsWorkOrderComponent implements OnInit {
  protected readonly store = inject(WtsWorkOrderStore);
  protected readonly lookup = inject(WtsLookupStore);
  private readonly auth = inject(AuthStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly T = T;
  protected readonly bayTypes = WTS_BAY_TYPES;
  protected readonly categories = WTS_TIRE_CATEGORIES;
  protected readonly statusColor = workOrderColor;
  protected readonly depositColor = depositColor;
  protected readonly noteKey = regulatoryNoteKey;
  protected readonly grouped = splitInvoiceLines;
  protected readonly regulatory = regulatoryKind;

  protected readonly form = signal<OrderForm | null>(null);
  protected readonly feedback = signal<WtsFeedback | null>(null);
  protected readonly invoiceDate = signal<Date | null>(null);
  protected readonly country = signal<WtsCountry>('CH');
  protected readonly now = signal(new Date());

  protected readonly orderId = computed(() => {
    const id = this.route.snapshot.paramMap.get('id');
    return id === null || id === 'new' ? null : id;
  });
  protected readonly isNew = computed(() => this.orderId() === null && this.store.order() === null);
  protected readonly locked = computed(() => {
    const status = this.store.order()?.status;
    return status === 'invoiced' || status === 'cancelled';
  });
  protected readonly transitions = computed<WtsWorkOrderStatus[]>(() => {
    const order = this.store.order();
    // `invoiced` is reached by the conversion below, never by a plain transition.
    return order ? order.allowed_transitions.filter((status) => status !== 'invoiced') : [];
  });
  protected readonly userId = computed(() => this.auth.user()?.id ?? null);
  protected readonly userName = computed(() => this.auth.user()?.name ?? '');
  protected readonly running = computed(() => openTimeLog(this.form()?.logs ?? []) !== null);
  protected readonly total = computed(() =>
    formatMinutes(totalMinutes(this.form()?.logs ?? [], this.now())),
  );
  protected readonly linked = computed(() => {
    const f = this.form();
    const deposits = this.store.deposits();
    return deposits.find((deposit) => deposit.id === f?.depositId) ?? deposits[0] ?? null;
  });
  protected readonly readinessKey = computed(() => {
    const deposit = this.linked();
    if (!deposit) {
      return `${T}.readiness.noDeposit`;
    }
    switch (deposit.status) {
      case 'prepared_for_bay':
        return `${T}.readiness.ready`;
      case 'picking_requested':
        return `${T}.readiness.pickingRequested`;
      default:
        return `${T}.enum.DEPOSIT_STATUS.${deposit.status}`;
    }
  });
  protected readonly readinessColor = computed(() => {
    const deposit = this.linked();
    return deposit ? depositColor(deposit.status) : 'default';
  });
  protected readonly valid = computed(() => {
    const f = this.form();
    return (
      f !== null &&
      f.vehicleId !== null &&
      (f.start === null || f.end === null || f.end > f.start) &&
      f.parts.every((line) => line.description.trim() !== '' && tireLineComplete(line)) &&
      f.labor.every((line) => line.description.trim() !== '')
    );
  });

  async ngOnInit(): Promise<void> {
    void this.lookup.load();
    const timer = setInterval(() => this.now.set(new Date()), TIMER_TICK_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));

    const id = this.orderId();
    if (id === null) {
      this.store.reset();
      const vehicle = this.route.snapshot.queryParamMap.get('vehicle');
      this.form.set(blankForm(vehicle));
      void this.store.loadDeposits(vehicle);
      return;
    }
    await this.store.load(id);
    this.fill();
  }

  /** Copies the order the store holds into the form. */
  private fill(): void {
    const order = this.store.order();
    if (!order) {
      return;
    }
    this.form.set(formOf(order));
    this.country.set(order.country_code ?? 'CH');
    void this.store.loadDeposits(order.vehicle_id);
  }

  protected patch(change: Partial<OrderForm>): void {
    this.form.update((form) => (form ? { ...form, ...change } : form));
    if ('vehicleId' in change) {
      void this.store.loadDeposits(change.vehicleId ?? null);
    }
  }

  /** Picking the vehicle prefills the customer and the VAT regime of the country of the vehicle. */
  protected vehiclePicked(vehicle: WtsVehicle | null): void {
    if (vehicle?.customer_id && this.form()?.customerId === null) {
      this.patch({ customerId: vehicle.customer_id });
    }
    if (vehicle) {
      this.country.set(vehicle.country_code);
    }
  }

  // --- Lines ---

  private defaultVat(): number {
    return this.lookup.vat()[this.country()]?.['standard'] ?? 0;
  }

  protected addLabor(): void {
    const line: WtsLaborLine = {
      labor_guide_code: null,
      description: '',
      hours: 1,
      hourly_rate: 0,
      vat_rate: this.defaultVat(),
      technician_user_id: this.userId(),
    };
    this.patch({ labor: [...(this.form()?.labor ?? []), line] });
  }

  protected patchLabor(index: number, change: Partial<WtsLaborLine>): void {
    this.patch({
      labor: (this.form()?.labor ?? []).map((line, at) =>
        at === index ? { ...line, ...change } : line,
      ),
    });
  }

  protected removeLabor(index: number): void {
    this.patch({ labor: (this.form()?.labor ?? []).filter((_, at) => at !== index) });
  }

  protected addPart(): void {
    const line: WtsPartLine = {
      product_id: null,
      sku: null,
      description: '',
      quantity: 1,
      unit_price: 0,
      vat_rate: this.defaultVat(),
      is_tire: false,
      is_new_tire: false,
      tire_weight_kg: null,
      tire_category: null,
      batch_lot: null,
    };
    this.patch({ parts: [...(this.form()?.parts ?? []), line] });
  }

  protected patchPart(index: number, change: Partial<WtsPartLine>): void {
    this.patch({
      parts: (this.form()?.parts ?? []).map((line, at) =>
        at === index ? { ...line, ...change } : line,
      ),
    });
  }

  protected removePart(index: number): void {
    this.patch({ parts: (this.form()?.parts ?? []).filter((_, at) => at !== index) });
  }

  // --- Time tracker ---

  protected startTimer(): void {
    this.patch({ logs: startTimeLog(this.form()?.logs ?? [], this.userId(), new Date()) });
  }

  protected stopTimer(): void {
    this.patch({ logs: stopTimeLogs(this.form()?.logs ?? [], new Date()) });
  }

  protected duration(log: WtsTimeLog): string {
    return formatMinutes(logMinutes(log, this.now()));
  }

  // --- Save and transitions ---

  /** The API payload of the form. */
  payload(): WtsWorkOrderPayload | null {
    const f = this.form();
    if (!f || f.vehicleId === null) {
      return null;
    }
    return {
      vehicle_id: f.vehicleId,
      customer_id: f.customerId,
      bay_id: f.bayId,
      service_kind: f.kind,
      scheduled_start: isoOf(f.start),
      scheduled_end: isoOf(f.end),
      intake_mileage_km: f.mileage,
      fuel_level_percentage: f.fuel,
      walkaround_damage: f.damage,
      courtesy_car_vehicle_id: f.courtesyId,
      technician_time_logs: f.logs,
      linked_tire_deposit_id: f.depositId,
      notes: blankToNull(f.notes),
      labor_lines: f.labor.map((line) => ({
        labor_guide_code: blankToNull(line.labor_guide_code),
        description: line.description.trim(),
        hours: line.hours,
        hourly_rate: line.hourly_rate,
        vat_rate: line.vat_rate,
        technician_user_id: line.technician_user_id,
      })),
      part_lines: f.parts.map((line) => ({
        product_id: line.product_id,
        sku: blankToNull(line.sku),
        description: line.description.trim(),
        quantity: line.quantity,
        unit_price: line.unit_price,
        vat_rate: line.vat_rate,
        is_tire: line.is_tire,
        is_new_tire: line.is_tire && line.is_new_tire,
        tire_weight_kg: line.is_tire ? line.tire_weight_kg : null,
        tire_category: line.is_tire ? line.tire_category : null,
        batch_lot: blankToNull(line.batch_lot),
      })),
    };
  }

  protected async save(): Promise<void> {
    const payload = this.payload();
    if (!payload || !this.valid()) {
      return;
    }
    const id = this.orderId() ?? this.store.order()?.id ?? null;
    const outcome =
      id === null ? await this.store.create(payload) : await this.store.save(id, payload);
    this.feedback.set(feedbackOf(outcome, `${T}.message.work_order_saved`));
    if (outcome.ok) {
      this.fill();
      const created = this.store.order();
      if (id === null && created) {
        await this.router.navigate(['/workshop-tire-shop/work-orders', created.id], {
          replaceUrl: true,
        });
      }
    }
  }

  protected async move(target: WtsWorkOrderStatus): Promise<void> {
    const order = this.store.order();
    if (!order || !canTransition(order, target)) {
      return;
    }
    const outcome: WtsOutcome = await this.store.transition(order.id, target);
    this.feedback.set(feedbackOf(outcome, `${T}.order.transitionDone`));
    if (outcome.ok) {
      this.fill();
    }
  }

  // --- Invoice ---

  protected invoiceable(order: WtsWorkOrder): boolean {
    return order.status === 'completed' || order.status === 'invoiced';
  }

  protected async preview(): Promise<void> {
    const order = this.store.order();
    if (order) {
      const date = this.invoiceDate();
      const outcome = await this.store.previewInvoice(order.id, date ? ymd(date) : undefined);
      this.feedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
    }
  }

  protected async invoice(): Promise<void> {
    const order = this.store.order();
    if (order) {
      const date = this.invoiceDate();
      const outcome = await this.store.createInvoice(order.id, date ? ymd(date) : undefined);
      this.feedback.set(feedbackOf(outcome, `${T}.message.work_order_invoiced`));
    }
  }
}
