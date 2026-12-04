import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import {
  WTS_SERVICE_ENTRY_TYPES,
  WtsServiceDeadline,
  WtsServiceEntryLot,
  WtsServiceEntryPart,
  WtsServiceEntryPayload,
  WtsServiceEntryType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsVehicleDetailStore } from './workshop-tire-shop.stores';
import {
  alertColor,
  alertKey,
  blankToNull,
  depositColor,
  feedbackOf,
  T,
  workOrderColor,
  WtsFeedback,
  ymd,
} from './workshop-tire-shop.util';
import { WtsFeedbackComponent } from './wts-feedback.component';
import { WtsInspectionBadgeComponent } from './wts-inspection-badge.component';

interface EntryForm {
  date: Date | null;
  mileage: number | null;
  type: WtsServiceEntryType;
  parts: WtsServiceEntryPart[];
  lots: WtsServiceEntryLot[];
  notes: string;
  deadlines: { label: string; dueDate: Date | null; dueMileage: number | null }[];
}

function blankEntry(mileage: number | null): EntryForm {
  return {
    date: new Date(),
    mileage,
    type: 'service',
    parts: [],
    lots: [],
    notes: '',
    deadlines: [],
  };
}

/**
 * Vehicle 360: specifications, the inspection countdown with its rule (MFK 5-3-2 in Switzerland, revisione 4-2 in Italy), the stored tire sets,
 * the open work orders and the digital service book as a timeline (mileage, parts, oil and tire lots, recalls) with a form for a new entry.
 */
@Component({
  selector: 'app-wts-vehicle-detail',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    NzTimelineModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsFeedbackComponent,
    WtsInspectionBadgeComponent,
  ],
  providers: [WtsVehicleDetailStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_VEHICLE' | translate"></app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.overview(); as overview) {
        <div class="actions section">
          <a
            nz-button
            nzType="primary"
            data-test="new-order"
            [routerLink]="['/workshop-tire-shop/work-orders/new']"
            [queryParams]="{ vehicle: overview.vehicle.id }"
          >
            {{ T + '.btn.newWorkOrder' | translate }}
          </a>
          <a
            nz-button
            data-test="new-deposit"
            [routerLink]="['/workshop-tire-shop/tire-hotel']"
            [queryParams]="{ checkIn: overview.vehicle.id }"
          >
            {{ T + '.btn.newDeposit' | translate }}
          </a>
        </div>

        <div class="grid-2">
          <nz-card [nzTitle]="T + '.vehicle.sectionSpecs' | translate">
            <nz-descriptions nzBordered nzSize="small" [nzColumn]="1" data-test="specs">
              <nz-descriptions-item [nzTitle]="T + '.vehicle.plate' | translate">{{
                overview.vehicle.license_plate
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="T + '.vehicle.vin' | translate">{{
                overview.vehicle.vin_number
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="T + '.vehicle.typeApproval' | translate">{{
                overview.vehicle.swiss_type_approval_code
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="T + '.vehicle.make' | translate"
                >{{ overview.vehicle.make }} {{ overview.vehicle.model }}
                {{ overview.vehicle.version }}</nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="T + '.vehicle.country' | translate">{{
                T + '.enum.COUNTRY_CODE.' + overview.vehicle.country_code | translate
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="T + '.vehicle.class' | translate">{{
                T + '.enum.VEHICLE_CLASS.' + overview.vehicle.vehicle_class | translate
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="T + '.vehicle.engineCode' | translate">{{
                overview.vehicle.engine_code
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="T + '.vehicle.fuel' | translate"
                >{{ overview.vehicle.fuel_type }}
                {{ overview.vehicle.kw_power }}</nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="T + '.vehicle.firstRegistration' | translate">{{
                overview.vehicle.first_registration_date
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="T + '.vehicle.mileage' | translate">{{
                overview.vehicle.current_mileage_km
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="T + '.vehicle.customer' | translate">{{
                overview.vehicle.customer_name
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="T + '.vehicle.tireSizes' | translate">
                @for (size of overview.vehicle.approved_tire_sizes; track size) {
                  <nz-tag>{{ size }}</nz-tag>
                }
              </nz-descriptions-item>
            </nz-descriptions>
          </nz-card>

          <div>
            <nz-card [nzTitle]="T + '.vehicle.sectionInspection' | translate" class="section">
              <app-wts-inspection-badge
                [dueDate]="overview.inspection.due_date"
                [status]="overview.inspection.status"
                [days]="overview.inspection.days_left"
                [ruleCode]="overview.inspection.rule_code"
                [ruleLabelKey]="overview.inspection.rule_label_key"
                [country]="overview.inspection.country_code"
              ></app-wts-inspection-badge>
            </nz-card>

            <nz-card [nzTitle]="T + '.vehicle.sectionDeposits' | translate" class="section">
              @for (deposit of overview.active_deposits; track deposit.id) {
                <div class="deposit-line" [attr.data-test]="'deposit-' + deposit.deposit_code">
                  <strong>{{ deposit.deposit_code }}</strong>
                  <nz-tag [nzColor]="depositColor(deposit.status)">{{
                    T + '.enum.DEPOSIT_STATUS.' + deposit.status | translate
                  }}</nz-tag>
                  <span
                    >{{ T + '.enum.SEASON_TYPE.' + deposit.season_type | translate }} ·
                    {{ deposit.tire_size }}</span
                  >
                  @if (deposit.bin_barcode) {
                    <span class="hint"
                      >{{ T + '.deposit.bin' | translate }}: {{ deposit.bin_barcode }}</span
                    >
                  }
                  @for (warning of deposit.warnings; track $index) {
                    <nz-tag
                      [nzColor]="alertColor(warning.severity)"
                      [attr.title]="
                        alertText(warning.code)
                          | translate
                            : {
                                position: warning.position_code,
                                depth: warning.depth_mm,
                                threshold: warning.threshold_mm,
                              }
                      "
                    >
                      {{ warning.position_code }} {{ warning.depth_mm }}
                    </nz-tag>
                  }
                </div>
              } @empty {
                <nz-empty [nzNotFoundContent]="T + '.general.empty' | translate"></nz-empty>
              }
            </nz-card>

            <nz-card [nzTitle]="T + '.vehicle.sectionOrders' | translate" class="section">
              @for (order of overview.open_work_orders; track order.id) {
                <div class="deposit-line" [attr.data-test]="'order-' + order.order_number">
                  <a [routerLink]="['/workshop-tire-shop/work-orders', order.id]">{{
                    order.order_number
                  }}</a>
                  <nz-tag [nzColor]="workOrderColor(order.status)">{{
                    T + '.enum.WORK_ORDER_STATUS.' + order.status | translate
                  }}</nz-tag>
                  <span>{{ T + '.enum.BAY_TYPE.' + order.service_kind | translate }}</span>
                  @if (order.scheduled_start) {
                    <span class="hint">{{ order.scheduled_start | date: 'short' }}</span>
                  }
                </div>
              } @empty {
                <nz-empty [nzNotFoundContent]="T + '.general.empty' | translate"></nz-empty>
              }
            </nz-card>
          </div>
        </div>

        <nz-card class="section" [nzTitle]="T + '.vehicle.sectionHistory' | translate">
          <div class="actions">
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="new-entry"
              (click)="openEntry(overview.vehicle.current_mileage_km)"
            >
              {{ T + '.history.newEntry' | translate }}
            </button>
          </div>
          @if (overview.service_history.length === 0) {
            <p class="hint" data-test="history-empty">{{ T + '.history.empty' | translate }}</p>
          }
          <nz-timeline data-test="service-book">
            @for (entry of overview.service_history; track entry.id) {
              <nz-timeline-item [nzColor]="entry.entry_type === 'recall' ? 'red' : 'blue'">
                <div class="entry" [attr.data-test]="'entry-' + entry.id">
                  <strong>{{ entry.entry_date | date: 'mediumDate' }}</strong>
                  <nz-tag>{{
                    T + '.enum.SERVICE_ENTRY_TYPE.' + entry.entry_type | translate
                  }}</nz-tag>
                  @if (entry.mileage_km !== null) {
                    <span class="hint"
                      >{{ T + '.history.mileage' | translate }}: {{ entry.mileage_km }}</span
                    >
                  }
                  @if (entry.parts.length > 0) {
                    <div>
                      <span class="hint">{{ T + '.history.parts' | translate }}:</span>
                      @for (part of entry.parts; track $index) {
                        <nz-tag>{{ part.description }} {{ part.sku }} {{ part.quantity }}</nz-tag>
                      }
                    </div>
                  }
                  @if (entry.batch_lots.length > 0) {
                    <div>
                      <span class="hint">{{ T + '.history.batchLots' | translate }}:</span>
                      @for (lot of entry.batch_lots; track $index) {
                        <nz-tag
                          >{{ lot.description }} · {{ T + '.history.batchLot' | translate }}
                          {{ lot.batch_lot }}</nz-tag
                        >
                      }
                    </div>
                  }
                  @if (entry.technician_notes) {
                    <div>{{ entry.technician_notes }}</div>
                  }
                  @if (entry.next_deadlines.length > 0) {
                    <div>
                      <span class="hint">{{ T + '.history.nextDeadlines' | translate }}:</span>
                      @for (deadline of entry.next_deadlines; track $index) {
                        <nz-tag nzColor="gold"
                          >{{ deadline.label }} {{ deadline.due_date }}
                          {{ deadline.due_mileage_km }}</nz-tag
                        >
                      }
                    </div>
                  }
                </div>
              </nz-timeline-item>
            }
          </nz-timeline>
        </nz-card>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="entry() !== null"
      [nzTitle]="T + '.history.newEntry' | translate"
      [nzOkText]="T + '.btn.save' | translate"
      [nzCancelText]="T + '.btn.cancel' | translate"
      [nzWidth]="720"
      (nzOnOk)="saveEntry()"
      (nzOnCancel)="entry.set(null)"
    >
      <ng-container *nzModalContent>
        @if (entry(); as e) {
          <app-wts-feedback [feedback]="entryFeedback()"></app-wts-feedback>
          <div class="form-grid">
            <label class="field">
              <span>{{ T + '.history.entryDate' | translate }}</span>
              <nz-date-picker
                [ngModel]="e.date"
                (ngModelChange)="patch({ date: $event })"
                data-test="e-date"
              ></nz-date-picker>
            </label>
            <label class="field">
              <span>{{ T + '.history.entryType' | translate }}</span>
              <nz-select
                [ngModel]="e.type"
                (ngModelChange)="patch({ type: $event })"
                data-test="e-type"
              >
                @for (type of types; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="T + '.enum.SERVICE_ENTRY_TYPE.' + type | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.history.mileage' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [ngModel]="e.mileage"
                (ngModelChange)="patch({ mileage: $event })"
                data-test="e-mileage"
              ></nz-input-number>
            </label>
            <label class="field wide">
              <span>{{ T + '.history.technicianNotes' | translate }}</span>
              <textarea
                nz-input
                rows="3"
                data-test="e-notes"
                [ngModel]="e.notes"
                (ngModelChange)="patch({ notes: $event })"
              ></textarea>
            </label>
          </div>

          <h4 class="section-title">{{ T + '.history.parts' | translate }}</h4>
          @for (part of e.parts; track $index) {
            <div class="line-row">
              <input
                nz-input
                [attr.aria-label]="T + '.part.description' | translate"
                [ngModel]="part.description"
                (ngModelChange)="patchPart($index, { description: $event })"
              />
              <input
                nz-input
                [attr.aria-label]="T + '.part.sku' | translate"
                [ngModel]="part.sku"
                (ngModelChange)="patchPart($index, { sku: $event })"
              />
              <nz-input-number
                [nzMin]="0"
                [ngModel]="part.quantity"
                (ngModelChange)="patchPart($index, { quantity: $event })"
              ></nz-input-number>
              <button nz-button nzDanger nzSize="small" type="button" (click)="removePart($index)">
                {{ T + '.btn.delete' | translate }}
              </button>
            </div>
          }
          <button nz-button nzSize="small" type="button" data-test="e-add-part" (click)="addPart()">
            {{ T + '.btn.addLine' | translate }}
          </button>

          <h4 class="section-title">{{ T + '.history.batchLots' | translate }}</h4>
          @for (lot of e.lots; track $index) {
            <div class="line-row">
              <input
                nz-input
                [attr.aria-label]="T + '.part.description' | translate"
                [ngModel]="lot.description"
                (ngModelChange)="patchLot($index, { description: $event })"
              />
              <input
                nz-input
                [attr.aria-label]="T + '.history.batchLot' | translate"
                [ngModel]="lot.batch_lot"
                (ngModelChange)="patchLot($index, { batch_lot: $event })"
              />
              <button nz-button nzDanger nzSize="small" type="button" (click)="removeLot($index)">
                {{ T + '.btn.delete' | translate }}
              </button>
            </div>
          }
          <button nz-button nzSize="small" type="button" data-test="e-add-lot" (click)="addLot()">
            {{ T + '.btn.addLine' | translate }}
          </button>

          <h4 class="section-title">{{ T + '.history.nextDeadlines' | translate }}</h4>
          @for (deadline of e.deadlines; track $index) {
            <div class="line-row">
              <input
                nz-input
                [attr.aria-label]="T + '.history.deadlineLabel' | translate"
                [ngModel]="deadline.label"
                (ngModelChange)="patchDeadline($index, { label: $event })"
              />
              <nz-date-picker
                [attr.aria-label]="T + '.history.dueDate' | translate"
                [ngModel]="deadline.dueDate"
                (ngModelChange)="patchDeadline($index, { dueDate: $event })"
              ></nz-date-picker>
              <nz-input-number
                [nzMin]="0"
                [attr.aria-label]="T + '.history.dueMileage' | translate"
                [ngModel]="deadline.dueMileage"
                (ngModelChange)="patchDeadline($index, { dueMileage: $event })"
              ></nz-input-number>
              <button
                nz-button
                nzDanger
                nzSize="small"
                type="button"
                (click)="removeDeadline($index)"
              >
                {{ T + '.btn.delete' | translate }}
              </button>
            </div>
          }
          <button
            nz-button
            nzSize="small"
            type="button"
            data-test="e-add-deadline"
            (click)="addDeadline()"
          >
            {{ T + '.btn.addLine' | translate }}
          </button>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class WtsVehicleDetailComponent implements OnInit {
  protected readonly store = inject(WtsVehicleDetailStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly T = T;
  protected readonly types = WTS_SERVICE_ENTRY_TYPES;
  protected readonly depositColor = depositColor;
  protected readonly workOrderColor = workOrderColor;
  protected readonly alertColor = alertColor;
  protected readonly feedback = signal<WtsFeedback | null>(null);
  protected readonly entryFeedback = signal<WtsFeedback | null>(null);
  protected readonly entry = signal<EntryForm | null>(null);
  protected readonly vehicleId = computed(() => this.route.snapshot.paramMap.get('id') ?? '');

  ngOnInit(): void {
    void this.store.load(this.vehicleId());
  }

  protected alertText(code: string): string {
    return alertKey(code);
  }

  protected openEntry(mileage: number | null): void {
    this.entryFeedback.set(null);
    this.entry.set(blankEntry(mileage));
  }

  protected patch(change: Partial<EntryForm>): void {
    this.entry.update((form) => (form ? { ...form, ...change } : form));
  }

  protected addPart(): void {
    this.patch({
      parts: [...(this.entry()?.parts ?? []), { description: '', sku: null, quantity: 1 }],
    });
  }

  protected patchPart(index: number, change: Partial<WtsServiceEntryPart>): void {
    this.patch({
      parts: (this.entry()?.parts ?? []).map((part, at) =>
        at === index ? { ...part, ...change } : part,
      ),
    });
  }

  protected removePart(index: number): void {
    this.patch({ parts: (this.entry()?.parts ?? []).filter((_, at) => at !== index) });
  }

  protected addLot(): void {
    this.patch({ lots: [...(this.entry()?.lots ?? []), { description: '', batch_lot: '' }] });
  }

  protected patchLot(index: number, change: Partial<WtsServiceEntryLot>): void {
    this.patch({
      lots: (this.entry()?.lots ?? []).map((lot, at) =>
        at === index ? { ...lot, ...change } : lot,
      ),
    });
  }

  protected removeLot(index: number): void {
    this.patch({ lots: (this.entry()?.lots ?? []).filter((_, at) => at !== index) });
  }

  protected addDeadline(): void {
    this.patch({
      deadlines: [
        ...(this.entry()?.deadlines ?? []),
        { label: '', dueDate: null, dueMileage: null },
      ],
    });
  }

  protected patchDeadline(index: number, change: Partial<EntryForm['deadlines'][number]>): void {
    this.patch({
      deadlines: (this.entry()?.deadlines ?? []).map((deadline, at) =>
        at === index ? { ...deadline, ...change } : deadline,
      ),
    });
  }

  protected removeDeadline(index: number): void {
    this.patch({ deadlines: (this.entry()?.deadlines ?? []).filter((_, at) => at !== index) });
  }

  protected async saveEntry(): Promise<void> {
    const e = this.entry();
    if (!e) {
      return;
    }
    const deadlines: WtsServiceDeadline[] = e.deadlines
      .filter((deadline) => deadline.label.trim() !== '')
      .map((deadline) => ({
        label: deadline.label.trim(),
        due_date: deadline.dueDate ? ymd(deadline.dueDate) : null,
        due_mileage_km: deadline.dueMileage,
      }));
    const payload: WtsServiceEntryPayload = {
      entry_date: e.date ? ymd(e.date) : null,
      mileage_km: e.mileage,
      entry_type: e.type,
      parts: e.parts.filter((part) => part.description.trim() !== ''),
      batch_lots: e.lots.filter(
        (lot) => lot.description.trim() !== '' && lot.batch_lot.trim() !== '',
      ),
      technician_notes: blankToNull(e.notes),
      next_deadlines: deadlines,
    };
    const outcome = await this.store.addEntry(this.vehicleId(), payload);
    if (outcome.ok) {
      this.entry.set(null);
      this.feedback.set(feedbackOf(outcome, `${T}.message.history_saved`));
    } else {
      this.entryFeedback.set(feedbackOf(outcome, ''));
    }
  }
}
