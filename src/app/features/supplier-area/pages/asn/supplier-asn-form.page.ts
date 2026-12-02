import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  FormsModule,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { applyFieldErrors } from '../../core/supplier-api-error';
import { SupplierFormErrors } from '../../core/supplier-form-errors';
import { SupplierFormat } from '../../core/supplier-format';
import { SUPPLIER_AREA_PATH } from '../../core/supplier-area.config';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import {
  ASN_RECEIVABLE_ORDER_STATUSES,
  duplicateCodes,
  excessOverShippable,
  overPackedLines,
} from '../../domain/asn-rules';
import {
  Asn,
  AsnInput,
  LOGISTIC_UNIT_TYPES,
  LogisticUnitType,
  OrderLine,
} from '../../domain/orders.model';
import { hasAtMostDecimals, isIsoDate, todayIso } from '../../domain/proposal-rules';
import { isValidSscc, normalizeSscc } from '../../domain/sscc';
import { AsnStore } from '../../state/asn.store';
import { OrdersStore } from '../../state/orders.store';
import { SupplierStateComponent } from '../../ui/supplier-ui.components';

type LineGroup = FormGroup<{
  purchaseOrderLineId: FormControl<string>;
  quantityShipped: FormControl<number | null>;
  supplierLotNumber: FormControl<string>;
  productionDate: FormControl<string>;
  lotExpiryDate: FormControl<string>;
  notes: FormControl<string>;
}>;

type UnitLineGroup = FormGroup<{
  lineNumber: FormControl<number | null>;
  quantity: FormControl<number | null>;
}>;

type UnitGroup = FormGroup<{
  sscc: FormControl<string>;
  unitType: FormControl<LogisticUnitType>;
  grossWeightKg: FormControl<number | null>;
  lines: FormArray<UnitLineGroup>;
}>;

/** An SSCC is required and must be 18 digits with the GS1 mod-10 check digit (printed or scanned forms are accepted). */
function ssccControlValidator(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value : '';
  if (value.trim() === '') {
    return { required: true };
  }
  return isValidSscc(value) ? null : { sscc: true };
}

function newLine(orderLineId = ''): LineGroup {
  return new FormGroup({
    purchaseOrderLineId: new FormControl(orderLineId, { nonNullable: true, validators: [Validators.required] }),
    quantityShipped: new FormControl<number | null>(null, [Validators.required]),
    supplierLotNumber: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100)] }),
    productionDate: new FormControl('', { nonNullable: true }),
    lotExpiryDate: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
  });
}

function newUnitLine(lineNumber: number | null = null, quantity: number | null = null): UnitLineGroup {
  return new FormGroup({
    lineNumber: new FormControl<number | null>(lineNumber, [Validators.required]),
    quantity: new FormControl<number | null>(quantity, [Validators.required]),
  });
}

function newUnit(): UnitGroup {
  return new FormGroup({
    sscc: new FormControl('', { nonNullable: true, validators: [ssccControlValidator] }),
    unitType: new FormControl<LogisticUnitType>('pallet', { nonNullable: true }),
    grossWeightKg: new FormControl<number | null>(null),
    lines: new FormArray<UnitLineGroup>([]),
  });
}

/**
 * `/supplier-area/asns/new?order=<id>` and `/supplier-area/asns/:id/edit`: prepares an advance shipping notice (ASN): the
 * delivery note, the lines with supplier lot and expiry, and the logistic units with their SSCC. The rules of the API
 * (quantity within what is still open, lot and expiry of tracked items, GS1 check digit, units not packing more than is
 * shipped) are checked here before anything is sent; a draft can be saved, or saved and submitted at once.
 */
@Component({
  selector: 'app-supplier-asn-form-page',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    SupplierTranslatePipe,
    SupplierStateComponent,
  ],
  providers: [AsnStore, OrdersStore],
  template: `
    <p><a [routerLink]="base + '/asns'">{{ 'SUPPLIER_ORDERS.NAV.ASNS' | st }}</a></p>
    <h1>{{ 'SUPPLIER_ORDERS.PAGE_TITLE.ASN_FORM' | st }}</h1>

    @if (mode() === 'pick') {
      <app-supplier-state
        [loading]="orders.ordersLoading()"
        [error]="orders.ordersError()"
        [empty]="receivableOrders().length === 0"
        emptyKey="SUPPLIER_ORDERS.WORKSPACE.NO_ORDERS"
        (retry)="orders.loadOrders()"
      >
        <label for="asn-order-picker">{{ 'SUPPLIER_ORDERS.PROPOSAL.ORDER' | st }}</label>
        <nz-select
          nzId="asn-order-picker"
          style="min-width: 280px"
          (ngModelChange)="pickOrder($event)"
          [ngModel]="null"
        >
          @for (order of receivableOrders(); track order.id) {
            <nz-option [nzValue]="order.id" [nzLabel]="order.orderNumber" />
          }
        </nz-select>
      </app-supplier-state>
    } @else {
      <app-supplier-state
        [loading]="loading()"
        [error]="loadError()"
        (retry)="start()"
      >
        @if (store.order(); as order) {
          <p class="muted">{{ 'SUPPLIER_ORDERS.PROPOSAL.ORDER' | st }}: {{ order.orderNumber }}</p>
          @if (error(); as message) {
            <nz-alert nzType="error" nzShowIcon role="alert" [nzMessage]="message" />
          }

          <form [formGroup]="form" novalidate (ngSubmit)="save(false)">
            <div class="grid">
              <div>
                <label for="asn-ddt-number">{{ 'SUPPLIER_ORDERS.ASN.DDT_NUMBER' | st }}</label>
                <input nz-input id="asn-ddt-number" maxlength="60" formControlName="supplierDdtNumber" />
                @if (formErrors.of(form.controls.supplierDdtNumber); as message) {
                  <div class="field-error" role="alert">{{ message }}</div>
                }
              </div>
              <div>
                <label for="asn-ddt-date">{{ 'SUPPLIER_ORDERS.ASN.DDT_DATE' | st }}</label>
                <input nz-input id="asn-ddt-date" type="date" formControlName="supplierDdtDate" />
              </div>
              <div>
                <label for="asn-ship-date">{{ 'SUPPLIER_ORDERS.ASN.SHIP_DATE' | st }}</label>
                <input nz-input id="asn-ship-date" type="date" formControlName="shipDate" />
                @if (formErrors.of(form.controls.shipDate); as message) {
                  <div class="field-error" role="alert">{{ message }}</div>
                }
              </div>
              <div>
                <label for="asn-arrival-date">{{ 'SUPPLIER_ORDERS.ASN.EXPECTED_ARRIVAL' | st }}</label>
                <input nz-input id="asn-arrival-date" type="date" formControlName="expectedArrivalDate" />
                @if (formErrors.of(form.controls.expectedArrivalDate); as message) {
                  <div class="field-error" role="alert">{{ message }}</div>
                }
              </div>
              <div>
                <label for="asn-carrier">{{ 'SUPPLIER_ORDERS.ASN.CARRIER' | st }}</label>
                <input nz-input id="asn-carrier" maxlength="150" formControlName="carrierName" />
              </div>
              <div>
                <label for="asn-tracking">{{ 'SUPPLIER_ORDERS.ASN.TRACKING' | st }}</label>
                <input nz-input id="asn-tracking" maxlength="100" formControlName="trackingNumber" />
              </div>
              <div>
                <label for="asn-packages">{{ 'SUPPLIER_ORDERS.ASN.PACKAGES' | st }}</label>
                <input nz-input id="asn-packages" type="number" min="1" step="1" formControlName="packagesCount" />
              </div>
              <div>
                <label for="asn-weight">{{ 'SUPPLIER_ORDERS.ASN.GROSS_WEIGHT' | st }}</label>
                <input nz-input id="asn-weight" type="number" step="any" formControlName="grossWeightKg" />
                @if (formErrors.of(form.controls.grossWeightKg); as message) {
                  <div class="field-error" role="alert">{{ message }}</div>
                }
              </div>
            </div>
            <label for="asn-notes">{{ 'SUPPLIER_ORDERS.ASN.NOTES' | st }}</label>
            <textarea nz-input id="asn-notes" rows="2" maxlength="2000" formControlName="notes"></textarea>

            <h2>{{ 'SUPPLIER_ORDERS.ASN.LINES' | st }}</h2>
            @if (linesError(); as message) {
              <div class="field-error" role="alert">{{ message }}</div>
            }
            <div formArrayName="lines" class="rows">
              @for (line of form.controls.lines.controls; track line; let i = $index) {
                <fieldset [formGroupName]="i" class="row">
                  <legend>{{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NUMBER' | st }} {{ i + 1 }}</legend>
                  <div class="grid">
                    <div>
                      <label [for]="'asn-line-order-' + i">{{ 'SUPPLIER_ORDERS.ASN.ORDER_LINE' | st }}</label>
                      <nz-select [nzId]="'asn-line-order-' + i" formControlName="purchaseOrderLineId">
                        @for (option of selectableLines(); track option.id) {
                          <nz-option
                            [nzValue]="option.id"
                            [nzLabel]="option.lineNumber + ' - ' + option.description"
                          />
                        }
                      </nz-select>
                      @if (formErrors.of(ctl('lines.' + i + '.purchaseOrderLineId')); as message) {
                        <div class="field-error" role="alert">{{ message }}</div>
                      }
                      @if (orderLineOf(i); as meta) {
                        <div class="muted">
                          {{ 'SUPPLIER_ORDERS.WORKSPACE.QTY_SHIPPABLE' | st }}: {{ fmt.number(meta.maxShippableQuantity) }}
                          {{ meta.uom }} - {{ 'SUPPLIER_ORDERS.TOOLTIP.MAX_SHIPPABLE' | st }}
                        </div>
                      }
                    </div>
                    <div>
                      <label [for]="'asn-line-qty-' + i">{{ 'SUPPLIER_ORDERS.ASN.QTY_SHIPPED' | st }}</label>
                      <input
                        nz-input
                        type="number"
                        step="any"
                        [id]="'asn-line-qty-' + i"
                        formControlName="quantityShipped"
                      />
                      @if (formErrors.of(ctl('lines.' + i + '.quantityShipped')); as message) {
                        <div class="field-error" role="alert">{{ message }}</div>
                      }
                    </div>
                    <div>
                      <label [for]="'asn-line-lot-' + i">{{ 'SUPPLIER_ORDERS.ASN.LOT' | st }}</label>
                      <input nz-input maxlength="100" [id]="'asn-line-lot-' + i" formControlName="supplierLotNumber" />
                      @if (orderLineOf(i)?.lotRequired) {
                        <div class="muted">{{ 'SUPPLIER_ORDERS.TOOLTIP.LOT_REQUIRED' | st }}</div>
                      }
                      @if (formErrors.of(ctl('lines.' + i + '.supplierLotNumber')); as message) {
                        <div class="field-error" role="alert">{{ message }}</div>
                      }
                    </div>
                    <div>
                      <label [for]="'asn-line-production-' + i">{{ 'SUPPLIER_ORDERS.ASN.PRODUCTION_DATE' | st }}</label>
                      <input nz-input type="date" [id]="'asn-line-production-' + i" formControlName="productionDate" />
                    </div>
                    <div>
                      <label [for]="'asn-line-expiry-' + i">{{ 'SUPPLIER_ORDERS.ASN.LOT_EXPIRY' | st }}</label>
                      <input nz-input type="date" [id]="'asn-line-expiry-' + i" formControlName="lotExpiryDate" />
                      @if (orderLineOf(i)?.expiryRequired) {
                        <div class="muted">{{ 'SUPPLIER_ORDERS.TOOLTIP.EXPIRY_REQUIRED' | st }}</div>
                      }
                      @if (formErrors.of(ctl('lines.' + i + '.lotExpiryDate')); as message) {
                        <div class="field-error" role="alert">{{ message }}</div>
                      }
                    </div>
                  </div>
                  <button nz-button nzSize="small" type="button" (click)="removeLine(i)">
                    {{ 'SUPPLIER_AREA.COMMON.REMOVE' | st }}
                  </button>
                </fieldset>
              }
            </div>
            <button nz-button type="button" (click)="addLine()">{{ 'SUPPLIER_ORDERS.ACTION.ADD_LINE' | st }}</button>

            <h2>{{ 'SUPPLIER_ORDERS.ASN.UNITS' | st }}</h2>
            <div formArrayName="logisticUnits" class="rows">
              @for (unit of form.controls.logisticUnits.controls; track unit; let u = $index) {
                <fieldset [formGroupName]="u" class="row">
                  <legend>{{ 'SUPPLIER_ORDERS.ASN.SSCC' | st }} {{ u + 1 }}</legend>
                  <div class="grid">
                    <div>
                      <label [for]="'asn-unit-sscc-' + u">{{ 'SUPPLIER_ORDERS.ASN.SSCC' | st }}</label>
                      <input
                        nz-input
                        inputmode="numeric"
                        [id]="'asn-unit-sscc-' + u"
                        [attr.aria-describedby]="'asn-unit-sscc-hint-' + u"
                        formControlName="sscc"
                      />
                      <div class="muted" [id]="'asn-unit-sscc-hint-' + u">
                        {{ 'SUPPLIER_ORDERS.TOOLTIP.SSCC_FORMAT' | st }}
                      </div>
                      @if (formErrors.of(ctl('logisticUnits.' + u + '.sscc')); as message) {
                        <div class="field-error" role="alert">{{ message }}</div>
                      }
                    </div>
                    <div>
                      <label [for]="'asn-unit-type-' + u">{{ 'SUPPLIER_ORDERS.ASN.UNIT_TYPE' | st }}</label>
                      <nz-select [nzId]="'asn-unit-type-' + u" formControlName="unitType">
                        @for (type of unitTypes; track type) {
                          <nz-option [nzValue]="type" [nzLabel]="'SUPPLIER_ORDERS.ASN.UNIT_TYPE_' + type.toUpperCase() | st" />
                        }
                      </nz-select>
                    </div>
                    <div>
                      <label [for]="'asn-unit-weight-' + u">{{ 'SUPPLIER_ORDERS.ASN.GROSS_WEIGHT' | st }}</label>
                      <input
                        nz-input
                        type="number"
                        step="any"
                        [id]="'asn-unit-weight-' + u"
                        formControlName="grossWeightKg"
                      />
                      @if (formErrors.of(ctl('logisticUnits.' + u + '.grossWeightKg')); as message) {
                        <div class="field-error" role="alert">{{ message }}</div>
                      }
                    </div>
                  </div>
                  <div formArrayName="lines" class="unit-lines">
                    @for (packed of unit.controls.lines.controls; track packed; let l = $index) {
                      <div [formGroupName]="l" class="unit-line">
                        <div>
                          <label [for]="'asn-unit-' + u + '-line-' + l">{{ 'SUPPLIER_ORDERS.ASN.ORDER_LINE' | st }}</label>
                          <nz-select [nzId]="'asn-unit-' + u + '-line-' + l" formControlName="lineNumber" style="min-width: 90px">
                            @for (position of linePositions(); track position) {
                              <nz-option [nzValue]="position" [nzLabel]="'' + position" />
                            }
                          </nz-select>
                          @if (formErrors.of(ctl('logisticUnits.' + u + '.lines.' + l + '.lineNumber')); as message) {
                            <div class="field-error" role="alert">{{ message }}</div>
                          }
                        </div>
                        <div>
                          <label [for]="'asn-unit-' + u + '-qty-' + l">{{ 'SUPPLIER_ORDERS.ASN.PACKED_QUANTITY' | st }}</label>
                          <input
                            nz-input
                            type="number"
                            step="any"
                            [id]="'asn-unit-' + u + '-qty-' + l"
                            formControlName="quantity"
                          />
                          @if (formErrors.of(ctl('logisticUnits.' + u + '.lines.' + l + '.quantity')); as message) {
                            <div class="field-error" role="alert">{{ message }}</div>
                          }
                        </div>
                        <button nz-button nzSize="small" type="button" (click)="removeUnitLine(u, l)">
                          {{ 'SUPPLIER_AREA.COMMON.REMOVE' | st }}
                        </button>
                      </div>
                    }
                  </div>
                  <div class="buttons">
                    <button nz-button nzSize="small" type="button" (click)="addUnitLine(u)">
                      {{ 'SUPPLIER_ORDERS.ACTION.ADD_LINE' | st }}
                    </button>
                    <button nz-button nzSize="small" type="button" (click)="removeUnit(u)">
                      {{ 'SUPPLIER_AREA.COMMON.REMOVE' | st }}
                    </button>
                  </div>
                </fieldset>
              }
            </div>
            <button nz-button type="button" (click)="addUnit()">{{ 'SUPPLIER_ORDERS.ACTION.ADD_UNIT' | st }}</button>

            <div class="buttons">
              <button nz-button type="submit" [nzLoading]="store.saving()">
                {{ 'SUPPLIER_ORDERS.ACTION.SAVE_DRAFT' | st }}
              </button>
              <button nz-button nzType="primary" type="button" [nzLoading]="store.saving()" (click)="save(true)">
                {{ 'SUPPLIER_ORDERS.ACTION.SUBMIT' | st }}
              </button>
              <a nz-button [routerLink]="base + '/asns'">{{ 'SUPPLIER_ORDERS.ACTION.CANCEL' | st }}</a>
            </div>
          </form>
        }
      </app-supplier-state>
    }
  `,
  styles: `
    h1 {
      margin-bottom: 12px;
      font-size: 22px;
    }
    form {
      display: grid;
      gap: 8px;
      padding: 16px;
      background: #fff;
      border-radius: 8px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }
    .rows {
      display: grid;
      gap: 12px;
    }
    .row {
      display: grid;
      gap: 8px;
      padding: 12px;
      border: 1px solid #f0f0f0;
      border-radius: 6px;
    }
    .unit-lines {
      display: grid;
      gap: 8px;
    }
    .unit-line {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .muted {
      color: #595959;
      font-size: 13px;
    }
    .field-error {
      color: #cf1322;
      font-size: 13px;
    }
  `,
})
export class SupplierAsnFormPageComponent {
  protected readonly store = inject(AsnStore);
  protected readonly orders = inject(OrdersStore);
  protected readonly formErrors = inject(SupplierFormErrors);
  protected readonly fmt = inject(SupplierFormat);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly base = SUPPLIER_AREA_PATH;
  protected readonly unitTypes = LOGISTIC_UNIT_TYPES;

  /** `pick`: choose the order first; `form`: the notice itself. */
  protected readonly mode = signal<'pick' | 'form'>('form');
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly linesError = signal<string | null>(null);
  protected readonly receivableOrders = computed(() =>
    this.orders
      .orders()
      .filter((order) => ASN_RECEIVABLE_ORDER_STATUSES.includes(order.status.toLowerCase())),
  );

  protected readonly form = new FormGroup({
    supplierDdtNumber: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(60)],
    }),
    supplierDdtDate: new FormControl('', { nonNullable: true }),
    shipDate: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    expectedArrivalDate: new FormControl('', { nonNullable: true }),
    carrierName: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(150)] }),
    trackingNumber: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100)] }),
    packagesCount: new FormControl<number | null>(null, [Validators.min(1), Validators.max(100000)]),
    grossWeightKg: new FormControl<number | null>(null),
    notes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2000)] }),
    lines: new FormArray<LineGroup>([]),
    logisticUnits: new FormArray<UnitGroup>([]),
  });

  private asnId: string | null = null;
  private orderId: string | null = null;

  constructor() {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed())
      .subscribe(([params, query]) => {
        this.asnId = params.get('id');
        this.orderId = query.get('order');
        void this.start();
      });
  }

  protected ctl(path: string): AbstractControl | null {
    return this.form.get(path);
  }

  protected async start(): Promise<void> {
    this.error.set(null);
    this.loadError.set(null);

    if (this.asnId === null && this.orderId === null) {
      this.mode.set('pick');
      await this.orders.loadOrders();
      return;
    }

    this.mode.set('form');
    this.loading.set(true);
    let draft: Asn | null = null;
    let orderId = this.orderId;

    if (this.asnId !== null) {
      await this.store.loadAsn(this.asnId);
      draft = this.store.current();
      if (draft === null) {
        this.loadError.set(this.store.currentError());
        this.loading.set(false);
        return;
      }
      if (!draft.canEdit) {
        this.loadError.set(this.translator.t('SUPPLIER_ORDERS.TOOLTIP.DRAFT_ONLY_EDIT'));
        this.loading.set(false);
        return;
      }
      orderId = draft.purchaseOrderId;
    }

    await this.store.loadOrder(orderId ?? '');
    this.loading.set(false);
    if (this.store.order() === null) {
      this.loadError.set(this.store.orderError());
      return;
    }
    this.populate(draft);
  }

  protected pickOrder(orderId: string | null): void {
    if (orderId) {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { order: orderId } });
    }
  }

  protected selectableLines(): OrderLine[] {
    return (this.store.order()?.lines ?? []).filter((line) => !line.isClosed);
  }

  protected orderLineOf(index: number): OrderLine | undefined {
    const id = this.form.controls.lines.at(index)?.controls.purchaseOrderLineId.value;
    return this.store.order()?.lines.find((line) => line.id === id);
  }

  protected linePositions(): number[] {
    return Array.from({ length: this.form.controls.lines.length }, (_unused, index) => index + 1);
  }

  protected addLine(): void {
    this.form.controls.lines.push(newLine());
  }

  protected removeLine(index: number): void {
    this.form.controls.lines.removeAt(index);
    // Packed lines point at positions in the notice: drop the ones that no longer exist.
    for (const unit of this.form.controls.logisticUnits.controls) {
      for (let position = unit.controls.lines.length - 1; position >= 0; position--) {
        const target = unit.controls.lines.at(position).controls.lineNumber.value;
        if (target !== null && target > this.form.controls.lines.length) {
          unit.controls.lines.removeAt(position);
        }
      }
    }
  }

  protected addUnit(): void {
    this.form.controls.logisticUnits.push(newUnit());
  }

  protected removeUnit(index: number): void {
    this.form.controls.logisticUnits.removeAt(index);
  }

  protected addUnitLine(unitIndex: number): void {
    this.form.controls.logisticUnits.at(unitIndex).controls.lines.push(newUnitLine());
  }

  protected removeUnitLine(unitIndex: number, lineIndex: number): void {
    this.form.controls.logisticUnits.at(unitIndex).controls.lines.removeAt(lineIndex);
  }

  /** Saves the draft; with `andSubmit` the saved notice is submitted to the buyer right away. */
  protected async save(andSubmit: boolean): Promise<void> {
    if (this.store.saving()) {
      return;
    }
    this.error.set(null);
    if (!this.validate()) {
      return;
    }

    const input = this.buildInput();
    const outcome = this.asnId ? await this.store.update(this.asnId, input) : await this.store.create(input);
    if (!outcome.ok) {
      const unmapped = applyFieldErrors(this.form, outcome.error);
      this.error.set(unmapped[0] ?? outcome.message);
      return;
    }

    if (andSubmit) {
      const submitted = await this.store.submit(outcome.value.id);
      if (!submitted.ok) {
        // The draft is stored: say what failed and leave the supplier on the draft to fix it.
        this.message.error(submitted.message);
        await this.router.navigate([SUPPLIER_AREA_PATH, 'asns', outcome.value.id]);
        return;
      }
      this.message.success(this.translator.t('SUPPLIER_ORDERS.ASN.SUBMITTED_OK'));
    } else {
      this.message.success(this.translator.t('SUPPLIER_ORDERS.ASN.SAVED_OK'));
    }
    await this.router.navigate([SUPPLIER_AREA_PATH, 'asns', outcome.value.id]);
  }

  private populate(draft: Asn | null): void {
    const form = this.form;
    form.controls.lines.clear();
    form.controls.logisticUnits.clear();

    if (draft === null) {
      form.reset();
      const first = this.selectableLines().find((line) => line.shippableQuantity > 0) ?? this.selectableLines()[0];
      form.controls.lines.push(newLine(first?.id ?? ''));
      return;
    }

    form.patchValue({
      supplierDdtNumber: draft.supplierDdtNumber,
      supplierDdtDate: draft.supplierDdtDate ?? '',
      shipDate: draft.shipDate ?? '',
      expectedArrivalDate: draft.expectedArrivalDate ?? '',
      carrierName: draft.carrierName ?? '',
      trackingNumber: draft.trackingNumber ?? '',
      packagesCount: draft.packagesCount,
      grossWeightKg: draft.grossWeightKg,
      notes: draft.notes ?? '',
    });
    for (const line of draft.lines) {
      const group = newLine(line.purchaseOrderLineId);
      group.patchValue({
        quantityShipped: line.quantityShipped,
        supplierLotNumber: line.supplierLotNumber ?? '',
        productionDate: line.productionDate ?? '',
        lotExpiryDate: line.lotExpiryDate ?? '',
        notes: line.notes ?? '',
      });
      form.controls.lines.push(group);
    }
    for (const unit of draft.logisticUnits) {
      const group = newUnit();
      group.patchValue({ sscc: unit.sscc, unitType: unit.unitType, grossWeightKg: unit.grossWeightKg });
      for (const packed of unit.lines) {
        group.controls.lines.push(newUnitLine(packed.lineNumber, packed.quantity));
      }
      form.controls.logisticUnits.push(group);
    }
  }

  private buildInput(): AsnInput {
    const value = this.form.getRawValue();
    return {
      purchaseOrderId: this.asnId ? null : this.orderId,
      supplierDdtNumber: value.supplierDdtNumber,
      supplierDdtDate: value.supplierDdtDate || null,
      shipDate: value.shipDate,
      expectedArrivalDate: value.expectedArrivalDate || null,
      carrierName: value.carrierName || null,
      trackingNumber: value.trackingNumber || null,
      packagesCount: value.packagesCount,
      grossWeightKg: value.grossWeightKg,
      notes: value.notes || null,
      lines: value.lines.map((line) => ({
        purchaseOrderLineId: line.purchaseOrderLineId,
        quantityShipped: Number(line.quantityShipped),
        supplierLotNumber: line.supplierLotNumber || null,
        productionDate: line.productionDate || null,
        lotExpiryDate: line.lotExpiryDate || null,
        notes: line.notes || null,
      })),
      logisticUnits: value.logisticUnits.map((unit) => ({
        sscc: normalizeSscc(unit.sscc),
        unitType: unit.unitType,
        grossWeightKg: unit.grossWeightKg,
        lines: unit.lines
          .filter((packed) => packed.lineNumber !== null && packed.quantity !== null)
          .map((packed) => ({ lineNumber: Number(packed.lineNumber), quantity: Number(packed.quantity) })),
      })),
    };
  }

  /** The checks the API makes, run here first so the supplier sees them next to the field. */
  private validate(): boolean {
    const order = this.store.order();
    if (order === null) {
      return false;
    }
    const form = this.form;
    form.markAllAsTouched();
    let valid = !form.invalid;

    const flag = (control: AbstractControl | null, errors: ValidationErrors): void => {
      if (control && !control.errors) {
        control.setErrors(errors);
      }
      valid = false;
    };

    const { shipDate, expectedArrivalDate, grossWeightKg } = form.controls;
    if (shipDate.value && expectedArrivalDate.value && expectedArrivalDate.value < shipDate.value) {
      flag(expectedArrivalDate, { arrivalBeforeShip: true });
    }
    if (grossWeightKg.value !== null && (!(grossWeightKg.value > 0) || !hasAtMostDecimals(grossWeightKg.value, 3))) {
      flag(grossWeightKg, { weightDecimals: true });
    }

    const lineRows = form.controls.lines.controls;
    this.linesError.set(lineRows.length === 0 ? this.formErrors.describe({ linesRequired: true }) : null);
    if (lineRows.length === 0) {
      valid = false;
    }

    const today = todayIso();
    lineRows.forEach((row, index) => {
      const position = index + 1;
      const orderLine = order.lines.find((line) => line.id === row.controls.purchaseOrderLineId.value);
      const quantity = row.controls.quantityShipped;
      if (quantity.value !== null) {
        if (!(quantity.value > 0)) {
          flag(quantity, { quantityPositive: true });
        } else if (!hasAtMostDecimals(quantity.value, 4)) {
          flag(quantity, { quantityDecimals: true });
        }
      }
      if (orderLine?.lotRequired && row.controls.supplierLotNumber.value.trim() === '') {
        flag(row.controls.supplierLotNumber, { lotRequired: { line: position } });
      }
      const expiry = row.controls.lotExpiryDate;
      const production = row.controls.productionDate.value;
      if (orderLine?.expiryRequired && expiry.value === '') {
        flag(expiry, { expiryRequired: { line: position } });
      } else if (expiry.value !== '') {
        if (!isIsoDate(expiry.value)) {
          flag(expiry, { dateFormat: true });
        } else if (production !== '' && expiry.value < production) {
          flag(expiry, { expiryBeforeProduction: { line: position } });
        } else if (expiry.value < today) {
          flag(expiry, { expiryInPast: { line: position } });
        }
      }
    });

    const shipped = lineRows.map((row) => ({
      purchaseOrderLineId: row.controls.purchaseOrderLineId.value,
      quantityShipped: Number(row.controls.quantityShipped.value ?? 0),
    }));
    for (const excess of excessOverShippable(order.lines, shipped)) {
      lineRows.forEach((row) => {
        if (row.controls.purchaseOrderLineId.value === excess.purchaseOrderLineId) {
          flag(row.controls.quantityShipped, {
            quantityExceedsOpen: { line: excess.lineNumber, quantity: excess.shipped, allowed: excess.allowed },
          });
        }
      });
    }

    const unitRows = form.controls.logisticUnits.controls;
    const normalized = unitRows.map((unit) => normalizeSscc(unit.controls.sscc.value));
    const duplicates = duplicateCodes(normalized);
    unitRows.forEach((unit, index) => {
      const weight = unit.controls.grossWeightKg.value;
      if (weight !== null && (!(weight > 0) || !hasAtMostDecimals(weight, 3))) {
        flag(unit.controls.grossWeightKg, { weightDecimals: true });
      }
      if (duplicates.has(normalized[index])) {
        flag(unit.controls.sscc, { ssccDuplicate: { sscc: normalized[index] } });
      }
      for (const packed of unit.controls.lines.controls) {
        const { lineNumber, quantity } = packed.controls;
        if (lineNumber.value !== null && (lineNumber.value < 1 || lineNumber.value > lineRows.length)) {
          flag(lineNumber, { unitLineUnknown: true });
        }
        if (quantity.value !== null && (!(quantity.value > 0) || !hasAtMostDecimals(quantity.value, 4))) {
          flag(quantity, { quantityPositive: true });
        }
      }
    });

    // Units cannot pack more of a line than the notice ships.
    const packedLines = unitRows.flatMap((unit) =>
      unit.controls.lines.controls
        .filter((packed) => packed.controls.lineNumber.value !== null && packed.controls.quantity.value !== null)
        .map((packed) => ({
          lineNumber: Number(packed.controls.lineNumber.value),
          quantity: Number(packed.controls.quantity.value),
        })),
    );
    const over = overPackedLines(
      shipped.map((line) => line.quantityShipped),
      packedLines,
    );
    if (over.length > 0) {
      for (const unit of unitRows) {
        for (const packed of unit.controls.lines.controls) {
          const lineNumber = packed.controls.lineNumber.value;
          if (lineNumber !== null && over.includes(lineNumber)) {
            flag(packed.controls.quantity, { unitQuantityExceeds: { line: lineNumber } });
          }
        }
      }
    }

    return valid;
  }
}
