import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AreaRecord, SupplierInvoiceDetail, SupplierPortalAreaApiService, TranslateService } from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { apiErrorMessage, numberOrNull, PAYMENT_STATUSES, pickedFile, PROCESSING_STATUSES, statusStyle, text, textOrNull, TIMELINE_STEPS } from './supplier-area.utils';

/** Invoices of the supplier: send a PDF or XML e-invoice and follow each one from receipt to payment. */
@Component({
  selector: 'app-area-invoices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalActionsDirective, NzAlertModule, NzButtonModule, NzModalModule, NzTableModule, NzTagModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <h2>{{ 'SUPPLIER_AREA.INVOICES_TITLE' | translate }}</h2>
    <button nz-button nzType="primary" (click)="open()">{{ 'SUPPLIER_AREA.SEND_INVOICE' | translate }}</button>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    }
    <nz-table #table [nzData]="invoices()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_AREA.INVOICE_NUMBER' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.DATE' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.DUE_DATE' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.TOTAL' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.PROCESSING' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.PAYMENT' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (invoice of table.data; track invoice['id']) {
          <tr>
            <td>{{ text(invoice, 'invoice_number') }}</td>
            <td>{{ text(invoice, 'date') }}</td>
            <td>{{ text(invoice, 'due_date') }}</td>
            <td>{{ text(invoice, 'total_amount') }} {{ text(invoice, 'currency') }}</td>
            <td><nz-tag [nzColor]="processing(invoice).color">{{ processing(invoice).label | translate }}</nz-tag></td>
            <td><nz-tag [nzColor]="payment(invoice).color">{{ payment(invoice).label | translate }}</nz-tag></td>
            <td><button nz-button nzSize="small" (click)="show(text(invoice, 'id'))">{{ 'SUPPLIER_AREA.DETAILS' | translate }}</button></td>
          </tr>
        }
      </tbody>
    </nz-table>

    @if (detail(); as d) {
      <h3>{{ d.invoice_number }}</h3>
      <ol class="timeline">
        @for (step of d.timeline; track step.step) {
          <li [class.reached]="step.reached">{{ stepLabel(step.step) | translate }} @if (step.at) { <small>({{ step.at }})</small> }</li>
        }
      </ol>
      @for (payment of d.payments; track $index) {
        <div>{{ 'SUPPLIER_AREA.VALUE_DATE' | translate }} {{ payment.value_date }} · {{ payment.amount }} {{ payment.currency }} · {{ 'SUPPLIER_AREA.PAYMENT_REFERENCE' | translate }} {{ payment.payment_reference ?? '-' }}</div>
      }
    }

    <nz-modal appModalActions [nzVisible]="visible()" [nzTitle]="'SUPPLIER_AREA.SEND_INVOICE' | translate" (nzOnCancel)="visible.set(false)" (nzOnOk)="send()" okAction="create" [nzOkDisabled]="form.invalid || file() === null">
      <ng-container *nzModalContent>
        <form [formGroup]="form" class="form">
          <label>{{ 'SUPPLIER_AREA.INVOICE_NUMBER' | translate }}<input formControlName="invoice_number" maxlength="50" /></label>
          <label>{{ 'SUPPLIER_AREA.DATE' | translate }}<input type="date" formControlName="date" /></label>
          <label>{{ 'SUPPLIER_AREA.DUE_DATE' | translate }}<input type="date" formControlName="due_date" /></label>
          <label>{{ 'SUPPLIER_AREA.TOTAL_NET' | translate }}<input type="number" min="0" formControlName="total_net" /></label>
          <label>{{ 'SUPPLIER_AREA.TOTAL_TAX' | translate }}<input type="number" min="0" formControlName="total_tax" /></label>
          <label>{{ 'SUPPLIER_AREA.TOTAL' | translate }}<input type="number" min="0" formControlName="total_amount" /></label>
          <label>{{ 'SUPPLIER_AREA.CURRENCY' | translate }}<input formControlName="currency" maxlength="3" /></label>
          <label>{{ 'SUPPLIER_AREA.LINKED_ORDER' | translate }}
            <select formControlName="purchase_order_id">
              <option value="">-</option>
              @for (order of orders(); track order['id']) {
                <option [value]="order['id']">{{ text(order, 'order_number') }}</option>
              }
            </select>
          </label>
          <label>{{ 'SUPPLIER_AREA.LINKED_ASN' | translate }}
            <select formControlName="asn_id">
              <option value="">-</option>
              @for (asn of asns(); track asn.id) {
                <option [value]="asn.id">{{ asn.asn_number }}</option>
              }
            </select>
          </label>
          <label>{{ 'SUPPLIER_AREA.FILE_PDF_XML' | translate }}<input type="file" accept=".pdf,.xml" (change)="file.set(pick($event))" /></label>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .form {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .timeline li {
      opacity: 0.5;
    }
    .timeline li.reached {
      opacity: 1;
      font-weight: 600;
    }
  `,
})
export class AreaInvoicesComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly invoices = signal<AreaRecord[]>([]);
  readonly orders = signal<AreaRecord[]>([]);
  readonly asns = signal<{ id: string; asn_number: string }[]>([]);
  readonly detail = signal<SupplierInvoiceDetail | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly visible = signal(false);
  readonly file = signal<File | null>(null);
  readonly text = text;
  readonly pick = pickedFile;

  readonly form = this.fb.group({
    invoice_number: ['', Validators.required],
    date: ['', Validators.required],
    due_date: [''],
    total_net: [''],
    total_tax: [''],
    total_amount: ['', Validators.required],
    currency: ['EUR'],
    purchase_order_id: [''],
    asn_id: [''],
  });

  processing(invoice: AreaRecord) {
    return statusStyle(PROCESSING_STATUSES, invoice['processing_status']);
  }

  payment(invoice: AreaRecord) {
    return statusStyle(PAYMENT_STATUSES, invoice['payment_status']);
  }

  stepLabel(step: string): string {
    return TIMELINE_STEPS[step] ?? 'SUPPLIER_AREA.STATUS_UNKNOWN';
  }

  ngOnInit(): void {
    this.reload();
    this.api.getPurchaseOrders().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (res) => this.orders.set(res.data), error: () => this.orders.set([]) });
    this.api.getAsns().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (res) => this.asns.set(res.data), error: () => this.asns.set([]) });
  }

  open(): void {
    this.file.set(null);
    this.form.reset({ currency: 'EUR' });
    this.visible.set(true);
  }

  show(id: string): void {
    this.api
      .getInvoice(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.detail.set(res.data), error: () => this.message.error(this.translate.instant('SUPPLIER_AREA.LOAD_ERROR')) });
  }

  send(): void {
    const file = this.file();
    if (!file) {
      return;
    }
    const raw = this.form.getRawValue();
    this.api
      .submitInvoice({
        file,
        invoice_number: raw.invoice_number,
        date: raw.date,
        due_date: textOrNull(raw.due_date),
        total_net: numberOrNull(raw.total_net),
        total_tax: numberOrNull(raw.total_tax),
        total_amount: numberOrNull(raw.total_amount) ?? 0,
        currency: textOrNull(raw.currency),
        purchase_order_id: textOrNull(raw.purchase_order_id),
        asn_id: textOrNull(raw.asn_id),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.visible.set(false);
          this.detail.set(res.data);
          this.message.success(this.translate.instant('SUPPLIER_AREA.INVOICE_SENT'));
          this.reload();
        },
        error: (err: unknown) => this.message.error(apiErrorMessage(err) ?? this.translate.instant('SUPPLIER_AREA.ACTION_ERROR')),
      });
  }

  private reload(): void {
    this.api
      .getInvoices()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.invoices.set(res.data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
