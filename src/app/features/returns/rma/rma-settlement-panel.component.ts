import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText } from '../returns.util';
import { RmaApiService } from './rma-api.service';
import { RMA_RESOLUTIONS, RmaAuthorization, RmaLine, RmaResolution, RmaSettlePayload, RmaSettlementPlan } from './rma.models';
import { documentLink } from './rma.util';

interface ResolutionDraft {
  resolution: RmaResolution;
  fee: number;
}

/** Financial settlement of an inspected return: resolution and restocking fee per line, refund preview, fiscal notices and the generated documents. */
@Component({
  selector: 'app-rma-settlement-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink, TranslatePipe, NzAlertModule, NzButtonModule, NzCheckboxModule, NzInputModule, NzInputNumberModule, NzSelectModule, NzStatisticModule, NzTableModule, NzTagModule],
  template: `
    @if (rma().status === 'inspected') {
      <nz-table [nzData]="rma().lines ?? []" nzSize="small" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'RMA_ENGINE.PRODUCT' | translate }}</th>
            <th class="num">{{ 'RMA_ENGINE.RECEIVED_QTY' | translate }}</th>
            <th>{{ 'RMA_ENGINE.RESOLUTION' | translate }}</th>
            <th>{{ 'RMA_ENGINE.FEE_PERCENT' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (line of rma().lines ?? []; track line.id) {
            <tr>
              <td>{{ line.description }}</td>
              <td class="num">{{ line.received_qty }}</td>
              <td>
                <nz-select style="width: 230px" [ngModel]="draft(line).resolution" (ngModelChange)="patch(line, { resolution: $event })">
                  @for (value of resolutions; track value) {
                    <nz-option [nzValue]="value" [nzLabel]="'RMA_ENGINE.RESOLUTION_' + value.toUpperCase() | translate"></nz-option>
                  }
                </nz-select>
              </td>
              <td>
                <nz-input-number [nzMin]="0" [nzMax]="100" [nzStep]="1" [nzDisabled]="!feeApplies(line)" [ngModel]="draft(line).fee" (ngModelChange)="patch(line, { fee: $event ?? 0 })" />
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <div class="panel-row">
        <nz-select style="width: 280px" [ngModel]="refundMethod()" (ngModelChange)="refundMethod.set($event)" [nzPlaceHolder]="'RMA_ENGINE.REFUND_METHOD' | translate">
          <nz-option nzValue="credit_note_only" [nzLabel]="'RMA_ENGINE.REFUND_CREDIT_NOTE_ONLY' | translate"></nz-option>
          <nz-option nzValue="bank_transfer" [nzLabel]="'RMA_ENGINE.REFUND_BANK_TRANSFER' | translate"></nz-option>
        </nz-select>
        @if (refundMethod() === 'bank_transfer') {
          <input nz-input style="width: 280px" [ngModel]="iban()" (ngModelChange)="iban.set($event)" [placeholder]="'RMA_ENGINE.IBAN' | translate" />
        }
        <label for="rma-issue-now" nzId="rma-issue-now" nz-checkbox [ngModel]="issueNow()" (ngModelChange)="issueNow.set($event)">{{ 'RMA_ENGINE.ISSUE_NOW' | translate }}</label>
      </div>

      <div class="panel-row">
        <button nz-button [nzLoading]="busy()" (click)="loadPreview()">{{ 'RMA_ENGINE.PREVIEW_SETTLEMENT' | translate }}</button>
        <button nz-button nzType="primary" [disabled]="plan() === null" [nzLoading]="busy()" (click)="settle()">{{ 'RMA_ENGINE.SETTLE' | translate }}</button>
      </div>

      @if (plan(); as p) {
        @if (p.fiscal.art26_one_year_exceeded && p.fiscal.country === 'IT') {
          <nz-alert class="gap" [nzType]="p.fiscal.natura ? 'warning' : 'info'" nzShowIcon [nzMessage]="'RMA_ENGINE.ART26_TITLE' | translate" [nzDescription]="p.fiscal.warning_message ?? ''"></nz-alert>
        }
        @if (p.fiscal.country === 'CH' && p.fiscal.document_type === 'gutschrift') {
          <nz-alert class="gap" nzType="info" nzShowIcon [nzMessage]="'RMA_ENGINE.MWST_TITLE' | translate" [nzDescription]="'RMA_ENGINE.MWST_BODY' | translate"></nz-alert>
        }
        @if (p.fiscal.document_type === 'pos_return_receipt') {
          <nz-alert class="gap" nzType="info" nzShowIcon [nzMessage]="'RMA_ENGINE.DOC_POS_RETURN_RECEIPT' | translate" [nzDescription]="'RMA_ENGINE.POS_BODY' | translate"></nz-alert>
        }
        <div class="muted gap">{{ 'RMA_ENGINE.FISCAL_DOCUMENT' | translate }}: <strong>{{ docLabel(p) | translate }}</strong></div>

        <nz-table [nzData]="p.lines" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'RMA_ENGINE.PRODUCT' | translate }}</th>
              <th>{{ 'RMA_ENGINE.RESOLUTION' | translate }}</th>
              <th class="num">{{ 'RMA_ENGINE.FEE_AMOUNT' | translate }}</th>
              <th class="num">{{ 'RMA_ENGINE.NET_REFUND' | translate }}</th>
              <th class="num">{{ 'RMA_ENGINE.VAT' | translate }}</th>
              <th class="num">{{ 'RMA_ENGINE.GROSS_REFUND' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of p.lines; track row.line_id) {
              <tr>
                <td>{{ row.description }}</td>
                <td>{{ 'RMA_ENGINE.RESOLUTION_' + row.financial_resolution.toUpperCase() | translate }}</td>
                <td class="num">{{ row.restocking_fee_amount }}</td>
                <td class="num">{{ row.net_refund_amount }}</td>
                <td class="num">{{ row.vat_amount }} @if (row.natura) { <nz-tag color="orange">{{ row.natura }}</nz-tag> }</td>
                <td class="num">{{ row.gross_refund_amount }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="stats">
          <nz-statistic [nzValue]="p.totals['gross']" [nzTitle]="'RMA_ENGINE.TOTAL_REFUND' | translate" [nzSuffix]="rma().currency"></nz-statistic>
          <nz-statistic [nzValue]="p.clawbacks.ratio" [nzTitle]="'RMA_ENGINE.CLAWBACK_RATIO' | translate"></nz-statistic>
          <nz-statistic [nzValue]="p.clawbacks.commission_entries" [nzTitle]="'RMA_ENGINE.CLAWBACK_COMMISSIONS' | translate"></nz-statistic>
          <nz-statistic [nzValue]="p.clawbacks.loyalty_points" [nzTitle]="'RMA_ENGINE.CLAWBACK_LOYALTY' | translate"></nz-statistic>
        </div>
      }
    } @else if (rma().status === 'settled') {
      <nz-statistic [nzValue]="rma().total_refund_amount" [nzTitle]="'RMA_ENGINE.TOTAL_REFUND' | translate" [nzSuffix]="rma().currency"></nz-statistic>
      <ul class="documents">
        @for (document of rma().documents ?? []; track document.id) {
          @if (isFinancial(document.document_type)) {
            <li>
              <nz-tag>{{ 'RMA_ENGINE.DOC_TYPE_' + document.document_type.toUpperCase() | translate }}</nz-tag>
              @if (link(document); as target) {
                <a [routerLink]="target.commands" [queryParams]="target.query">{{ document.reference }}</a>
              } @else {
                {{ document.reference }}
              }
              @if (document.amount) {
                <span class="muted"> {{ document.amount }} {{ rma().currency }}</span>
              }
            </li>
          }
        }
      </ul>
    }
  `,
  styles: `
    .panel-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      margin-top: 12px;
    }
    .gap {
      display: block;
      margin-top: 12px;
    }
    .num {
      text-align: right;
    }
    .muted {
      color: var(--text-secondary);
      font-size: 13px;
    }
    .stats {
      display: flex;
      flex-wrap: wrap;
      gap: 32px;
      margin-top: 16px;
    }
    .documents {
      list-style: none;
      padding: 0;
      margin: 12px 0 0;
    }
  `,
})
export class RmaSettlementPanelComponent {
  private readonly api = inject(RmaApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly rma = input.required<RmaAuthorization>();
  readonly updated = output<RmaAuthorization>();

  protected readonly resolutions = RMA_RESOLUTIONS;
  protected readonly busy = signal(false);
  protected readonly plan = signal<RmaSettlementPlan | null>(null);
  protected readonly refundMethod = signal<'credit_note_only' | 'bank_transfer'>('credit_note_only');
  protected readonly iban = signal('');
  protected readonly issueNow = signal(true);
  private readonly drafts = signal<Record<string, ResolutionDraft>>({});
  protected readonly link = documentLink;
  protected readonly payload = computed<RmaSettlePayload>(() => ({
    resolutions: (this.rma().lines ?? []).map((line) => {
      const draft = this.draft(line);
      return { line_id: line.id, financial_resolution: draft.resolution, restocking_fee_percent: this.feeApplies(line) ? draft.fee : 0 };
    }),
    issue_credit_note_now: this.issueNow(),
    refund_method: this.refundMethod(),
    refund_iban: this.refundMethod() === 'bank_transfer' && this.iban().trim() !== '' ? this.iban().trim() : null,
  }));

  constructor() {
    effect(() => {
      const lines = this.rma().lines ?? [];
      this.drafts.set(Object.fromEntries(lines.map((line) => [line.id, { resolution: line.financial_resolution ?? 'credit_note_refund', fee: +line.restocking_fee_percent }])));
      this.plan.set(null);
    });
  }

  protected draft(line: RmaLine): ResolutionDraft {
    return this.drafts()[line.id] ?? { resolution: 'credit_note_refund', fee: 0 };
  }

  /** Only a commercial return (customer remorse) that is refunded in money carries a restocking fee. */
  protected feeApplies(line: RmaLine): boolean {
    const resolution = this.draft(line).resolution;
    return line.return_reason_code === 'customer_remorse' && (resolution === 'credit_note_refund' || resolution === 'store_credit_gift_card');
  }

  protected patch(line: RmaLine, change: Partial<ResolutionDraft>): void {
    this.drafts.update((current) => ({ ...current, [line.id]: { ...this.draft(line), ...change } }));
    this.plan.set(null);
  }

  protected docLabel(plan: RmaSettlementPlan): string {
    return plan.fiscal.document_type === 'TD04'
      ? 'RMA_ENGINE.DOC_TD04'
      : plan.fiscal.document_type === 'gutschrift'
        ? 'RMA_ENGINE.DOC_GUTSCHRIFT'
        : plan.fiscal.document_type === 'pos_return_receipt'
          ? 'RMA_ENGINE.DOC_POS_RETURN_RECEIPT'
          : 'RMA_ENGINE.DOC_NONE';
  }

  protected isFinancial(type: string): boolean {
    return ['credit_note', 'pos_return_receipt', 'refund_payment', 'replacement_order', 'gift_card_transaction', 'commission_reversal', 'loyalty_reversal'].includes(type);
  }

  protected loadPreview(): void {
    this.busy.set(true);
    this.api.previewSettlement(this.rma().id, this.payload()).subscribe({
      next: (response) => {
        this.busy.set(false);
        this.plan.set(response.data);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected settle(): void {
    this.busy.set(true);
    this.api.settle(this.rma().id, this.payload()).subscribe({
      next: (response) => {
        this.busy.set(false);
        this.message.success(this.translate.instant('RMA_ENGINE.SETTLED_OK'));
        this.updated.emit(response.data);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.message.error(apiErrorText(error) ?? this.translate.instant('RMA_ENGINE.ACTION_ERROR'));
  }
}
