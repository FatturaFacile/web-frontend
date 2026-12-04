import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslator, SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { PortalInvoiceDetail, PortalInvoiceRow } from '../../domain/portal-extras.model';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

const PROCESSING_COLORS: Record<string, string> = { received: 'blue', in_approval: 'gold', approved: 'green', on_hold: 'orange', rejected: 'red' };
const PAYMENT_COLORS: Record<string, string> = { unpaid: 'default', partially_paid: 'gold', paid: 'green' };

/**
 * `/supplier-area/invoices`: the invoices of the supplier with their processing and payment status, the status timeline
 * (received, approval, approved for payment, paid with value date and reference) and the sending of a new invoice as PDF
 * or XML e-invoice, optionally against a purchase order.
 */
@Component({
  selector: 'app-supplier-invoices-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, NzTableModule, NzTimelineModule, ReactiveFormsModule, SupplierTranslatePipe, SupplierStateComponent, SupplierTagComponent],
  template: `
    <h1>{{ 'SUPPLIER_SELF.INVOICE.TITLE' | st }}</h1>
    <button nz-button nzType="primary" type="button" (click)="showForm.set(!showForm())">{{ 'SUPPLIER_SELF.INVOICE.NEW' | st }}</button>

    @if (showForm()) {
      <form [formGroup]="form" (ngSubmit)="submit()" class="invoice-form" novalidate>
        <label>{{ 'SUPPLIER_SELF.INVOICE.NUMBER' | st }}<input formControlName="invoice_number" maxlength="50" /></label>
        <label>{{ 'SUPPLIER_SELF.INVOICE.DATE' | st }}<input type="date" formControlName="date" /></label>
        <label>{{ 'SUPPLIER_SELF.INVOICE.DUE_DATE' | st }}<input type="date" formControlName="due_date" /></label>
        <label>{{ 'SUPPLIER_SELF.INVOICE.NET' | st }}<input inputmode="decimal" formControlName="total_net" /></label>
        <label>{{ 'SUPPLIER_SELF.INVOICE.TAX' | st }}<input inputmode="decimal" formControlName="total_tax" /></label>
        <label>{{ 'SUPPLIER_SELF.INVOICE.TOTAL' | st }}<input inputmode="decimal" formControlName="total_amount" /></label>
        <label>{{ 'SUPPLIER_SELF.INVOICE.ORDER' | st }}<input formControlName="purchase_order_id" maxlength="36" /></label>
        <label>{{ 'SUPPLIER_SELF.INVOICE.FILE' | st }}<input type="file" accept=".pdf,.xml" (change)="pick($event)" /></label>
        <button nz-button nzType="primary" type="submit" [nzLoading]="saving()" [disabled]="form.invalid || file() === null">
          {{ 'SUPPLIER_SELF.INVOICE.SEND' | st }}
        </button>
      </form>
    }

    <app-supplier-state [loading]="loading()" [error]="error()" [empty]="rows().length === 0" (retry)="load()">
      <nz-table #table [nzData]="rows()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'SUPPLIER_SELF.INVOICE.NUMBER' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.INVOICE.DATE' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.INVOICE.TOTAL' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.INVOICE.PROCESSING_STATUS' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.INVOICE.PAYMENT_STATUS' | st }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>{{ row.invoice_number }}</td>
              <td>{{ fmt.date(row.date) }}</td>
              <td>{{ row.total_amount }} {{ row.currency }}</td>
              <td><app-supplier-tag prefix="SUPPLIER_SELF.INVOICE.PROCESSING" [value]="row.processing_status" [color]="processingColor(row.processing_status)" /></td>
              <td><app-supplier-tag prefix="SUPPLIER_SELF.INVOICE.PAYMENT" [value]="row.payment_status" [color]="paymentColor(row.payment_status)" /></td>
              <td><button nz-button nzSize="small" type="button" (click)="open(row)">{{ 'SUPPLIER_SELF.INVOICE.TIMELINE' | st }}</button></td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-supplier-state>

    @if (detail(); as invoice) {
      <section class="timeline">
        <h2>{{ invoice.invoice_number }}</h2>
        <nz-timeline>
          @for (step of invoice.timeline; track step.step) {
            <nz-timeline-item [nzColor]="step.reached ? 'green' : 'gray'">
              {{ 'SUPPLIER_SELF.INVOICE.STEP.' + step.step | st }}
              @if (step.at) {
                <small>{{ fmt.dateTime(step.at) }}</small>
              }
            </nz-timeline-item>
          }
        </nz-timeline>
        @for (payment of invoice.payments; track $index) {
          <p>
            {{ 'SUPPLIER_SELF.INVOICE.PAID_ON' | st: { date: fmt.date(payment.value_date), amount: payment.amount + ' ' + payment.currency } }}
            @if (payment.payment_reference) {
              — {{ payment.payment_reference }}
            }
          </p>
        }
        @if (invoice.matching; as matching) {
          <h3>{{ 'SUPPLIER_SELF.INVOICE.MATCHING.TITLE' | st }}</h3>
          @if (matching.status) {
            <p data-test="matching-status">
              {{ 'SUPPLIER_SELF.INVOICE.MATCHING.STATUS' | st }}:
              <app-supplier-tag prefix="SUPPLIER_SELF.INVOICE.MATCHING.STATE" [value]="matching.status" color="blue" />
            </p>
          }
          @if (matching.totals; as totals) {
            <p data-test="matching-totals">
              {{ 'SUPPLIER_SELF.INVOICE.MATCHING.ORDERED_VALUE' | st }}: {{ totals.ordered_value }} ·
              {{ 'SUPPLIER_SELF.INVOICE.MATCHING.RECEIVED_VALUE' | st }}: {{ totals.received_value }} ·
              {{ 'SUPPLIER_SELF.INVOICE.MATCHING.INVOICE_NET' | st }}: {{ totals.invoice_net }} ·
              {{ 'SUPPLIER_SELF.INVOICE.MATCHING.VARIANCE' | st }}: {{ totals.variance_amount }} ({{ totals.variance_percentage }} %)
            </p>
          }
          <nz-table nzSize="small" data-test="matching-lines" [nzData]="matching.lines" [nzFrontPagination]="false">
            <thead>
              <tr>
                <th>{{ 'SUPPLIER_SELF.INVOICE.MATCHING.LINE' | st }}</th>
                <th>{{ 'SUPPLIER_SELF.INVOICE.MATCHING.UNIT_PRICE' | st }}</th>
                <th>{{ 'SUPPLIER_SELF.INVOICE.MATCHING.ORDERED' | st }}</th>
                <th>{{ 'SUPPLIER_SELF.INVOICE.MATCHING.RECEIVED' | st }}</th>
                <th>{{ 'SUPPLIER_SELF.INVOICE.MATCHING.INVOICED' | st }}</th>
                <th>{{ 'SUPPLIER_SELF.INVOICE.MATCHING.TO_INVOICE' | st }}</th>
                <th>{{ 'SUPPLIER_SELF.INVOICE.MATCHING.FLAGS' | st }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of matching.lines; track line.line_number) {
                <tr>
                  <td>{{ line.line_number }} {{ line.description }}</td>
                  <td>{{ line.unit_price }}</td>
                  <td>{{ line.quantity_ordered }} {{ line.uom }}</td>
                  <td>{{ line.quantity_received }}</td>
                  <td>{{ line.quantity_invoiced }}</td>
                  <td>{{ line.quantity_to_invoice }}</td>
                  <td>
                    @for (flag of line.flags; track flag) {
                      <app-supplier-tag prefix="SUPPLIER_SELF.INVOICE.MATCHING.FLAG" [value]="flag" color="orange" />
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </section>
    }
  `,
  styles: `
    .invoice-form {
      display: grid;
      gap: 8px;
      max-width: 420px;
      margin: 12px 0;
    }
    .timeline {
      margin-top: 16px;
    }
    small {
      display: block;
      color: #8c8c8c;
    }
  `,
})
export class SupplierInvoicesPageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly errors = inject(SupplierErrorFormatter);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(FormBuilder);
  protected readonly fmt = inject(SupplierFormat);

  protected readonly rows = signal<PortalInvoiceRow[]>([]);
  protected readonly detail = signal<PortalInvoiceDetail | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly showForm = signal(false);
  protected readonly file = signal<File | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    invoice_number: ['', [Validators.required, Validators.maxLength(50)]],
    date: ['', Validators.required],
    due_date: [''],
    total_net: [''],
    total_tax: [''],
    total_amount: ['', [Validators.required, Validators.pattern(/^\d+([.,]\d{1,2})?$/)]],
    purchase_order_id: [''],
  });

  ngOnInit(): void {
    this.load();
  }

  protected processingColor(status: string): string {
    return PROCESSING_COLORS[status] ?? 'default';
  }

  protected paymentColor(status: string): string {
    return PAYMENT_COLORS[status] ?? 'default';
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.invoices().subscribe({
      next: (rows) => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (cause: unknown) => {
        this.error.set(this.errors.message(cause));
        this.loading.set(false);
      },
    });
  }

  protected open(row: PortalInvoiceRow): void {
    this.repository.invoice(row.id).subscribe({
      next: (detail) => this.detail.set(detail),
      error: (cause: unknown) => this.message.error(this.errors.message(cause)),
    });
  }

  protected pick(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.item(0) ?? null);
  }

  protected submit(): void {
    const file = this.file();
    if (file === null || this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.repository
      .submitInvoice({
        file,
        invoice_number: value.invoice_number.trim(),
        date: value.date,
        due_date: value.due_date || null,
        total_net: value.total_net ? value.total_net.replace(',', '.') : null,
        total_tax: value.total_tax ? value.total_tax.replace(',', '.') : null,
        total_amount: value.total_amount.replace(',', '.'),
        currency: null,
        purchase_order_id: value.purchase_order_id || null,
        notes: null,
      })
      .subscribe({
        next: (detail) => {
          this.saving.set(false);
          this.showForm.set(false);
          this.form.reset();
          this.file.set(null);
          this.detail.set(detail);
          this.message.success(this.translator.t('SUPPLIER_SELF.INVOICE.SENT'));
          this.load();
        },
        error: (cause: unknown) => {
          this.saving.set(false);
          this.message.error(this.errors.message(cause));
        },
      });
  }
}
