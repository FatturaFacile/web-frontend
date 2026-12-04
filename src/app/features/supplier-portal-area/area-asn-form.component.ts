import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AreaRecord, SupplierAsnPayload, SupplierPortalAreaApiService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { apiErrorMessage, numberOrNull, pickedFile, text, textOrNull } from './supplier-area.utils';

/** Order statuses an advance shipping notice can be made for. */
const SHIPPABLE = ['confirmed', 'partially_received'];

/** New advance shipping notice: pick confirmed orders, then carrier data and the shipped quantity, batch and expiry per line. */
@Component({
  selector: 'app-area-asn-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, ReactiveFormsModule, RouterLink, TranslatePipe],
  template: `
    <a routerLink="/supplier-portal-area/asns">{{ 'SUPPLIER_AREA.BACK' | translate }}</a>
    <h2>{{ 'SUPPLIER_AREA.NEW_ASN' | translate }}</h2>
    @if (orders().length === 0 && loaded()) {
      <nz-alert nzType="info" nzShowIcon [nzMessage]="'SUPPLIER_AREA.NO_SHIPPABLE_ORDERS' | translate" />
    }
    <fieldset class="orders">
      <legend>{{ 'SUPPLIER_AREA.SELECT_ORDERS' | translate }}</legend>
      @for (order of orders(); track order['id']) {
        <label><input type="checkbox" [checked]="selected().has(text(order, 'id'))" (change)="toggleOrder(order)" /> {{ text(order, 'order_number') }}</label>
      }
    </fieldset>

    <form [formGroup]="form" class="form">
      <label>{{ 'SUPPLIER_AREA.CARRIER' | translate }}<input formControlName="carrier_name" /></label>
      <label>{{ 'SUPPLIER_AREA.TRACKING' | translate }}<input formControlName="tracking_number" /></label>
      <label>{{ 'SUPPLIER_AREA.WAYBILL' | translate }}<input formControlName="waybill_number" /></label>
      <label>{{ 'SUPPLIER_AREA.SHIPPED_AT' | translate }}<input type="date" formControlName="shipped_at" /></label>
      <label>{{ 'SUPPLIER_AREA.ETA' | translate }}<input type="date" formControlName="estimated_arrival_date" /></label>
      <label>{{ 'SUPPLIER_AREA.PACKAGES' | translate }}<input type="number" min="1" formControlName="package_count" /></label>
      <label>{{ 'SUPPLIER_AREA.GROSS_WEIGHT' | translate }}<input type="number" min="0" formControlName="gross_weight_kg" /></label>
      <label>{{ 'SUPPLIER_AREA.NET_WEIGHT' | translate }}<input type="number" min="0" formControlName="net_weight_kg" /></label>
      <label>{{ 'SUPPLIER_AREA.VOLUME' | translate }}<input type="number" min="0" formControlName="volume_m3" /></label>
      <label>{{ 'SUPPLIER_AREA.LENGTH' | translate }}<input type="number" min="0" formControlName="length_cm" /></label>
      <label>{{ 'SUPPLIER_AREA.WIDTH' | translate }}<input type="number" min="0" formControlName="width_cm" /></label>
      <label>{{ 'SUPPLIER_AREA.HEIGHT' | translate }}<input type="number" min="0" formControlName="height_cm" /></label>
      <label class="wide">{{ 'SUPPLIER_AREA.NOTES' | translate }}<textarea rows="2" formControlName="notes"></textarea></label>

      <div class="wide" formArrayName="lines">
        @for (line of lines.controls; track $index) {
          <fieldset [formGroupName]="$index" class="line">
            <legend>{{ lineTitle($index) }}</legend>
            <label>{{ 'SUPPLIER_AREA.SHIPPED_QUANTITY' | translate }}<input type="number" min="0" formControlName="quantity_shipped" /></label>
            <label>{{ 'SUPPLIER_AREA.BATCH' | translate }}<input formControlName="batch_number" /></label>
            <label>{{ 'SUPPLIER_AREA.EXPIRY' | translate }}<input type="date" formControlName="expiry_date" /></label>
            <label>{{ 'SUPPLIER_AREA.PACKAGE_REFERENCE' | translate }}<input formControlName="package_reference" /></label>
          </fieldset>
        }
      </div>
      <label class="wide">{{ 'SUPPLIER_AREA.DELIVERY_NOTE' | translate }}<input type="file" (change)="note.set(pick($event))" /></label>
    </form>
    <div class="actions">
      <button nz-button [disabled]="busy() || !valid()" (click)="save(false)">{{ 'SUPPLIER_AREA.SAVE_DRAFT' | translate }}</button>
      <button nz-button nzType="primary" [disabled]="busy() || !valid()" (click)="save(true)">{{ 'SUPPLIER_AREA.SUBMIT' | translate }}</button>
    </div>
  `,
  styles: `
    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      margin-top: 12px;
    }
    .form label {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .orders label {
      display: block;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .line {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 8px;
      margin-bottom: 8px;
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class AreaAsnFormComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly orders = signal<AreaRecord[]>([]);
  readonly loaded = signal(false);
  readonly selected = signal<Set<string>>(new Set());
  readonly note = signal<File | null>(null);
  readonly busy = signal(false);
  readonly text = text;
  readonly pick = pickedFile;

  /** Order lines of the selected orders, in the order of the form lines. */
  private shippable: { orderId: string; line: AreaRecord }[] = [];

  readonly form = this.fb.group({
    carrier_name: [''],
    tracking_number: [''],
    waybill_number: [''],
    shipped_at: [''],
    estimated_arrival_date: ['', Validators.required],
    package_count: [''],
    gross_weight_kg: [''],
    net_weight_kg: [''],
    volume_m3: [''],
    length_cm: [''],
    width_cm: [''],
    height_cm: [''],
    notes: [''],
    lines: this.fb.array<FormGroup>([]),
  });

  get lines(): FormArray<FormGroup> {
    return this.form.controls.lines;
  }

  valid(): boolean {
    return this.selected().size > 0 && this.lines.length > 0 && this.form.controls.estimated_arrival_date.valid;
  }

  lineTitle(index: number): string {
    const entry = this.shippable[index];
    return entry ? `${text(entry.line, 'line_number')} - ${text(entry.line, 'description')}` : String(index + 1);
  }

  ngOnInit(): void {
    this.api
      .getPurchaseOrders()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.orders.set(res.data.filter((order) => SHIPPABLE.includes(text(order, 'status'))));
          this.loaded.set(true);
        },
        error: () => this.loaded.set(true),
      });
  }

  toggleOrder(order: AreaRecord): void {
    const id = text(order, 'id');
    const next = new Set(this.selected());
    if (next.has(id)) {
      next.delete(id);
      this.shippable = this.shippable.filter((entry) => entry.orderId !== id);
      this.rebuildLines();
    } else {
      next.add(id);
      this.api
        .getPurchaseOrder(id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (res) => {
            const detail = ((res.data['lines'] as AreaRecord[] | undefined) ?? []).map((line) => ({ orderId: id, line }));
            this.shippable = [...this.shippable, ...detail];
            this.rebuildLines();
          },
          error: () => this.message.error(this.translate.instant('SUPPLIER_AREA.LOAD_ERROR')),
        });
    }
    this.selected.set(next);
  }

  save(submit: boolean): void {
    const raw = this.form.getRawValue();
    const lines = raw.lines
      .map((line: Record<string, unknown>, index: number) => ({
        purchase_order_line_id: text(this.shippable[index]?.line ?? {}, 'id'),
        quantity_shipped: numberOrNull(line['quantity_shipped']) ?? 0,
        batch_number: textOrNull(line['batch_number']),
        expiry_date: textOrNull(line['expiry_date']),
        package_reference: textOrNull(line['package_reference']),
      }))
      .filter((line: { quantity_shipped: number }) => line.quantity_shipped > 0);

    const payload: SupplierAsnPayload = {
      submit,
      purchase_order_ids: [...this.selected()],
      carrier_name: textOrNull(raw.carrier_name),
      tracking_number: textOrNull(raw.tracking_number),
      waybill_number: textOrNull(raw.waybill_number),
      shipped_at: textOrNull(raw.shipped_at),
      estimated_arrival_date: textOrNull(raw.estimated_arrival_date),
      package_count: numberOrNull(raw.package_count),
      gross_weight_kg: numberOrNull(raw.gross_weight_kg),
      net_weight_kg: numberOrNull(raw.net_weight_kg),
      volume_m3: numberOrNull(raw.volume_m3),
      length_cm: numberOrNull(raw.length_cm),
      width_cm: numberOrNull(raw.width_cm),
      height_cm: numberOrNull(raw.height_cm),
      notes: textOrNull(raw.notes),
      lines,
      delivery_note: this.note(),
    };

    this.busy.set(true);
    this.api
      .createAsn(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.message.success(this.translate.instant(submit ? 'SUPPLIER_AREA.ASN_SUBMITTED_DONE' : 'SUPPLIER_AREA.DRAFT_SAVED'));
          void this.router.navigate(['/supplier-portal-area/asns']);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.message.error(apiErrorMessage(err) ?? this.translate.instant('SUPPLIER_AREA.ACTION_ERROR'));
        },
      });
  }

  private rebuildLines(): void {
    this.lines.clear();
    this.shippable.forEach((entry) =>
      this.lines.push(this.fb.group({ quantity_shipped: [text(entry.line, 'quantity_ordered')], batch_number: [''], expiry_date: [''], package_reference: [''] })),
    );
  }
}
