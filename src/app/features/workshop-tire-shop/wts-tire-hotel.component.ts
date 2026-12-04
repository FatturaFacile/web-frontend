import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  WTS_DEPOSIT_STATUSES,
  WTS_RIM_TYPES,
  WTS_SEASONS,
  WtsCheckInPayload,
  WtsDeposit,
  WtsDepositStatus,
  WtsRimType,
  WtsSeason,
  WtsVehicle,
  WtsWheel,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  WtsLookupStore,
  WtsTireHotelStore,
  WtsWarehouseMapStore,
} from './workshop-tire-shop.stores';
import {
  alertColor,
  allBins,
  blankToNull,
  canMove,
  depositColor,
  depthField,
  depthsOf,
  feedbackOf,
  T,
  treadAlerts,
  WHEEL_ORDER,
  WtsDepths,
  WtsFeedback,
  WtsOutcome,
  wheelSeverity,
} from './workshop-tire-shop.util';
import { WtsContactSelectComponent } from './wts-contact-select.component';
import { WtsDepositDocumentsComponent } from './wts-deposit-documents.component';
import { WtsFeedbackComponent } from './wts-feedback.component';
import { WtsTireWidgetComponent } from './wts-tire-widget.component';
import { WtsVehicleSelectComponent } from './wts-vehicle-select.component';

interface CheckInForm {
  vehicleId: string | null;
  customerId: string | null;
  season: WtsSeason;
  size: string;
  brand: string;
  model: string;
  dot: string;
  depths: WtsDepths;
  withRims: boolean;
  rimType: WtsRimType;
  rimNotes: string;
  tariffId: string | null;
  binId: string | null;
  notes: string;
}

function blankCheckIn(vehicleId: string | null = null): CheckInForm {
  return {
    vehicleId,
    customerId: null,
    season: 'winter',
    size: '',
    brand: '',
    model: '',
    dot: '',
    depths: { fl: null, fr: null, rl: null, rr: null },
    withRims: false,
    rimType: 'none',
    rimNotes: '',
    tariffId: null,
    binId: null,
    notes: '',
  };
}

/**
 * Tire hotel: the stored sets with their filters, the check-in drawer with the four-corner tread widget (live alerts), the labels and the receipt
 * of a set, and the actions that move a set through its life (picking, preparation, check-out, return to the rack, disposal).
 */
@Component({
  selector: 'app-wts-tire-hotel',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsContactSelectComponent,
    WtsDepositDocumentsComponent,
    WtsFeedbackComponent,
    WtsTireWidgetComponent,
    WtsVehicleSelectComponent,
  ],
  providers: [WtsTireHotelStore, WtsWarehouseMapStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_TIRE_HOTEL' | translate"></app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>

    <nz-card class="section">
      <div class="toolbar">
        <label class="field grow">
          <span>{{ T + '.btn.search' | translate }}</span>
          <input
            nz-input
            data-test="deposit-search"
            [placeholder]="T + '.vehicle.plate' | translate"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            (keyup.enter)="reload()"
          />
        </label>
        <label class="field">
          <span>{{ T + '.deposit.season' | translate }}</span>
          <nz-select
            nzAllowClear
            class="wts-select"
            data-test="season-filter"
            [ngModel]="season()"
            (ngModelChange)="season.set($event ?? null); reload()"
          >
            @for (item of seasons; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="T + '.enum.SEASON_TYPE.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field">
          <span>{{ T + '.general.status' | translate }}</span>
          <nz-select
            nzAllowClear
            class="wts-select"
            data-test="status-filter"
            [ngModel]="status()"
            (ngModelChange)="status.set($event ?? null); reload()"
          >
            @for (item of statuses; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="T + '.enum.DEPOSIT_STATUS.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <button nz-button type="button" data-test="deposit-reload" (click)="reload()">
          {{ T + '.btn.search' | translate }}
        </button>
        <a nz-button routerLink="/workshop-tire-shop/warehouse-map">{{
          'NAV.WTS_WAREHOUSE_MAP' | translate
        }}</a>
        <a nz-button routerLink="/workshop-tire-shop/picking">{{
          'NAV.WTS_PICKING' | translate
        }}</a>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="new-deposit"
          (click)="openCheckIn(null)"
        >
          {{ T + '.btn.newDeposit' | translate }}
        </button>
      </div>

      <nz-spin [nzSpinning]="store.loading()">
        <nz-table
          #table
          nzSize="small"
          data-test="deposits"
          [nzFrontPagination]="false"
          [nzData]="store.deposits()"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageSize]="store.meta()?.per_page ?? 25"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          (nzPageIndexChange)="page($event)"
        >
          <thead>
            <tr>
              <th>{{ T + '.deposit.code' | translate }}</th>
              <th>{{ T + '.vehicle.plate' | translate }}</th>
              <th>{{ T + '.general.customer' | translate }}</th>
              <th>{{ T + '.deposit.season' | translate }}</th>
              <th>{{ T + '.deposit.size' | translate }}</th>
              <th>{{ T + '.deposit.tread' | translate }}</th>
              <th>{{ T + '.deposit.bin' | translate }}</th>
              <th>{{ T + '.general.status' | translate }}</th>
              <th>{{ T + '.general.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (deposit of table.data; track deposit.id) {
              <tr [attr.data-test]="'deposit-' + deposit.deposit_code">
                <td>{{ deposit.deposit_code }}</td>
                <td>{{ deposit.license_plate }}</td>
                <td>{{ deposit.customer_name }}</td>
                <td>{{ T + '.enum.SEASON_TYPE.' + deposit.season_type | translate }}</td>
                <td>{{ deposit.tire_size }}</td>
                <td>
                  @for (wheel of wheels; track wheel) {
                    <nz-tag
                      [nzColor]="depthColor(deposit, wheel)"
                      [attr.data-wheel]="wheel"
                      [attr.data-severity]="depthSeverity(deposit, wheel)"
                      [attr.title]="T + '.position.' + wheel | translate"
                      >{{ depth(deposit, wheel) }}</nz-tag
                    >
                  }
                </td>
                <td>{{ deposit.bin_barcode }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(deposit.status)">{{
                    T + '.enum.DEPOSIT_STATUS.' + deposit.status | translate
                  }}</nz-tag>
                  @if (deposit.picking_due_at) {
                    <small class="hint">{{ deposit.picking_due_at | date: 'short' }}</small>
                  }
                </td>
                <td class="actions">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'docs-' + deposit.deposit_code"
                    (click)="documents(deposit)"
                  >
                    {{ T + '.deposit.labels' | translate }}
                  </button>
                  @if (can(deposit, 'picking_requested')) {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'picking-' + deposit.deposit_code"
                      (click)="
                        act(store.requestPicking(deposit.id), T + '.message.picking_requested')
                      "
                    >
                      {{ T + '.btn.requestPicking' | translate }}
                    </button>
                  }
                  @if (can(deposit, 'prepared_for_bay')) {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'prepare-' + deposit.deposit_code"
                      (click)="act(store.prepare(deposit.id), T + '.message.deposit_prepared')"
                    >
                      {{ T + '.btn.markPrepared' | translate }}
                    </button>
                  }
                  @if (can(deposit, 'checked_out')) {
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      type="button"
                      [attr.data-test]="'checkout-' + deposit.deposit_code"
                      (click)="act(store.checkOut(deposit.id), T + '.message.deposit_checked_out')"
                    >
                      {{ T + '.btn.checkOut' | translate }}
                    </button>
                  }
                  @if (
                    deposit.status === 'picking_requested' || deposit.status === 'prepared_for_bay'
                  ) {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'return-' + deposit.deposit_code"
                      (click)="act(store.returnToRack(deposit.id), T + '.message.deposit_returned')"
                    >
                      {{ T + '.btn.returnToRack' | translate }}
                    </button>
                  }
                  @if (can(deposit, 'disposed')) {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      nz-popconfirm
                      [attr.data-test]="'dispose-' + deposit.deposit_code"
                      [nzPopconfirmTitle]="T + '.deposit.confirmDispose' | translate"
                      [nzOkText]="T + '.btn.confirm' | translate"
                      [nzCancelText]="T + '.btn.cancel' | translate"
                      (nzOnConfirm)="
                        act(store.dispose(deposit.id), T + '.message.deposit_disposed')
                      "
                    >
                      {{ T + '.btn.dispose' | translate }}
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="9">{{ T + '.general.noResults' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>
    </nz-card>

    <nz-drawer
      [nzVisible]="form() !== null"
      [nzTitle]="T + '.deposit.drawerTitle' | translate"
      [nzWidth]="720"
      (nzOnClose)="form.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (form(); as f) {
          <app-wts-feedback [feedback]="formFeedback()"></app-wts-feedback>
          <div class="form-grid" data-test="checkin-form">
            <div class="field">
              <span>{{ T + '.order.vehicle' | translate }}</span>
              <app-wts-vehicle-select
                inputId="wts-checkin-vehicle"
                [value]="f.vehicleId"
                (valueChange)="patch({ vehicleId: $event })"
                (vehicleChange)="vehiclePicked($event)"
              ></app-wts-vehicle-select>
            </div>
            <div class="field">
              <span>{{ T + '.general.customer' | translate }}</span>
              <app-wts-contact-select
                inputId="wts-checkin-customer"
                [value]="f.customerId"
                (valueChange)="patch({ customerId: $event })"
              ></app-wts-contact-select>
            </div>
            <label class="field">
              <span>{{ T + '.deposit.season' | translate }}</span>
              <nz-select
                [ngModel]="f.season"
                (ngModelChange)="patch({ season: $event })"
                data-test="c-season"
              >
                @for (item of seasons; track item) {
                  <nz-option
                    [nzValue]="item"
                    [nzLabel]="T + '.enum.SEASON_TYPE.' + item | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.deposit.size' | translate }}</span>
              <input
                nz-input
                data-test="c-size"
                [ngModel]="f.size"
                (ngModelChange)="patch({ size: $event })"
              />
              @if (approvedSizes().length > 0) {
                <span class="size-picks">
                  @for (size of approvedSizes(); track size) {
                    <nz-tag class="pick" (click)="patch({ size })">{{ size }}</nz-tag>
                  }
                </span>
              }
            </label>
            <label class="field">
              <span>{{ T + '.deposit.brand' | translate }}</span>
              <input
                nz-input
                data-test="c-brand"
                [ngModel]="f.brand"
                (ngModelChange)="patch({ brand: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.deposit.model' | translate }}</span>
              <input nz-input [ngModel]="f.model" (ngModelChange)="patch({ model: $event })" />
            </label>
            <label class="field">
              <span>{{ T + '.deposit.dot' | translate }}</span>
              <input
                nz-input
                maxlength="12"
                [ngModel]="f.dot"
                (ngModelChange)="patch({ dot: $event })"
              />
            </label>
            <label class="field">
              <span>{{ T + '.deposit.withRims' | translate }}</span>
              <nz-switch
                [ngModel]="f.withRims"
                (ngModelChange)="patch({ withRims: $event, rimType: $event ? 'alloy' : 'none' })"
                data-test="c-rims"
              ></nz-switch>
            </label>
            @if (f.withRims) {
              <label class="field">
                <span>{{ T + '.deposit.rimType' | translate }}</span>
                <nz-select
                  [ngModel]="f.rimType"
                  (ngModelChange)="patch({ rimType: $event })"
                  data-test="c-rim-type"
                >
                  @for (item of rimTypes; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="T + '.enum.RIM_TYPE.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field wide">
                <span>{{ T + '.deposit.rimNotes' | translate }}</span>
                <textarea
                  nz-input
                  rows="2"
                  [ngModel]="f.rimNotes"
                  (ngModelChange)="patch({ rimNotes: $event })"
                ></textarea>
              </label>
            }
            <label class="field">
              <span>{{ T + '.deposit.tariff' | translate }}</span>
              <nz-select
                nzAllowClear
                [ngModel]="f.tariffId"
                (ngModelChange)="patch({ tariffId: $event ?? null })"
                data-test="c-tariff"
              >
                @for (tariff of tariffs(); track tariff.id) {
                  <nz-option
                    [nzValue]="tariff.id"
                    [nzLabel]="tariff.code + ' · ' + tariff.fee_amount + ' ' + tariff.currency"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ T + '.deposit.bin' | translate }}</span>
              <nz-select
                nzAllowClear
                nzShowSearch
                [nzPlaceHolder]="T + '.deposit.binAuto' | translate"
                [ngModel]="f.binId"
                (ngModelChange)="patch({ binId: $event ?? null })"
                data-test="c-bin"
              >
                @for (bin of freeBins(); track bin.id) {
                  <nz-option [nzValue]="bin.id" [nzLabel]="bin.barcode ?? bin.code"></nz-option>
                }
              </nz-select>
            </label>
          </div>

          <h4 class="section-title">{{ T + '.deposit.tread' | translate }}</h4>
          <app-wts-tire-widget
            [depths]="f.depths"
            [season]="f.season"
            [thresholds]="lookup.tread()"
            (depthsChange)="patch({ depths: $event })"
          ></app-wts-tire-widget>

          <label class="field gap">
            <span>{{ T + '.general.notes' | translate }}</span>
            <textarea
              nz-input
              rows="2"
              [ngModel]="f.notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>

          <div class="actions gap">
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="checkin-save"
              [nzLoading]="store.saving()"
              [disabled]="!formValid()"
              (click)="checkIn()"
            >
              {{ T + '.btn.checkIn' | translate }}
            </button>
            <button nz-button type="button" (click)="form.set(null)">
              {{ T + '.btn.cancel' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="docsOpen()"
      [nzTitle]="T + '.deposit.labels' | translate"
      [nzWidth]="900"
      [nzFooter]="null"
      (nzOnCancel)="closeDocs()"
    >
      <ng-container *nzModalContent>
        @if (store.checkIn(); as result) {
          <nz-alert
            nzShowIcon
            nzType="success"
            data-test="checked-in"
            [nzMessage]="
              T + '.deposit.checkedInDone' | translate: { code: result.deposit.deposit_code }
            "
          ></nz-alert>
          @for (warning of result.warnings; track $index) {
            <nz-alert
              class="gap"
              nzShowIcon
              data-test="checkin-warning"
              [nzType]="warning.severity === 'danger' ? 'error' : 'warning'"
              [nzMessage]="warning.message"
            ></nz-alert>
          }
        }
        <app-wts-deposit-documents
          class="gap"
          [labels]="store.labels()"
          [receiptHtml]="store.receiptHtml()"
          [depositCode]="docsCode()"
        ></app-wts-deposit-documents>
        <div class="actions gap">
          <button nz-button type="button" (click)="closeDocs()">
            {{ T + '.btn.close' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class WtsTireHotelComponent implements OnInit {
  protected readonly store = inject(WtsTireHotelStore);
  protected readonly lookup = inject(WtsLookupStore);
  private readonly mapStore = inject(WtsWarehouseMapStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly T = T;
  protected readonly seasons = WTS_SEASONS;
  protected readonly statuses = WTS_DEPOSIT_STATUSES;
  protected readonly rimTypes = WTS_RIM_TYPES;
  protected readonly wheels = WHEEL_ORDER;
  protected readonly statusColor = depositColor;
  protected readonly alertColor = alertColor;

  protected readonly search = signal('');
  protected readonly season = signal<WtsSeason | null>(null);
  protected readonly status = signal<WtsDepositStatus | null>(null);
  protected readonly feedback = signal<WtsFeedback | null>(null);
  protected readonly formFeedback = signal<WtsFeedback | null>(null);
  protected readonly form = signal<CheckInForm | null>(null);
  protected readonly approvedSizes = signal<string[]>([]);
  protected readonly docsOpen = signal(false);
  protected readonly docsCode = signal('labels');

  protected readonly tariffs = computed(() => {
    const season = this.form()?.season;
    return this.lookup
      .tariffs()
      .filter(
        (tariff) =>
          tariff.is_active && (tariff.season === season || tariff.season === 'all_season'),
      );
  });
  protected readonly freeBins = computed(() =>
    allBins(this.mapStore.map()).filter((bin) => !bin.is_locked && bin.free > 0),
  );
  protected readonly formValid = computed(() => {
    const f = this.form();
    return f !== null && f.vehicleId !== null && f.size.trim() !== '';
  });

  ngOnInit(): void {
    void this.lookup.load();
    void this.store.load();
    const vehicle = this.route.snapshot.queryParamMap.get('checkIn');
    if (vehicle) {
      this.openCheckIn(vehicle);
    }
  }

  protected reload(): Promise<void> {
    return this.store.load({
      ...this.store.filters(),
      search: this.search().trim(),
      season_type: this.season() ?? '',
      status: this.status() ?? '',
      page: 1,
    });
  }

  protected page(index: number): Promise<void> {
    return this.store.load({ ...this.store.filters(), page: index });
  }

  protected can(deposit: WtsDeposit, target: WtsDepositStatus): boolean {
    return canMove(deposit, target);
  }

  protected depth(deposit: WtsDeposit, wheel: WtsWheel): string {
    const value = deposit[depthField(wheel)];
    return value === null ? '-' : value.toFixed(1);
  }

  /** Severity of the tread of a corner from the same thresholds as the check-in widget. */
  protected depthSeverity(deposit: WtsDeposit, wheel: WtsWheel): string | null {
    return wheelSeverity(
      treadAlerts(depthsOf(deposit), deposit.season_type, this.lookup.tread()),
      wheel,
    );
  }

  protected depthColor(deposit: WtsDeposit, wheel: WtsWheel): string {
    const severity = this.depthSeverity(deposit, wheel);
    return severity === 'danger' || severity === 'warning' ? alertColor(severity) : 'default';
  }

  protected async act(work: Promise<WtsOutcome>, successKey: string): Promise<void> {
    this.feedback.set(feedbackOf(await work, successKey));
  }

  protected openCheckIn(vehicleId: string | null): void {
    this.formFeedback.set(null);
    this.approvedSizes.set([]);
    this.form.set(blankCheckIn(vehicleId));
    void this.mapStore.load();
  }

  protected patch(change: Partial<CheckInForm>): void {
    this.form.update((form) => (form ? { ...form, ...change } : form));
  }

  /** Picking a vehicle prefills the customer and offers the homologated tire sizes. */
  protected vehiclePicked(vehicle: WtsVehicle | null): void {
    this.approvedSizes.set(vehicle?.approved_tire_sizes ?? []);
    if (vehicle?.customer_id) {
      this.patch({ customerId: vehicle.customer_id });
    }
  }

  protected async checkIn(): Promise<void> {
    const f = this.form();
    if (!f || !f.vehicleId || !this.formValid()) {
      return;
    }
    const payload: WtsCheckInPayload = {
      vehicle_id: f.vehicleId,
      customer_id: f.customerId,
      season_type: f.season,
      tire_size: f.size.trim(),
      tire_brand: blankToNull(f.brand),
      tire_model: blankToNull(f.model),
      dot_code: blankToNull(f.dot),
      tread_depth_fl_mm: f.depths.fl,
      tread_depth_fr_mm: f.depths.fr,
      tread_depth_rl_mm: f.depths.rl,
      tread_depth_rr_mm: f.depths.rr,
      with_rims: f.withRims,
      rim_type: f.withRims ? f.rimType : 'none',
      rim_condition_notes: blankToNull(f.rimNotes),
      storage_fee_tariff_id: f.tariffId,
      warehouse_location_bin_id: f.binId,
      notes: blankToNull(f.notes),
    };
    const outcome = await this.store.checkInSet(payload);
    if (outcome.ok) {
      this.form.set(null);
      this.docsCode.set(this.store.checkIn()?.deposit.deposit_code ?? 'labels');
      this.docsOpen.set(true);
    } else {
      this.formFeedback.set(feedbackOf(outcome, ''));
    }
  }

  protected async documents(deposit: WtsDeposit): Promise<void> {
    const outcome = await this.store.openDocuments(deposit);
    if (outcome.ok) {
      this.docsCode.set(deposit.deposit_code);
      this.docsOpen.set(true);
    } else {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected closeDocs(): void {
    this.docsOpen.set(false);
    this.store.closeDocuments();
  }
}
