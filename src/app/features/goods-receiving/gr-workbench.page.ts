import { Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { GoodsReceivingApiService } from '@data-access/goods-receiving/goods-receiving-api.service';
import {
  GoodsReceipt,
  GR_PACKAGE_CONDITIONS,
  GrLocationOption,
  GrLookupOption,
  GrPackageCondition,
  PoLookupResult,
} from '@domain/goods-receiving/goods-receiving.models';
import { AutofocusDirective, DateFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { toIsoDate } from '@shared/utils/iso-date';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { catchError, map, Observable, of, switchMap, tap } from 'rxjs';
import { formatQuantity, packageKey, postNotice } from './goods-receiving.labels';
import { GrProblem, problemOf } from './goods-receiving.problem';
import {
  acceptedQuantity,
  buildPayload,
  classifyScanInput,
  isActiveLine,
  linesFromLookup,
  linesFromReceipt,
  lineTolerance,
  needsTracking,
  TrackingDraft,
  validateWorkbench,
  WorkbenchHeader,
  WorkbenchLine,
} from './goods-receiving-workbench.util';
import { GrProblemAlertComponent } from './gr-problem-alert.component';
import { GrToleranceBadgeComponent } from './gr-tolerance-badge.component';
import { GrTrackingDrawerComponent } from './gr-tracking-drawer.component';

/** The purchase order a receipt is booked against. */
interface OrderSummary {
  id: string;
  number: string;
  supplierName: string;
}

const DETAIL_URL = '/procurement/goods-receiving';

/**
 * Receiving workbench (create or edit a draft): a scan / lookup bar finds the purchase order, the header takes the delivery
 * note and package data and the lines table takes the received quantities with the live tolerance badge. Lot and serial data go in the drawer.
 */
@Component({
  selector: 'app-gr-workbench-page',
  imports: [
    AutofocusDirective,
    DateFormatPipe,
    FormsModule,
    GrProblemAlertComponent,
    GrToleranceBadgeComponent,
    GrTrackingDrawerComponent,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="(receiptId() ? 'GR.WORKBENCH.EDIT_TITLE' : 'GR.WORKBENCH.TITLE') | translate"
      [subtitle]="'GR.WORKBENCH.SUBTITLE' | translate"
    />

    <app-gr-problem-alert [problem]="problem()" />

    @if (!receiptId()) {
      <form class="scan" (ngSubmit)="scan()">
        <label for="gr-scan">{{ 'GR.SCAN.LABEL' | translate }}</label>
        <div class="scan-row">
          <input
            nz-input
            appAutofocus
            #scanInput
            id="gr-scan"
            autocomplete="off"
            [formControl]="scanControl"
            [placeholder]="'GR.SCAN.PLACEHOLDER' | translate"
            (keydown)="onScanKey($event)"
            data-testid="scan-input"
          />
          <button nz-button nzType="primary" type="submit" [disabled]="lookupBusy()" data-testid="scan-button">
            <span nz-icon nzType="search"></span>{{ 'GR.SCAN.SEARCH' | translate }}
          </button>
        </div>
      </form>
    }

    @if (matches().length > 1) {
      <nz-table nzSize="small" [nzData]="matches()" [nzShowPagination]="false" data-testid="po-matches">
        <thead>
          <tr>
            <th>{{ 'GR.FIELD.PO_NUMBER' | translate }}</th>
            <th>{{ 'GR.FIELD.SUPPLIER' | translate }}</th>
            <th>{{ 'GR.FIELD.EXPECTED_DELIVERY' | translate }}</th>
            <th><span class="sr-only">{{ 'GR.COL.ACTIONS' | translate }}</span></th>
          </tr>
        </thead>
        <tbody>
          @for (match of matches(); track match.purchase_order_id) {
            <tr data-testid="po-match">
              <td>{{ match.po_number }}</td>
              <td>{{ match.supplier_name }}</td>
              <td>{{ match.expected_delivery_date | appDate: 'shortDate' }}</td>
              <td>
                <button nz-button nzSize="small" nzType="primary" type="button" (click)="selectOrder(match)">
                  {{ 'GR.ACTION.SELECT' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    @if (order(); as current) {
      <section class="summary" data-testid="order-summary">
        <span>{{ 'GR.FIELD.PO_NUMBER' | translate }}: <strong>{{ current.number }}</strong></span>
        <span>{{ 'GR.FIELD.SUPPLIER' | translate }}: <strong>{{ current.supplierName }}</strong></span>
      </section>

      <form class="header" [formGroup]="form" data-testid="header-form">
        <div>
          <label for="gr-h-warehouse">{{ 'GR.FIELD.WAREHOUSE' | translate }} *</label>
          <nz-select nzId="gr-h-warehouse" formControlName="warehouseId" nzShowSearch [nzPlaceHolder]="'GR.FIELD.WAREHOUSE' | translate">
            @for (warehouse of warehouses(); track warehouse.id) {
              <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.name" />
            }
          </nz-select>
        </div>
        <div>
          <label for="gr-h-ddt">{{ 'GR.FIELD.DDT_NUMBER' | translate }}</label>
          <input nz-input id="gr-h-ddt" formControlName="supplierDdtNumber" />
        </div>
        <div>
          <label for="gr-h-ddt-date">{{ 'GR.FIELD.DDT_DATE' | translate }}</label>
          <nz-date-picker nzId="gr-h-ddt-date" formControlName="supplierDdtDate" />
        </div>
        <div>
          <label for="gr-h-arrival">{{ 'GR.FIELD.ARRIVAL_DATE' | translate }}</label>
          <nz-date-picker nzId="gr-h-arrival" formControlName="physicalArrivalDate" />
        </div>
        <div>
          <label for="gr-h-carrier">{{ 'GR.FIELD.CARRIER' | translate }}</label>
          <input nz-input id="gr-h-carrier" formControlName="carrierName" />
        </div>
        <div>
          <label for="gr-h-tracking">{{ 'GR.FIELD.TRACKING_NUMBER' | translate }}</label>
          <input nz-input id="gr-h-tracking" formControlName="trackingNumber" />
        </div>
        <div>
          <label for="gr-h-packages">{{ 'GR.FIELD.PACKAGE_COUNT' | translate }}</label>
          <nz-input-number nzId="gr-h-packages" formControlName="packageCount" [nzMin]="0" [nzPrecision]="0" />
        </div>
        <div>
          <label for="gr-h-condition">{{ 'GR.FIELD.PACKAGE_CONDITION' | translate }}</label>
          <nz-select nzId="gr-h-condition" formControlName="packageCondition">
            @for (condition of conditions; track condition) {
              <nz-option [nzValue]="condition" [nzLabel]="packageKey(condition) | translate" />
            }
          </nz-select>
        </div>
        <div class="wide">
          <label for="gr-h-condition-notes">
            {{ 'GR.FIELD.PACKAGE_NOTES' | translate }}
            @if (notesRequired()) {
              *
            }
          </label>
          <textarea
            nz-input
            id="gr-h-condition-notes"
            rows="2"
            formControlName="packageConditionNotes"
            [attr.aria-required]="notesRequired()"
            data-testid="package-notes"
          ></textarea>
        </div>
        <div class="wide">
          <label for="gr-h-notes">{{ 'GR.FIELD.NOTES' | translate }}</label>
          <textarea nz-input id="gr-h-notes" rows="2" formControlName="notes"></textarea>
        </div>
      </form>

      <nz-table
        #lineTable
        nzSize="small"
        [nzData]="lineViews()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '1400px' }"
        data-testid="lines-table"
      >
        <thead>
          <tr>
            <th>{{ 'GR.COL.SKU' | translate }}</th>
            <th>{{ 'GR.COL.DESCRIPTION' | translate }}</th>
            <th class="num">{{ 'GR.COL.ORDERED' | translate }}</th>
            <th class="num">{{ 'GR.COL.PREVIOUSLY_RECEIVED' | translate }}</th>
            <th class="num">{{ 'GR.COL.REMAINING' | translate }}</th>
            <th>{{ 'GR.COL.RECEIVED' | translate }}</th>
            <th>{{ 'GR.COL.REJECTED' | translate }}</th>
            <th>{{ 'GR.COL.FINAL_DELIVERY' | translate }}</th>
            <th>{{ 'GR.COL.TOLERANCE' | translate }}</th>
            <th>{{ 'GR.COL.QC' | translate }}</th>
            <th>{{ 'GR.COL.DESTINATION' | translate }}</th>
            <th>{{ 'GR.COL.TRACKING' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (view of lineTable.data; track view.line.purchaseOrderLineId) {
            <tr data-testid="line-row">
              <td>{{ view.line.sku }}</td>
              <td>{{ view.line.description }}</td>
              <td class="num">{{ quantityText(view.line.orderedQuantity) }} {{ view.line.uom }}</td>
              <td class="num">{{ quantityText(view.line.previouslyReceivedQuantity) }}</td>
              <td class="num">{{ quantityText(view.line.remainingQuantity) }}</td>
              <td class="qty">
                <nz-input-number
                  [nzMin]="0"
                  [attr.aria-label]="'GR.COL.RECEIVED' | translate"
                  [ngModel]="view.line.receivedQuantity"
                  (ngModelChange)="patchLine(view.line.purchaseOrderLineId, { receivedQuantity: $event ?? 0 })"
                />
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  nz-tooltip
                  [nzTooltipTitle]="'GR.ACTION.RECEIVE_REMAINING' | translate"
                  [attr.aria-label]="'GR.ACTION.RECEIVE_REMAINING' | translate"
                  [disabled]="view.line.remainingQuantity <= 0"
                  (click)="receiveRemaining(view.line.purchaseOrderLineId)"
                  data-testid="receive-all"
                >
                  <span nz-icon nzType="check"></span>
                </button>
              </td>
              <td>
                <nz-input-number
                  [nzMin]="0"
                  [attr.aria-label]="'GR.COL.REJECTED' | translate"
                  [ngModel]="view.line.rejectedQuantity"
                  (ngModelChange)="patchLine(view.line.purchaseOrderLineId, { rejectedQuantity: $event ?? 0 })"
                />
              </td>
              <td>
                <nz-switch
                  nzSize="small"
                  [attr.aria-label]="'GR.COL.FINAL_DELIVERY' | translate"
                  [ngModel]="view.line.isFinalDelivery"
                  (ngModelChange)="patchLine(view.line.purchaseOrderLineId, { isFinalDelivery: $event })"
                />
              </td>
              <td>
                @if (view.active) {
                  <app-gr-tolerance-badge [status]="view.tolerance.status" [variancePct]="view.tolerance.variancePct" />
                }
              </td>
              <td>
                @if (view.line.requiresQualityControl) {
                  <span
                    nz-icon
                    nzType="safety-certificate"
                    nz-tooltip
                    [nzTooltipTitle]="'GR.QC.MANDATORY' | translate"
                    role="img"
                    [attr.aria-label]="'GR.QC.MANDATORY' | translate"
                    data-testid="qc-icon"
                  ></span>
                }
              </td>
              <td class="location">
                <nz-select
                  nzAllowClear
                  nzShowSearch
                  [attr.aria-label]="'GR.COL.DESTINATION' | translate"
                  [nzPlaceHolder]="'GR.COL.DESTINATION' | translate"
                  [ngModel]="view.line.destinationLocationId"
                  (ngModelChange)="patchLine(view.line.purchaseOrderLineId, { destinationLocationId: $event })"
                >
                  @for (location of locations(); track location.id) {
                    <nz-option [nzValue]="location.id" [nzLabel]="location.code" />
                  }
                </nz-select>
              </td>
              <td>
                @if (view.needsTracking) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [disabled]="view.accepted === 0"
                    (click)="trackingLineId.set(view.line.purchaseOrderLineId)"
                    data-testid="open-tracking"
                  >
                    {{ 'GR.ACTION.TRACKING' | translate }} ({{ view.line.trackingRows.length }})
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      @if (issues().length > 0) {
        <nz-alert class="issues" nzType="warning" nzShowIcon [nzMessage]="issuesMessage" data-testid="issues" />
        <ng-template #issuesMessage>
          <ul class="issue-list">
            @for (issue of issues(); track $index) {
              <li>{{ issue.key | translate: issue.params }}</li>
            }
          </ul>
        </ng-template>
      }

      <div class="footer">
        <a nz-button routerLink="/procurement/goods-receiving">{{ 'GR.ACTION.CANCEL' | translate }}</a>
        <button nz-button type="button" [disabled]="!canSave()" (click)="save(false)" data-testid="save-draft">
          {{ 'GR.ACTION.SAVE_DRAFT' | translate }}
        </button>
        <button nz-button nzType="primary" type="button" [disabled]="!canSave()" (click)="save(true)" data-testid="save-post">
          {{ 'GR.ACTION.SAVE_POST' | translate }}
        </button>
      </div>
    }

    <app-gr-tracking-drawer
      [line]="trackingLine()"
      [locations]="locations()"
      (applied)="applyTracking($event)"
      (closed)="trackingLineId.set(null)"
    />
  `,
  styles: `
    .scan {
      margin-bottom: 16px;
    }
    .scan-row {
      display: flex;
      gap: 8px;
      max-width: 640px;
    }
    .summary {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      margin-bottom: 12px;
    }
    .header {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .header .wide {
      grid-column: 1 / -1;
    }
    .header nz-select,
    .header nz-date-picker,
    .header nz-input-number {
      width: 100%;
    }
    label {
      display: block;
      margin-bottom: 4px;
    }
    .num {
      text-align: end;
      font-variant-numeric: tabular-nums;
    }
    .qty {
      display: flex;
      gap: 4px;
      align-items: center;
    }
    .location nz-select {
      min-width: 140px;
    }
    .issues {
      display: block;
      margin-top: 16px;
    }
    .issue-list {
      margin: 0;
      padding-inline-start: 16px;
    }
    .footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class GrWorkbenchPageComponent implements OnInit {
  private readonly api = inject(GoodsReceivingApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly scanInput = viewChild<ElementRef<HTMLInputElement>>('scanInput');
  private keyTimes: number[] = [];

  protected readonly conditions = GR_PACKAGE_CONDITIONS;
  protected readonly packageKey = packageKey;
  protected readonly quantityText = formatQuantity;

  readonly scanControl = this.fb.control('');
  readonly form = this.fb.group({
    warehouseId: this.fb.control<string | null>(null),
    supplierDdtNumber: [''],
    supplierDdtDate: this.fb.control<Date | null>(null),
    physicalArrivalDate: this.fb.control<Date | null>(new Date()),
    carrierName: [''],
    trackingNumber: [''],
    packageCount: this.fb.control<number | null>(null),
    packageCondition: this.fb.control<GrPackageCondition>('intact'),
    packageConditionNotes: [''],
    notes: [''],
  });

  /** Id of the draft being edited; set as soon as the first save succeeds, so a retry updates instead of duplicating. */
  readonly receiptId = signal<string | null>(null);
  readonly order = signal<OrderSummary | null>(null);
  readonly lines = signal<WorkbenchLine[]>([]);
  readonly matches = signal<PoLookupResult[]>([]);
  readonly warehouses = signal<GrLookupOption[]>([]);
  readonly locations = signal<GrLocationOption[]>([]);
  readonly problem = signal<GrProblem | null>(null);
  readonly lookupBusy = signal(false);
  readonly saving = signal(false);
  readonly trackingLineId = signal<string | null>(null);

  private readonly formValue = toSignal(this.form.valueChanges.pipe(map(() => this.form.getRawValue())), {
    initialValue: this.form.getRawValue(),
  });

  readonly header = computed<WorkbenchHeader>(() => {
    const value = this.formValue();
    return {
      purchaseOrderId: this.order()?.id ?? null,
      warehouseId: value.warehouseId,
      supplierDdtNumber: value.supplierDdtNumber,
      supplierDdtDate: value.supplierDdtDate ? toIsoDate(value.supplierDdtDate) : null,
      physicalArrivalDate: value.physicalArrivalDate ? toIsoDate(value.physicalArrivalDate) : null,
      carrierName: value.carrierName,
      trackingNumber: value.trackingNumber,
      packageCount: value.packageCount,
      packageCondition: value.packageCondition,
      packageConditionNotes: value.packageConditionNotes,
      notes: value.notes,
    };
  });

  protected readonly notesRequired = computed(() => this.formValue().packageCondition !== 'intact');
  readonly issues = computed(() => validateWorkbench(this.header(), this.lines()));
  readonly canSave = computed(() => this.order() !== null && this.issues().length === 0 && !this.saving());
  protected readonly trackingLine = computed(
    () => this.lines().find((line) => line.purchaseOrderLineId === this.trackingLineId()) ?? null,
  );

  protected readonly lineViews = computed(() =>
    this.lines().map((line) => ({
      line,
      active: isActiveLine(line),
      accepted: acceptedQuantity(line),
      needsTracking: needsTracking(line),
      tolerance: lineTolerance(line),
    })),
  );

  ngOnInit(): void {
    this.api
      .warehouses()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.warehouses.set(list);
          if (list.length === 1 && !this.form.controls.warehouseId.value) {
            this.form.controls.warehouseId.setValue(list[0].id);
          }
        },
        error: () => this.warehouses.set([]),
      });

    this.form.controls.warehouseId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((warehouseId) => this.loadLocations(warehouseId));

    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadDraft(id);
    }
  }

  private loadLocations(warehouseId: string | null): void {
    if (!warehouseId) {
      this.locations.set([]);
      return;
    }
    this.api
      .locations(warehouseId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (list) => this.locations.set(list), error: () => this.locations.set([]) });
  }

  /** Opens a saved draft: header and lines from the receipt, the lines left empty from the order lookup. */
  private loadDraft(id: string): void {
    this.api
      .get(id)
      .pipe(
        switchMap((receipt) =>
          this.api.poLookup({ q: receipt.purchase_order_number ?? '' }).pipe(
            map((orders) => orders.find((entry) => entry.purchase_order_id === receipt.purchase_order_id) ?? null),
            catchError(() => of(null)),
            map((order) => ({ receipt, order })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ receipt, order }) => {
          if (receipt.status !== 'draft' || !receipt.abilities.update) {
            void this.router.navigate([DETAIL_URL, receipt.id]);
            return;
          }
          this.applyReceipt(receipt, order);
        },
        error: (error: unknown) => this.problem.set(problemOf(error)),
      });
  }

  private applyReceipt(receipt: GoodsReceipt, order: PoLookupResult | null): void {
    this.receiptId.set(receipt.id);
    this.order.set({
      id: receipt.purchase_order_id,
      number: receipt.purchase_order_number ?? '',
      supplierName: receipt.supplier_name ?? '',
    });
    this.lines.set(linesFromReceipt(receipt, order));
    this.form.patchValue({
      warehouseId: receipt.warehouse_id,
      supplierDdtNumber: receipt.supplier_ddt_number ?? '',
      supplierDdtDate: receipt.supplier_ddt_date ? new Date(`${receipt.supplier_ddt_date}T00:00:00`) : null,
      physicalArrivalDate: receipt.physical_arrival_date ? new Date(`${receipt.physical_arrival_date}T00:00:00`) : null,
      carrierName: receipt.carrier_name ?? '',
      trackingNumber: receipt.tracking_number ?? '',
      packageCount: receipt.package_count,
      packageCondition: receipt.package_condition,
      packageConditionNotes: receipt.package_condition_notes ?? '',
      notes: receipt.notes ?? '',
    });
  }

  /** Remembers when each key of the scan field was pressed: a scanner types the whole code in a fast burst. */
  onScanKey(event: KeyboardEvent): void {
    if (event.key.length === 1) {
      this.keyTimes.push(event.timeStamp);
    }
  }

  /** Looks the typed text or the scanned code up: purchase order number, supplier, SKU or item barcode. */
  scan(): void {
    const text = this.scanControl.value.trim();
    if (text === '') {
      return;
    }
    const kind = classifyScanInput(this.keyTimes, text);
    this.keyTimes = [];
    this.lookupBusy.set(true);
    this.problem.set(null);

    const byCode$: Observable<PoLookupResult[]> =
      kind === 'barcode'
        ? this.api.poLookup({ barcode: text }).pipe(
            switchMap((found) => (found.length > 0 ? of(found) : this.api.poLookup({ q: text }))),
          )
        : this.api.poLookup({ q: text });

    byCode$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (found) => {
        this.lookupBusy.set(false);
        this.onLookupResult(found);
      },
      error: (error: unknown) => {
        this.lookupBusy.set(false);
        this.problem.set(problemOf(error));
        this.focusScan();
      },
    });
  }

  private onLookupResult(found: PoLookupResult[]): void {
    if (found.length === 0) {
      this.matches.set([]);
      this.message.warning(this.i18n.translate('GR.SCAN.NOT_FOUND'));
      this.focusScan();
      return;
    }
    if (found.length === 1) {
      this.selectOrder(found[0]);
      return;
    }
    this.matches.set(found);
  }

  /** Books the receipt against a purchase order: its supplier and open lines fill the workbench. */
  selectOrder(order: PoLookupResult): void {
    this.matches.set([]);
    this.order.set({ id: order.purchase_order_id, number: order.po_number, supplierName: order.supplier_name ?? '' });
    this.lines.set(linesFromLookup(order));
    this.scanControl.setValue('');
    if (order.warehouse_id && !this.form.controls.warehouseId.value) {
      this.form.controls.warehouseId.setValue(order.warehouse_id);
    }
  }

  private focusScan(): void {
    this.scanInput()?.nativeElement.focus();
  }

  patchLine(purchaseOrderLineId: string, patch: Partial<WorkbenchLine>): void {
    this.lines.update((lines) =>
      lines.map((line) => {
        if (line.purchaseOrderLineId !== purchaseOrderLineId) {
          return line;
        }
        const next = { ...line, ...patch };
        // A lot item with a single row keeps that row in step with the accepted quantity.
        if (needsTracking(next) && !next.requirements.serial_required && next.trackingRows.length === 1) {
          next.trackingRows = [{ ...next.trackingRows[0], quantity: acceptedQuantity(next) }];
        }
        return next;
      }),
    );
  }

  /** "Receive all remaining": the whole open quantity of the line arrives. */
  receiveRemaining(purchaseOrderLineId: string): void {
    const line = this.lines().find((entry) => entry.purchaseOrderLineId === purchaseOrderLineId);
    if (line && line.remainingQuantity > 0) {
      this.patchLine(purchaseOrderLineId, { receivedQuantity: line.remainingQuantity });
    }
  }

  applyTracking(rows: TrackingDraft[]): void {
    const id = this.trackingLineId();
    if (id) {
      this.patchLine(id, { trackingRows: rows });
    }
    this.trackingLineId.set(null);
  }

  /** Saves the draft (create, or update when it already exists), then posts it when asked. */
  save(post: boolean): void {
    if (!this.canSave()) {
      return;
    }
    this.saving.set(true);
    this.problem.set(null);
    const payload = buildPayload(this.header(), this.lines());
    const existing = this.receiptId();
    const saved$ = (existing ? this.api.update(existing, payload) : this.api.create(payload)).pipe(
      tap((receipt) => this.receiptId.set(receipt.id)),
    );
    const done$: Observable<GoodsReceipt> = post ? saved$.pipe(switchMap((receipt) => this.api.post(receipt.id))) : saved$;

    done$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (receipt) => {
        this.saving.set(false);
        const notice = post ? postNotice(receipt.status) : { level: 'success' as const, key: 'GR.MSG.SAVED' };
        this.message[notice.level](this.i18n.translate(notice.key));
        void this.router.navigate([DETAIL_URL, receipt.id]);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.problem.set(problemOf(error));
      },
    });
  }
}
