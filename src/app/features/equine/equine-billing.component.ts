import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EQ_EXPENSE_SOURCES,
  EqExpense,
  EqExpensePayload,
  EqExpenseSource,
  EqSyndicatePreviewQuery,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EquineBillingStore, EquineLookupStore } from './equine.stores';
import {
  EqFeedback,
  feedbackOf,
  isValidPeriod,
  monthEnd,
  monthStart,
  todayIso,
} from './equine.util';

/** Editable copy of a manual expense. */
export interface ExpenseDraft {
  source: EqExpenseSource;
  description: string;
  expense_date: string;
  amount_net: number | null;
  vat_rate: number | null;
}

export function blankExpense(): ExpenseDraft {
  return {
    source: 'OTHER',
    description: '',
    expense_date: todayIso(),
    amount_net: null,
    vat_rate: null,
  };
}

/** The share of an expense that falls on an owner (net amount), 0 when the owner has no part of it. */
export function ownerAmount(expense: EqExpense, ownerId: string): string {
  return expense.split.find((part) => part.owner_customer_id === ownerId)?.amount_net ?? '0';
}

/**
 * Syndicate billing console: pick a horse and a period to see the unbilled expenses with the split among the co-owners (for example
 * 50/30/20), add a manual expense, and generate one invoice per owner in one click (FatturaPA in Italy, QR-bill in Switzerland;
 * health expenses are flagged for the Sistema TS).
 */
@Component({
  selector: 'app-equine-billing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EquineBillingStore],
  styleUrl: './equine.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EQUINE_BILLING' | translate"
      [subtitle]="'EQUINE.UI.billing.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('EQUINE.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field grow" for="eq-billing-horse">
        <span>{{ 'EQUINE.UI.field.horse' | translate }} *</span>
        <nz-select
          nzShowSearch
          nzId="eq-billing-horse"
          data-test="billing-horse"
          [ngModel]="dossierId()"
          (ngModelChange)="dossierId.set($event ?? null)"
        >
          @for (dossier of lookup.dossiers(); track dossier.id) {
            <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.name"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="eq-billing-from">
        <span>{{ 'EQUINE.UI.billing.from' | translate }} *</span>
        <input
          nz-input
          id="eq-billing-from"
          type="date"
          [ngModel]="from()"
          (ngModelChange)="from.set($event)"
        />
      </label>
      <label class="field" for="eq-billing-to">
        <span>{{ 'EQUINE.UI.billing.to' | translate }} *</span>
        <input
          nz-input
          id="eq-billing-to"
          type="date"
          [ngModel]="to()"
          (ngModelChange)="to.set($event)"
        />
      </label>
      <button
        nz-button
        nzType="primary"
        data-test="preview"
        [disabled]="query() === null"
        (click)="preview()"
      >
        {{ 'EQUINE.UI.billing.preview' | translate }}
      </button>
    </div>
    @if (!periodValid()) {
      <small class="error" data-test="period-error">{{
        'EQUINE.UI.validation.period' | translate
      }}</small>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.preview(); as preview) {
        <nz-card class="shares-card" data-test="shares">
          <strong>{{ preview.dossier_name }}</strong>
          <nz-tag>{{ 'EQUINE.V.' + preview.jurisdiction | translate }}</nz-tag>
          <span class="hint">{{ preview.period.from }} – {{ preview.period.to }}</span>
          <div class="share-tags">
            @for (share of preview.shares; track share.owner_customer_id) {
              <nz-tag nzColor="blue" data-test="share-tag"
                >{{ share.owner_name }} ·
                {{ share.ownership_percentage | number: '1.0-4' }} %</nz-tag
              >
            }
          </div>
        </nz-card>

        @if (preview.shares.length === 0) {
          <nz-alert
            class="feedback"
            data-test="no-shares"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'EQUINE.UI.billing.noShares' | translate"
          ></nz-alert>
        }

        <div class="toolbar section-title">
          <h3>{{ 'EQUINE.UI.billing.expenses' | translate }}</h3>
          <span class="spacer"></span>
          <button nz-button data-test="new-expense" (click)="openExpense()">
            {{ 'EQUINE.UI.billing.addExpense' | translate }}
          </button>
        </div>

        <nz-table
          nzSize="small"
          data-test="expenses"
          [nzData]="preview.expenses"
          [nzShowPagination]="false"
          [nzNoResult]="'EQUINE.UI.empty.expenses' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'EQUINE.UI.column.date' | translate }}</th>
              <th>{{ 'EQUINE.UI.billing.source' | translate }}</th>
              <th>{{ 'EQUINE.UI.field.description' | translate }}</th>
              <th>{{ 'EQUINE.UI.billing.net' | translate }}</th>
              <th>{{ 'EQUINE.UI.field.vatRate' | translate }}</th>
              @for (share of preview.shares; track share.owner_customer_id) {
                <th>{{ share.owner_name }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (expense of preview.expenses; track expense.id) {
              <tr data-test="expense-row">
                <td>{{ expense.expense_date }}</td>
                <td>
                  <nz-tag>{{ 'EQUINE.V.' + expense.source | translate }}</nz-tag>
                </td>
                <td>{{ expense.description }}</td>
                <td>{{ expense.amount_net | number: '1.2-2' }}</td>
                <td>{{ expense.vat_rate }}</td>
                @for (share of preview.shares; track share.owner_customer_id) {
                  <td>{{ owner(expense, share.owner_customer_id) | number: '1.2-2' }}</td>
                }
              </tr>
            }
          </tbody>
        </nz-table>

        <h3 class="section-title">{{ 'EQUINE.UI.billing.perOwner' | translate }}</h3>
        <nz-table
          nzSize="small"
          data-test="per-owner"
          [nzData]="preview.totals.per_owner"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'EQUINE.UI.shares.owner' | translate }}</th>
              <th>{{ 'EQUINE.UI.billing.net' | translate }}</th>
              <th>{{ 'EQUINE.UI.billing.vat' | translate }}</th>
              <th>{{ 'EQUINE.UI.billing.gross' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (total of preview.totals.per_owner; track total.owner_customer_id) {
              <tr data-test="owner-total">
                <td>{{ total.owner_name }}</td>
                <td>{{ total.net | number: '1.2-2' }}</td>
                <td>{{ total.vat | number: '1.2-2' }}</td>
                <td>{{ total.gross | number: '1.2-2' }}</td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr data-test="grand-total">
              <th>{{ 'EQUINE.UI.billing.total' | translate }}</th>
              <th>{{ preview.totals.net | number: '1.2-2' }}</th>
              <th>{{ preview.totals.vat | number: '1.2-2' }}</th>
              <th>{{ preview.totals.gross | number: '1.2-2' }}</th>
            </tr>
          </tfoot>
        </nz-table>

        <div class="toolbar section-title">
          <span class="spacer"></span>
          <button
            nz-button
            nzType="primary"
            data-test="generate"
            [disabled]="
              preview.expenses.length === 0 || preview.shares.length === 0 || generating()
            "
            [nzLoading]="generating()"
            (click)="generate()"
          >
            {{ 'EQUINE.UI.billing.generate' | translate }}
          </button>
        </div>
      }

      @if (store.batch(); as batch) {
        <h3 class="section-title">{{ 'EQUINE.UI.billing.generated' | translate }}</h3>
        <nz-table
          nzSize="small"
          data-test="invoices"
          [nzData]="batch.invoices"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'EQUINE.UI.shares.owner' | translate }}</th>
              <th>{{ 'EQUINE.UI.billing.invoice' | translate }}</th>
              <th>{{ 'EQUINE.UI.billing.channel' | translate }}</th>
              <th>{{ 'EQUINE.UI.billing.gross' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (invoice of batch.invoices; track invoice.invoice_id) {
              <tr data-test="invoice-row">
                <td>{{ invoice.owner_name }}</td>
                <td>{{ invoice.invoice_id }}</td>
                <td>
                  <nz-tag nzColor="geekblue">{{
                    'EQUINE.V.' + invoice.channel | translate
                  }}</nz-tag>
                </td>
                <td>{{ invoice.gross | number: '1.2-2' }}</td>
                <td>
                  @if (invoice.health_expense_flag) {
                    <nz-tag nzColor="purple" data-test="health-flag">{{
                      'EQUINE.UI.billing.healthExpense' | translate
                    }}</nz-tag>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="expenseOpen()"
      [nzTitle]="'EQUINE.UI.billing.addExpense' | translate"
      [nzOkText]="'EQUINE.UI.action.save' | translate"
      [nzCancelText]="'EQUINE.UI.action.cancel' | translate"
      [nzOkDisabled]="!canSaveExpense() || saving()"
      [nzOkLoading]="saving()"
      (nzOnOk)="saveExpense()"
      (nzOnCancel)="expenseOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <div class="form-grid single">
          <label class="field" for="eq-expense-source">
            <span>{{ 'EQUINE.UI.billing.source' | translate }} *</span>
            <nz-select
              nzId="eq-expense-source"
              [ngModel]="expense().source"
              (ngModelChange)="patchExpense({ source: $event })"
            >
              @for (source of sources; track source) {
                <nz-option
                  [nzValue]="source"
                  [nzLabel]="'EQUINE.V.' + source | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="eq-expense-description">
            <span>{{ 'EQUINE.UI.field.description' | translate }} *</span>
            <input
              nz-input
              id="eq-expense-description"
              [ngModel]="expense().description"
              (ngModelChange)="patchExpense({ description: $event })"
            />
          </label>
          <label class="field" for="eq-expense-date">
            <span>{{ 'EQUINE.UI.column.date' | translate }} *</span>
            <input
              nz-input
              id="eq-expense-date"
              type="date"
              [ngModel]="expense().expense_date"
              (ngModelChange)="patchExpense({ expense_date: $event })"
            />
          </label>
          <label class="field" for="eq-expense-net">
            <span>{{ 'EQUINE.UI.billing.net' | translate }} *</span>
            <nz-input-number
              nzId="eq-expense-net"
              [nzMin]="0"
              [nzStep]="10"
              [ngModel]="expense().amount_net"
              (ngModelChange)="patchExpense({ amount_net: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="eq-expense-vat">
            <span>{{ 'EQUINE.UI.field.vatRate' | translate }} *</span>
            <nz-input-number
              nzId="eq-expense-vat"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.1"
              [ngModel]="expense().vat_rate"
              (ngModelChange)="patchExpense({ vat_rate: $event })"
            ></nz-input-number>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class EquineBillingComponent implements OnInit {
  protected readonly store = inject(EquineBillingStore);
  protected readonly lookup = inject(EquineLookupStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly sources = EQ_EXPENSE_SOURCES;
  protected readonly dossierId = signal<string | null>(null);
  protected readonly from = signal(monthStart());
  protected readonly to = signal(monthEnd());
  protected readonly feedback = signal<EqFeedback | null>(null);
  protected readonly dialogError = signal<EqFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly generating = signal(false);
  protected readonly expenseOpen = signal(false);
  protected readonly expense = signal<ExpenseDraft>(blankExpense());

  protected readonly periodValid = computed(
    () => this.from() === '' || this.to() === '' || isValidPeriod(this.from(), this.to()),
  );

  /** The question of the preview, null while the horse or the period is missing. */
  protected readonly query = computed<EqSyndicatePreviewQuery | null>(() => {
    const dossierId = this.dossierId();
    return dossierId !== null && isValidPeriod(this.from(), this.to())
      ? { dossier_id: dossierId, from: this.from(), to: this.to() }
      : null;
  });

  protected readonly canSaveExpense = computed(() => {
    const draft = this.expense();
    return (
      draft.description.trim() !== '' &&
      draft.expense_date !== '' &&
      draft.amount_net !== null &&
      draft.amount_net > 0 &&
      draft.vat_rate !== null
    );
  });

  async ngOnInit(): Promise<void> {
    const preset = this.route.snapshot.queryParamMap.get('dossier');
    await this.lookup.load();
    if (preset) {
      this.dossierId.set(preset);
      await this.preview();
    }
  }

  protected owner(expense: EqExpense, ownerId: string): string {
    return ownerAmount(expense, ownerId);
  }

  protected async preview(): Promise<void> {
    const query = this.query();
    if (query !== null) {
      this.feedback.set(null);
      await this.store.loadPreview(query);
    }
  }

  /** One invoice per owner; the preview is refreshed so the billed expenses leave the list. */
  protected async generate(): Promise<void> {
    const query = this.query();
    if (query === null) {
      return;
    }
    this.generating.set(true);
    const outcome = await this.store.generate(query);
    this.generating.set(false);
    this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.invoicesGenerated'));
  }

  protected openExpense(): void {
    this.expense.set(blankExpense());
    this.dialogError.set(null);
    this.expenseOpen.set(true);
  }

  protected patchExpense(change: Partial<ExpenseDraft>): void {
    this.expense.update((draft) => ({ ...draft, ...change }));
  }

  protected async saveExpense(): Promise<void> {
    const query = this.query();
    const draft = this.expense();
    if (query === null || draft.amount_net === null || draft.vat_rate === null) {
      return;
    }
    const payload: EqExpensePayload = {
      dossier_id: query.dossier_id,
      source: draft.source,
      description: draft.description.trim(),
      expense_date: draft.expense_date,
      amount_net: draft.amount_net,
      vat_rate: draft.vat_rate,
    };
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.saveExpense(payload, query);
    this.saving.set(false);
    if (outcome.ok) {
      this.expenseOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'EQUINE.UI.msg.expenseSaved'));
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'EQUINE.UI.msg.expenseSaved'));
  }
}
