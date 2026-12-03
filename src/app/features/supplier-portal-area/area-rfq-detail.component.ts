import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormGroup, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AreaRecord, SupplierBidLinePayload, SupplierPortalAreaApiService, SupplierRfqAttachment, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { apiErrorMessage, numberOrNull, pickedFile, saveBlob, text, textOrNull } from './supplier-area.utils';

/** One request for quotation: tender documents and the quote form (draft, submit, revise until the deadline). */
@Component({
  selector: 'app-area-rfq-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, NzCardModule, NzTagModule, ReactiveFormsModule, RouterLink, TranslatePipe],
  template: `
    <a routerLink="/supplier-portal-area/rfqs">{{ 'SUPPLIER_AREA.BACK' | translate }}</a>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    }
    @if (rfq(); as r) {
      <h2>{{ text(r, 'rfq_number') }} - {{ text(r, 'title') }}</h2>
      <p>{{ 'SUPPLIER_AREA.DEADLINE' | translate }}: {{ text(r, 'response_deadline') }} · {{ text(r, 'currency') }}</p>
      @if (text(r, 'notes')) {
        <p>{{ text(r, 'notes') }}</p>
      }

      <nz-card [nzTitle]="'SUPPLIER_AREA.TENDER_DOCUMENTS' | translate" class="block">
        @for (file of attachments(); track file.id) {
          <button nz-button nzType="link" (click)="download(file)">{{ file.file_name }}</button>
        } @empty {
          <span>{{ 'SUPPLIER_AREA.NO_DOCUMENTS' | translate }}</span>
        }
      </nz-card>

      @if (r['can_quote'] === true) {
        <nz-card [nzTitle]="'SUPPLIER_AREA.YOUR_QUOTE' | translate" class="block">
          <form [formGroup]="form" class="form">
            <label>{{ 'SUPPLIER_AREA.QUOTE_REFERENCE' | translate }}<input formControlName="supplier_quote_reference" /></label>
            <label>{{ 'SUPPLIER_AREA.CURRENCY' | translate }}<input formControlName="currency_code" maxlength="3" /></label>
            <label>{{ 'SUPPLIER_AREA.VALID_UNTIL' | translate }}<input type="date" formControlName="valid_until" /></label>
            <label>{{ 'SUPPLIER_AREA.PAYMENT_TERMS_DAYS' | translate }}<input type="number" min="0" formControlName="payment_terms_days" /></label>
            <label>{{ 'SUPPLIER_AREA.INCOTERMS' | translate }}<input formControlName="incoterms" maxlength="16" /></label>
            <label>{{ 'SUPPLIER_AREA.SHIPPING_COST' | translate }}<input type="number" min="0" formControlName="shipping_cost" /></label>
            <label class="wide">{{ 'SUPPLIER_AREA.NOTES' | translate }}<textarea rows="2" formControlName="general_notes"></textarea></label>

            <div class="wide" formArrayName="lines">
              @for (line of lines.controls; track $index) {
                <fieldset [formGroupName]="$index" class="line">
                  <legend>{{ lineLabel($index) }}</legend>
                  <label><input type="checkbox" formControlName="is_no_bid" /> {{ 'SUPPLIER_AREA.NO_BID' | translate }}</label>
                  <label>{{ 'SUPPLIER_AREA.QUANTITY' | translate }}<input type="number" min="0" formControlName="quoted_quantity" /></label>
                  <label>{{ 'SUPPLIER_AREA.UNIT_PRICE' | translate }}<input type="number" min="0" formControlName="unit_price" /></label>
                  <label>{{ 'SUPPLIER_AREA.DISCOUNT_PERCENT' | translate }}<input type="number" min="0" max="100" formControlName="discount_percent" /></label>
                  <label>{{ 'SUPPLIER_AREA.LEAD_TIME_DAYS' | translate }}<input type="number" min="0" formControlName="lead_time_days" /></label>
                  <label>{{ 'SUPPLIER_AREA.MOQ' | translate }}<input type="number" min="0" formControlName="minimum_order_quantity" /></label>
                  <label>{{ 'SUPPLIER_AREA.PROMISED_DATE' | translate }}<input type="date" formControlName="promised_delivery_date" /></label>
                  <label>{{ 'SUPPLIER_AREA.NOTES' | translate }}<input formControlName="supplier_notes" /></label>
                </fieldset>
              }
            </div>

            <label class="wide">{{ 'SUPPLIER_AREA.QUOTE_ATTACHMENT' | translate }}<input type="file" (change)="attachment.set(pick($event))" /></label>
          </form>
          <div class="actions">
            <button nz-button [disabled]="busy()" (click)="send('draft')">{{ 'SUPPLIER_AREA.SAVE_DRAFT' | translate }}</button>
            <button nz-button nzType="primary" [disabled]="busy()" (click)="send('submit')">{{ 'SUPPLIER_AREA.SUBMIT_QUOTE' | translate }}</button>
            <button nz-button nzDanger [disabled]="busy()" (click)="decline()">{{ 'SUPPLIER_AREA.DECLINE_RFQ' | translate }}</button>
          </div>
        </nz-card>
      } @else {
        <nz-alert nzType="info" nzShowIcon [nzMessage]="'SUPPLIER_AREA.QUOTE_CLOSED' | translate" />
      }
    }
  `,
  styles: `
    .block {
      margin-top: 16px;
    }
    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
    }
    .form label {
      display: flex;
      flex-direction: column;
      gap: 4px;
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
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class AreaRfqDetailComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly route = inject(ActivatedRoute);

  /** Route parameter. */
  readonly id = signal(this.route.snapshot.paramMap.get('id') ?? '');

  readonly rfq = signal<AreaRecord | null>(null);
  readonly attachments = signal<SupplierRfqAttachment[]>([]);
  readonly attachment = signal<File | null>(null);
  readonly error = signal(false);
  readonly busy = signal(false);
  readonly text = text;
  readonly pick = pickedFile;

  readonly form = this.fb.group({
    supplier_quote_reference: [''],
    currency_code: [''],
    valid_until: [''],
    payment_terms_days: [''],
    incoterms: [''],
    shipping_cost: [''],
    general_notes: [''],
    lines: this.fb.array<FormGroup>([]),
  });

  get lines(): FormArray<FormGroup> {
    return this.form.controls.lines;
  }

  ngOnInit(): void {
    this.api
      .getRfq(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.load(res.data), error: () => this.error.set(true) });
    this.api
      .getRfqAttachments(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.attachments.set(res.data), error: () => this.attachments.set([]) });
  }

  lineLabel(index: number): string {
    const rfqLines = (this.rfq()?.['lines'] as AreaRecord[] | undefined) ?? [];
    const line = rfqLines[index];
    return line ? `${text(line, 'line_number')} - ${text(line, 'description')} (${text(line, 'quantity')} ${text(line, 'uom')})` : String(index + 1);
  }

  download(file: SupplierRfqAttachment): void {
    this.api
      .downloadRfqAttachment(this.id(), file.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (blob) => saveBlob(blob, file.file_name), error: () => this.message.error(this.translate.instant('SUPPLIER_AREA.ACTION_ERROR')) });
  }

  send(action: 'draft' | 'submit'): void {
    const raw = this.form.getRawValue();
    const lines: SupplierBidLinePayload[] = raw.lines.map((line: Record<string, unknown>, index: number) => ({
      rfq_line_id: String(((this.rfq()?.['lines'] as AreaRecord[] | undefined) ?? [])[index]?.['id'] ?? ''),
      is_no_bid: line['is_no_bid'] === true,
      quoted_quantity: numberOrNull(line['quoted_quantity']),
      unit_price: numberOrNull(line['unit_price']),
      discount_percent: numberOrNull(line['discount_percent']),
      lead_time_days: numberOrNull(line['lead_time_days']),
      minimum_order_quantity: numberOrNull(line['minimum_order_quantity']),
      promised_delivery_date: textOrNull(line['promised_delivery_date']),
      supplier_notes: textOrNull(line['supplier_notes']),
    }));

    this.busy.set(true);
    this.api
      .submitBid(this.id(), {
        action,
        supplier_quote_reference: textOrNull(raw.supplier_quote_reference),
        currency_code: textOrNull(raw.currency_code),
        payment_terms_days: numberOrNull(raw.payment_terms_days),
        incoterms: textOrNull(raw.incoterms),
        shipping_cost: numberOrNull(raw.shipping_cost),
        valid_until: textOrNull(raw.valid_until),
        general_notes: textOrNull(raw.general_notes),
        lines,
        quote_attachment: this.attachment(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.message.success(this.translate.instant(action === 'draft' ? 'SUPPLIER_AREA.DRAFT_SAVED' : 'SUPPLIER_AREA.QUOTE_SUBMITTED'));
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.message.error(apiErrorMessage(err) ?? this.translate.instant('SUPPLIER_AREA.ACTION_ERROR'));
        },
      });
  }

  decline(): void {
    this.busy.set(true);
    this.api
      .declineRfq(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.rfq.update((current) => (current ? { ...current, can_quote: false, invitation_status: 'declined' } : current));
          this.message.success(this.translate.instant('SUPPLIER_AREA.RFQ_DECLINED'));
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.message.error(apiErrorMessage(err) ?? this.translate.instant('SUPPLIER_AREA.ACTION_ERROR'));
        },
      });
  }

  private load(data: AreaRecord): void {
    this.rfq.set(data);
    const quote = data['quote'] as AreaRecord | null | undefined;
    const sent = new Map(((quote?.['lines'] as AreaRecord[] | undefined) ?? []).map((line) => [text(line, 'rfq_line_id'), line]));
    this.form.patchValue({ currency_code: text(data, 'currency'), supplier_quote_reference: quote ? text(quote, 'quote_reference') : '', valid_until: quote ? text(quote, 'valid_until') : '' });
    this.lines.clear();
    for (const rfqLine of (data['lines'] as AreaRecord[] | undefined) ?? []) {
      const own = sent.get(text(rfqLine, 'id'));
      this.lines.push(
        this.fb.group({
          is_no_bid: [false],
          quoted_quantity: [own ? text(own, 'quantity') : text(rfqLine, 'quantity')],
          unit_price: [own ? text(own, 'unit_price') : ''],
          discount_percent: [''],
          lead_time_days: [own ? text(own, 'lead_time_days') : ''],
          minimum_order_quantity: [''],
          promised_delivery_date: [''],
          supplier_notes: [''],
        }),
      );
    }
  }
}
