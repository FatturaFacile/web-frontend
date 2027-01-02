import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { saveBlob, filenameFromResponse, formatFileSize } from '../../core/supplier-file-download';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslator, SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { BidLineInput, PortalRfqDetail, RfqAttachment } from '../../domain/portal-extras.model';
import { SupplierStateComponent } from '../../ui/supplier-ui.components';

/**
 * `/supplier-area/rfqs/:id`: the tender documents and the quote of one request for quotation: price, discount, lead time,
 * minimum order quantity and notes per line (or no bid), validity, payment terms and an attachment; saved as a draft,
 * submitted and revised until the deadline.
 */
@Component({
  selector: 'app-supplier-rfq-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, ReactiveFormsModule, SupplierTranslatePipe, SupplierStateComponent],
  template: `
    <app-supplier-state [loading]="loading()" [error]="error()" (retry)="load()">
      @if (rfq(); as data) {
        <h1>{{ data.rfq_number }} — {{ data.title }}</h1>
        <p>{{ 'SUPPLIER_SELF.RFQ.DEADLINE' | st }}: {{ fmt.date(data.response_deadline) }} ({{ data.currency }})</p>
        @if (data.notes) {
          <p>{{ data.notes }}</p>
        }

        @if (attachments().length > 0) {
          <h2>{{ 'SUPPLIER_SELF.RFQ.DOCUMENTS' | st }}</h2>
          <ul>
            @for (attachment of attachments(); track attachment.id) {
              <li>
                <button nz-button nzType="link" type="button" (click)="download(attachment)">{{ attachment.file_name }}</button>
                <small>{{ size(attachment.size_bytes) }}</small>
              </li>
            }
          </ul>
        }

        @if (data.can_quote) {
          <form [formGroup]="form" (ngSubmit)="send('submit')" class="bid" novalidate>
            <h2>{{ 'SUPPLIER_SELF.RFQ.QUOTE' | st }}</h2>
            <label>{{ 'SUPPLIER_SELF.RFQ.REFERENCE' | st }}<input formControlName="supplier_quote_reference" maxlength="100" /></label>
            <label>{{ 'SUPPLIER_SELF.RFQ.VALID_UNTIL' | st }}<input type="date" formControlName="valid_until" /></label>
            <label>{{ 'SUPPLIER_SELF.RFQ.PAYMENT_TERMS' | st }}<input type="number" min="0" max="365" formControlName="payment_terms_days" /></label>
            <label>{{ 'SUPPLIER_SELF.RFQ.INCOTERMS' | st }}<input formControlName="incoterms" maxlength="16" /></label>

            <div formArrayName="lines" class="lines">
              @for (line of lines.controls; track $index) {
                <fieldset [formGroupName]="$index">
                  <legend>{{ data.lines[$index]?.description }} ({{ data.lines[$index]?.quantity }} {{ data.lines[$index]?.uom }})</legend>
                  <label><input type="checkbox" formControlName="is_no_bid" /> {{ 'SUPPLIER_SELF.RFQ.NO_BID' | st }}</label>
                  <label>{{ 'SUPPLIER_SELF.RFQ.UNIT_PRICE' | st }}<input inputmode="decimal" formControlName="unit_price" /></label>
                  <label>{{ 'SUPPLIER_SELF.RFQ.QUANTITY' | st }}<input inputmode="decimal" formControlName="quoted_quantity" /></label>
                  <label>{{ 'SUPPLIER_SELF.RFQ.LEAD_TIME' | st }}<input type="number" min="0" formControlName="lead_time_days" /></label>
                  <label>{{ 'SUPPLIER_SELF.RFQ.MOQ' | st }}<input inputmode="decimal" formControlName="minimum_order_quantity" /></label>
                  <label>{{ 'SUPPLIER_SELF.RFQ.NOTES' | st }}<input formControlName="supplier_notes" maxlength="1000" /></label>
                </fieldset>
              }
            </div>

            <label>{{ 'SUPPLIER_SELF.RFQ.GENERAL_NOTES' | st }}<textarea formControlName="general_notes" rows="2" maxlength="4000"></textarea></label>
            <label>{{ 'SUPPLIER_SELF.RFQ.ATTACHMENT' | st }}<input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg" (change)="pick($event)" /></label>

            <div class="actions">
              <button nz-button type="button" [nzLoading]="saving()" (click)="send('draft')">{{ 'SUPPLIER_SELF.RFQ.SAVE_DRAFT' | st }}</button>
              <button nz-button nzType="primary" type="submit" [nzLoading]="saving()" [disabled]="form.invalid">{{ 'SUPPLIER_SELF.RFQ.SUBMIT' | st }}</button>
              <button nz-button nzDanger type="button" (click)="decline()">{{ 'SUPPLIER_SELF.RFQ.DECLINE' | st }}</button>
            </div>
          </form>
        } @else {
          <p>{{ 'SUPPLIER_SELF.RFQ.CLOSED' | st }}</p>
        }
      }
    </app-supplier-state>
  `,
  styles: `
    .bid {
      display: grid;
      gap: 8px;
      max-width: 560px;
    }
    fieldset {
      display: grid;
      gap: 6px;
      margin: 0 0 8px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    small {
      margin-left: 8px;
      color: #8c8c8c;
    }
  `,
})
export class SupplierRfqDetailPageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly errors = inject(SupplierErrorFormatter);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  protected readonly fmt = inject(SupplierFormat);

  protected readonly rfq = signal<PortalRfqDetail | null>(null);
  protected readonly attachments = signal<RfqAttachment[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  private attachment: File | null = null;

  protected readonly form = this.fb.nonNullable.group({
    supplier_quote_reference: [''],
    valid_until: [''],
    payment_terms_days: [30],
    incoterms: [''],
    general_notes: [''],
    lines: this.fb.array([] as ReturnType<SupplierRfqDetailPageComponent['lineGroup']>[]),
  });

  protected get lines(): FormArray {
    return this.form.controls.lines as FormArray;
  }

  ngOnInit(): void {
    this.load();
  }

  private lineGroup() {
    return this.fb.nonNullable.group({
      is_no_bid: [false],
      unit_price: ['', [Validators.pattern(/^\d+([.,]\d{1,4})?$/)]],
      quoted_quantity: [''],
      lead_time_days: [null as number | null],
      minimum_order_quantity: [''],
      supplier_notes: [''],
    });
  }

  protected size(bytes: number): string {
    return formatFileSize(bytes);
  }

  protected load(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.loading.set(true);
    this.error.set(null);
    this.repository.rfq(id).subscribe({
      next: (rfq) => {
        this.rfq.set(rfq);
        this.lines.clear();
        rfq.lines.forEach(() => this.lines.push(this.lineGroup()));
        this.fill(rfq);
        this.loading.set(false);
      },
      error: (cause: unknown) => {
        this.error.set(this.errors.message(cause));
        this.loading.set(false);
      },
    });
    this.repository.rfqAttachments(id).subscribe({ next: (list) => this.attachments.set(list), error: () => undefined });
  }

  /** Puts the saved bid back into the form, so that revising it does not mean typing it again. */
  private fill(rfq: PortalRfqDetail): void {
    const quote = rfq.quote;
    if (!quote) {
      return;
    }
    this.form.patchValue({
      supplier_quote_reference: quote.quote_reference ?? '',
      valid_until: quote.valid_until ?? '',
      payment_terms_days: quote.payment_terms_days,
      incoterms: quote.incoterms ?? '',
      general_notes: quote.general_notes ?? '',
    });
    rfq.lines.forEach((line, index) => {
      const saved = quote.lines.find((candidate) => candidate.rfq_line_id === line.id);
      if (saved) {
        this.lines.at(index).patchValue({
          is_no_bid: saved.is_no_bid,
          unit_price: saved.is_no_bid ? '' : saved.unit_price,
          quoted_quantity: saved.is_no_bid ? '' : saved.quantity,
          lead_time_days: saved.lead_time_days,
          minimum_order_quantity: saved.minimum_order_quantity ?? '',
          supplier_notes: saved.supplier_notes ?? '',
        });
      }
    });
  }

  protected pick(event: Event): void {
    this.attachment = (event.target as HTMLInputElement).files?.item(0) ?? null;
  }

  protected download(attachment: RfqAttachment): void {
    const rfq = this.rfq();
    if (rfq === null) {
      return;
    }
    this.repository.downloadRfqAttachment(rfq.id, attachment.id).subscribe({
      next: (response) => {
        if (response.body) {
          saveBlob(response.body, filenameFromResponse(response, attachment.file_name));
        }
      },
      error: (cause: unknown) => this.message.error(this.errors.message(cause)),
    });
  }

  protected send(action: 'draft' | 'submit'): void {
    const rfq = this.rfq();
    if (rfq === null || this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const lines: BidLineInput[] = rfq.lines.map((line, index) => {
      const entered = this.lines.at(index).getRawValue() as {
        is_no_bid: boolean;
        unit_price: string;
        quoted_quantity: string;
        lead_time_days: number | null;
        minimum_order_quantity: string;
        supplier_notes: string;
      };
      return {
        rfq_line_id: line.id,
        is_no_bid: entered.is_no_bid,
        unit_price: entered.unit_price.replace(',', '.'),
        quoted_quantity: entered.quoted_quantity ? entered.quoted_quantity.replace(',', '.') : null,
        lead_time_days: entered.lead_time_days,
        minimum_order_quantity: entered.minimum_order_quantity ? entered.minimum_order_quantity.replace(',', '.') : null,
        supplier_notes: entered.supplier_notes || null,
      };
    });
    this.saving.set(true);
    this.repository
      .submitBid(rfq.id, {
        action,
        supplier_quote_reference: value.supplier_quote_reference || null,
        valid_until: value.valid_until || null,
        payment_terms_days: value.payment_terms_days,
        incoterms: value.incoterms || null,
        general_notes: value.general_notes || null,
        lines,
        attachment: this.attachment,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.message.success(this.translator.t(action === 'draft' ? 'SUPPLIER_SELF.RFQ.DRAFT_SAVED' : 'SUPPLIER_SELF.RFQ.SUBMITTED'));
        },
        error: (cause: unknown) => {
          this.saving.set(false);
          this.message.error(this.errors.message(cause));
        },
      });
  }

  protected decline(): void {
    const rfq = this.rfq();
    if (rfq === null) {
      return;
    }
    this.repository.declineRfq(rfq.id).subscribe({
      next: () => {
        this.message.success(this.translator.t('SUPPLIER_SELF.RFQ.DECLINED'));
        this.load();
      },
      error: (cause: unknown) => this.message.error(this.errors.message(cause)),
    });
  }
}
