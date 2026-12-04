import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { I18nService, NsoOrder, NsoOrderLine, NsoResponseAction } from '@core';
import { TranslatePipe } from '@shared';
import { ArCustomerSelectComponent } from '../receivables/ar-customer-select.component';
import { ProductSelectComponent } from '../field-service/components/product-select/product-select.component';
import {
  allowedActions,
  buildResolveLines,
  buildRespondPayload,
  canGenerateInvoice,
  canResolve,
  draftsOf,
  matchColor,
  noteRequired,
  NsoLineDraft,
  respondProblems,
  statusColor,
  unmatchedLines,
} from './nso.util';
import { NsoOrdersStore } from './pa.stores';

/** Regulatory identifiers of an order line: the labels are the acronyms of the standards, not translatable words. */
const LINE_CODE_FIELDS: {
  field: 'aic_code' | 'dm_code' | 'cpv_code' | 'gtin';
  abbreviation: string;
}[] = [
  { field: 'aic_code', abbreviation: 'AIC' },
  { field: 'dm_code', abbreviation: 'DM' },
  { field: 'cpv_code', abbreviation: 'CPV' },
  { field: 'gtin', abbreviation: 'GTIN' },
];

/**
 * Detail of an NSO order (issue #285): header and identification triplet, lines with their codes and matched
 * product, history, the resolution of the customer and products the automatic match left open, the answers of the
 * supplier and the generation of the PA invoice. Texts are keys of the translation store; the refusals come from the API.
 */
@Component({
  selector: 'app-nso-order-detail',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzTableModule,
    NzTagModule,
    NzTimelineModule,
    ArCustomerSelectComponent,
    ProductSelectComponent,
    RouterLink,
    TranslatePipe,
  ],
  styles: [
    'section { margin-bottom: var(--space-4, 16px); }',
    'h4 { margin: 0 0 var(--space-2, 8px); }',
    '.row { display: flex; gap: var(--space-2, 8px); flex-wrap: wrap; align-items: center; }',
    '.field { display: grid; gap: 4px; margin-bottom: var(--space-2, 8px); }',
    '.codes { display: flex; flex-wrap: wrap; gap: 4px; }',
    '.muted { color: var(--text-secondary, rgba(0, 0, 0, 0.65)); }',
    '.num { text-align: right; font-variant-numeric: tabular-nums; }',
    'nz-alert { display: block; margin-bottom: var(--space-2, 8px); }',
  ],
  template: `
    <section aria-labelledby="nso-detail-header">
      <h4 id="nso-detail-header">{{ order().order_id }}</h4>
      <div class="row">
        <nz-tag [nzColor]="statusColor(order().status)" data-testid="nso-status">{{
          'PA.NSO.STATUS.' + order().status | translate
        }}</nz-tag>
        <nz-tag [nzColor]="matchColor(order().match_status)" data-testid="nso-match">{{
          'PA.NSO.MATCH.' + order().match_status | translate
        }}</nz-tag>
        @if (order().cycle) {
          <nz-tag>{{ 'PA.NSO.CYCLE.' + order().cycle | translate }}</nz-tag>
        }
      </div>
      <nz-descriptions nzSize="small" [nzColumn]="1" nzBordered>
        <nz-descriptions-item [nzTitle]="'PA.UI.nso.col_date' | translate">{{
          order().issue_date | date: 'mediumDate'
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'PA.UI.nso.col_buyer' | translate">
          {{ order().buyer_name }}
          @if (order().buyer_vat) {
            <small class="muted"> {{ order().buyer_vat }}</small>
          }
          @if (order().buyer_ipa_code) {
            <small class="muted"> {{ order().buyer_ipa_code }}</small>
          }
        </nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'PA.UI.nso.triplet' | translate">{{
          order().triplet
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'PA.UI.nso.endpoint' | translate">{{
          order().buyer_endpoint_id
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'PA.UI.nso.agreement_code' | translate">{{
          order().agreement_code
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'PA.UI.invoice.cig' | translate">{{
          order().cig
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'PA.UI.invoice.cup' | translate">{{
          order().cup
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'PA.UI.nso.delivery' | translate">
          {{ deliveryText() }}
        </nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'PA.UI.nso.requested_delivery' | translate">{{
          order().delivery.requested_date | date: 'mediumDate'
        }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'PA.UI.nso.col_total' | translate"
          >{{ order().total_gross | number: '1.2-2' }} {{ order().currency }}</nz-descriptions-item
        >
        @if (order().note) {
          <nz-descriptions-item [nzTitle]="'PA.UI.nso.note' | translate">{{
            order().note
          }}</nz-descriptions-item>
        }
        @if (order().received_via; as via) {
          <nz-descriptions-item>
            {{
              'PA.UI.nso.received_via' | translate: { via: ('PA.UI.nso.via.' + via | translate) }
            }}
          </nz-descriptions-item>
        }
      </nz-descriptions>
      <div class="row">
        @if (order().sales_order_id; as salesOrder) {
          <a
            nz-button
            nzType="link"
            [routerLink]="['/sales/workspace/orders', salesOrder]"
            data-testid="nso-sales-order-link"
            >{{ 'PA.UI.nso.open_sales_order' | translate }}</a
          >
        }
        @if (order().invoice_id; as invoice) {
          <a
            nz-button
            nzType="link"
            [routerLink]="['/sales/invoices']"
            [queryParams]="{ invoice: invoice }"
            data-testid="nso-invoice-link"
            >{{ 'PA.UI.nso.open_invoice' | translate }}</a
          >
        }
      </div>
    </section>

    @if (error(); as text) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="text" data-testid="nso-error" />
    }

    @if (resolvable()) {
      <section aria-labelledby="nso-resolve-title" data-testid="nso-resolve">
        <h4 id="nso-resolve-title">{{ 'PA.UI.nso.resolve_title' | translate }}</h4>
        @if (!order().contact_id) {
          <p class="muted">{{ 'PA.UI.nso.unmatched_customer' | translate }}</p>
        }
        <div class="field">
          <span id="nso-resolve-customer">{{ 'PA.UI.nso.resolve_customer' | translate }}</span>
          <app-ar-customer-select
            [customerId]="contactId()"
            (customerChange)="contactId.set($event?.id ?? null)"
          />
        </div>
        @if (unmatched().length > 0) {
          <p class="muted">
            {{ 'PA.UI.nso.unmatched_lines' | translate: { count: unmatched().length } }}
          </p>
          @for (line of unmatched(); track line.id) {
            <div class="field">
              <span [id]="'nso-resolve-line-' + line.line_id"
                >{{ line.line_id }} - {{ line.item_name || line.description }}</span
              >
              <app-fsm-product-select
                [inputId]="'nso-resolve-product-' + line.line_id"
                [placeholder]="'PA.UI.nso.resolve_product' | translate"
                [ngModel]="chosen()[line.line_id] ?? null"
                (ngModelChange)="chooseProduct(line.line_id, $event)"
              />
            </div>
          }
        }
        <button
          nz-button
          nzType="primary"
          type="button"
          data-testid="nso-resolve-save"
          [nzLoading]="store.busy()"
          (click)="resolve()"
        >
          {{ 'PA.UI.nso.resolve_save' | translate }}
        </button>
      </section>
    }

    <section aria-labelledby="nso-lines-title">
      <h4 id="nso-lines-title">{{ 'PA.UI.nso.lines' | translate }}</h4>
      <nz-table
        #linesTable
        nzSize="small"
        [nzData]="order().lines ?? []"
        [nzShowPagination]="false"
        [nzFrontPagination]="false"
      >
        <thead>
          <tr>
            <th>{{ 'PA.UI.nso.line_id' | translate }}</th>
            <th>{{ 'PA.UI.nso.line_description' | translate }}</th>
            <th>{{ 'PA.UI.nso.line_codes' | translate }}</th>
            <th class="num">{{ 'PA.UI.nso.line_quantity' | translate }}</th>
            <th class="num">{{ 'PA.UI.nso.line_price' | translate }}</th>
            <th class="num">{{ 'PA.UI.nso.line_vat' | translate }}</th>
            <th class="num">{{ 'PA.UI.nso.line_total' | translate }}</th>
            <th>{{ 'PA.UI.nso.line_product' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of linesTable.data; track line.id) {
            <tr data-testid="nso-line">
              <td>{{ line.line_id }}</td>
              <td>
                {{ line.item_name || line.description }}
                @if (line.cig || line.cup) {
                  <small class="muted"> {{ line.cig }} {{ line.cup }}</small>
                }
              </td>
              <td>
                <span class="codes">
                  @for (code of codesOf(line); track code.abbreviation) {
                    <nz-tag>{{ code.abbreviation }} {{ code.value }}</nz-tag>
                  }
                </span>
              </td>
              <td class="num">{{ line.quantity | number: '1.0-4' }}</td>
              <td class="num">{{ line.unit_price | number: '1.2-4' }}</td>
              <td class="num">{{ line.vat_rate | number: '1.0-2' }}</td>
              <td class="num">{{ line.line_total | number: '1.2-2' }}</td>
              <td>
                @if (line.product_id) {
                  <nz-tag nzColor="green">{{ 'PA.NSO.MATCH.matched' | translate }}</nz-tag>
                  @if (line.matched_by) {
                    <small class="muted">{{
                      'PA.UI.nso.matched_by' | translate: { by: line.matched_by }
                    }}</small>
                  }
                } @else {
                  <nz-tag nzColor="red">{{ 'PA.NSO.MATCH.unmatched' | translate }}</nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </section>

    @if (actions().length > 0 || canInvoice()) {
      <section aria-labelledby="nso-respond-title" data-testid="nso-respond">
        <h4 id="nso-respond-title">{{ 'PA.UI.nso.respond_title' | translate }}</h4>
        <div class="row">
          @for (item of actions(); track item) {
            <button
              nz-button
              type="button"
              [nzType]="action() === item ? 'primary' : 'default'"
              [attr.data-testid]="'nso-action-' + item"
              [attr.aria-pressed]="action() === item"
              (click)="chooseAction(item)"
            >
              {{ 'PA.NSO.ACTION.' + item | translate }}
            </button>
          }
          @if (canInvoice()) {
            <button
              nz-button
              nzType="primary"
              type="button"
              data-testid="nso-generate-invoice"
              [nzLoading]="store.busy()"
              (click)="confirmInvoice()"
            >
              {{ 'PA.UI.nso.generate_invoice' | translate }}
            </button>
          }
        </div>

        @if (action(); as chosenAction) {
          <div class="field">
            <label for="nso-respond-note">{{ 'PA.UI.nso.respond_note' | translate }}</label>
            <textarea
              nz-input
              id="nso-respond-note"
              rows="2"
              maxlength="1000"
              [attr.aria-required]="noteIsRequired(chosenAction)"
              [ngModel]="note()"
              (ngModelChange)="note.set($event)"
            ></textarea>
            @if (submitted() && problems().includes('note')) {
              <small class="muted" role="alert" data-testid="nso-note-required">{{
                'COMMON.VALIDATION.REQUIRED' | translate
              }}</small>
            }
          </div>
          @if (chosenAction === 'change') {
            <p class="muted">{{ 'PA.UI.nso.respond_change_hint' | translate }}</p>
            @for (draft of drafts(); track draft.line_id; let index = $index) {
              <div class="row" data-testid="nso-change-line">
                <span>{{ draft.line_id }}</span>
                <label [for]="'nso-change-qty-' + draft.line_id" class="muted">{{
                  'PA.UI.nso.line_quantity' | translate
                }}</label>
                <nz-input-number
                  [nzId]="'nso-change-qty-' + draft.line_id"
                  [nzMin]="0"
                  [ngModel]="toNumber(draft.quantity)"
                  (ngModelChange)="editDraft(index, 'quantity', $event)"
                />
                <label [for]="'nso-change-price-' + draft.line_id" class="muted">{{
                  'PA.UI.nso.line_price' | translate
                }}</label>
                <nz-input-number
                  [nzId]="'nso-change-price-' + draft.line_id"
                  [nzMin]="0"
                  [nzStep]="0.01"
                  [ngModel]="toNumber(draft.unit_price)"
                  (ngModelChange)="editDraft(index, 'unit_price', $event)"
                />
              </div>
            }
            @if (submitted() && problems().includes('lines')) {
              <small class="muted" role="alert" data-testid="nso-lines-required">{{
                'PA.UI.nso.respond_change_hint' | translate
              }}</small>
            }
          }
          <div class="row">
            <button
              nz-button
              nzType="primary"
              type="button"
              data-testid="nso-respond-confirm"
              [nzLoading]="store.busy()"
              (click)="respond()"
            >
              {{ 'PA.UI.nso.respond_confirm' | translate }}
            </button>
          </div>
        }
      </section>
    }

    @if (order().response_code || order().response_note) {
      <section>
        @if (order().response_note) {
          <p class="muted">{{ order().response_note }}</p>
        }
      </section>
    }

    <section aria-labelledby="nso-history-title">
      <h4 id="nso-history-title">{{ 'PA.UI.nso.history' | translate }}</h4>
      <nz-timeline>
        @for (event of order().events ?? []; track event.id) {
          <nz-timeline-item data-testid="nso-event">
            {{ 'PA.NSO.EVENT.' + event.type | translate }}
            <small class="muted"> {{ event.created_at | date: 'short' }}</small>
          </nz-timeline-item>
        }
      </nz-timeline>
    </section>
  `,
})
export class NsoOrderDetailComponent {
  protected readonly store = inject(NsoOrdersStore);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  readonly order = input.required<NsoOrder>();
  /** The PA invoice generated from the order: the page can close the drawer. */
  readonly invoiced = output<string>();

  protected readonly error = signal<string | null>(null);
  protected readonly contactId = signal<string | null>(null);
  protected readonly chosen = signal<Record<string, string | null>>({});
  protected readonly action = signal<NsoResponseAction | null>(null);
  protected readonly note = signal('');
  protected readonly drafts = signal<NsoLineDraft[]>([]);
  protected readonly submitted = signal(false);

  protected readonly actions = computed(() => allowedActions(this.order().status));
  protected readonly resolvable = computed(() => canResolve(this.order()));
  protected readonly canInvoice = computed(() => canGenerateInvoice(this.order()));
  protected readonly unmatched = computed(() => unmatchedLines(this.order()));
  protected readonly problems = computed(() => {
    const action = this.action();
    return action
      ? respondProblems(this.order(), { action, note: this.note(), drafts: this.drafts() })
      : [];
  });
  protected readonly deliveryText = computed(() => {
    const d = this.order().delivery;
    return [d.name, d.street, [d.postal_code, d.city].filter(Boolean).join(' '), d.country]
      .filter(Boolean)
      .join(', ');
  });

  protected readonly statusColor = statusColor;
  protected readonly matchColor = matchColor;

  constructor() {
    // A new version of the order (after an answer or a resolution) starts the forms again.
    effect(() => {
      const order = this.order();
      this.drafts.set(draftsOf(order));
      this.contactId.set(order.contact_id);
      this.chosen.set({});
      this.action.set(null);
      this.note.set('');
      this.submitted.set(false);
      this.error.set(null);
    });
  }

  protected codesOf(line: NsoOrderLine): { abbreviation: string; value: string }[] {
    return LINE_CODE_FIELDS.flatMap(({ field, abbreviation }) =>
      line[field] ? [{ abbreviation, value: String(line[field]) }] : [],
    );
  }

  protected toNumber(value: string): number {
    return Number(value);
  }

  protected chooseProduct(lineId: string, productId: string | null): void {
    this.chosen.update((current) => ({ ...current, [lineId]: productId }));
  }

  protected chooseAction(action: NsoResponseAction): void {
    this.action.set(this.action() === action ? null : action);
    this.submitted.set(false);
    this.error.set(null);
  }

  protected editDraft(index: number, key: 'quantity' | 'unit_price', value: number | null): void {
    this.drafts.update((drafts) =>
      drafts.map((draft, position) =>
        position === index ? { ...draft, [key]: String(value ?? 0) } : draft,
      ),
    );
  }

  /** Whether the answer needs a reason (shown with the required mark by the template). */
  protected noteIsRequired(action: NsoResponseAction): boolean {
    return noteRequired(action);
  }

  protected async resolve(): Promise<void> {
    const order = this.order();
    const outcome = await this.store.resolve(order.id, {
      contact_id: this.contactId(),
      lines: buildResolveLines(this.chosen()),
    });
    this.report(outcome);
  }

  protected async respond(): Promise<void> {
    const action = this.action();
    if (!action) {
      return;
    }
    this.submitted.set(true);
    const order = this.order();
    const input = { action, note: this.note(), drafts: this.drafts() };
    if (respondProblems(order, input).length > 0) {
      return;
    }
    this.report(await this.store.respond(order.id, buildRespondPayload(order, input)));
  }

  protected confirmInvoice(): void {
    const order = this.order();
    this.modal.confirm({
      nzTitle: this.i18n.translate('PA.UI.nso.generate_invoice_confirm', { order: order.order_id }),
      nzOkText: this.i18n.translate('COMMON.CONFIRM'),
      nzCancelText: this.i18n.translate('COMMON.CANCEL'),
      nzOnOk: async () => {
        const outcome = await this.store.generateInvoice(order.id);
        this.report(outcome);
        if (outcome.ok && outcome.invoiceId) {
          this.invoiced.emit(outcome.invoiceId);
          await this.router.navigate(['/sales/invoices'], {
            queryParams: { invoice: outcome.invoiceId },
          });
        }
      },
    });
  }

  private report(outcome: { ok: boolean; message: string | null; error: string | null }): void {
    if (outcome.ok) {
      this.error.set(null);
      if (outcome.message) {
        this.message.success(outcome.message);
      }
    } else {
      this.error.set(outcome.error);
    }
  }
}
