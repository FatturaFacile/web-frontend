import { CurrencyPipe, DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NtEscrow, NtPaymentPayload } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NotaryDossiersStore, NotaryLedgerStore } from './notary.stores';
import {
  blankToNull,
  escrowColor,
  feedbackOf,
  isPositiveAmount,
  isReleasable,
  NtFeedback,
  NtOutcome,
  splitMatches,
  splitRemainder,
  toNumber,
  todayIso,
} from './notary.util';

/** Editable copy of an incoming payment. */
export interface PaymentDraft {
  dossier_id: string | null;
  amount: number | null;
  tax_advance: number | null;
  price_escrow: number | null;
  fees: number | null;
  value_date: string;
  bank_reference: string;
  counterparty: string;
  escrow_beneficiary: string;
  escrow_beneficiary_iban: string;
}

export function blankPayment(): PaymentDraft {
  return {
    dossier_id: null,
    amount: null,
    tax_advance: null,
    price_escrow: null,
    fees: null,
    value_date: todayIso(),
    bank_reference: '',
    counterparty: '',
    escrow_beneficiary: '',
    escrow_beneficiary_iban: '',
  };
}

/** Whether the payment can be registered: the split adds up cent for cent and a price deposit has its beneficiary (the seller). */
export function isPaymentValid(draft: PaymentDraft): boolean {
  return (
    !!draft.dossier_id &&
    !!draft.value_date &&
    splitMatches(draft.amount, draft.tax_advance, draft.price_escrow, draft.fees) &&
    (!isPositiveAmount(draft.price_escrow) || draft.escrow_beneficiary.trim() !== '')
  );
}

export function paymentPayload(draft: PaymentDraft): NtPaymentPayload {
  return {
    dossier_id: draft.dossier_id ?? '',
    amount: toNumber(draft.amount),
    tax_advance: toNumber(draft.tax_advance),
    price_escrow: toNumber(draft.price_escrow),
    fees: toNumber(draft.fees),
    value_date: draft.value_date,
    bank_reference: blankToNull(draft.bank_reference),
    counterparty: blankToNull(draft.counterparty),
    escrow_beneficiary: isPositiveAmount(draft.price_escrow) ? blankToNull(draft.escrow_beneficiary) : null,
    escrow_beneficiary_iban: isPositiveAmount(draft.price_escrow) ? blankToNull(draft.escrow_beneficiary_iban) : null,
  };
}

type LedgerDialog = 'payment' | 'debit' | 'release' | 'interest' | 'remit' | null;

/**
 * Dedicated account L. 147/2013 (Klientengeldkonto) and price escrow ledger (Conto Corrente Dedicato & Deposito Prezzo): the statement of reconciliation
 * (prospetto di quadratura) per dossier and per client, the registration of the incoming payment split between tax advances, price escrow and fees, the
 * matching of the MUI debit of the Revenue Agency, the release of the price deposit (only after a clean transcription) and the interest to the State.
 */
@Component({
  selector: 'app-notary-ledger',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [NotaryLedgerStore, NotaryDossiersStore],
  styleUrl: './notary.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NOTARY_LEDGER' | translate"
      [subtitle]="'NOTARY.UI.ledger.subtitle' | translate"
    ></app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="message.type"
        nzShowIcon
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('NOTARY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <button nz-button nzType="primary" data-test="open-payment" (click)="open('payment')">
        {{ 'NOTARY.UI.ledger.registerPayment' | translate }}
      </button>
      <button nz-button data-test="open-debit" (click)="open('debit')">
        {{ 'NOTARY.UI.ledger.matchDebit' | translate }}
      </button>
      <button nz-button data-test="open-interest" (click)="open('interest')">
        {{ 'NOTARY.UI.ledger.accrueInterest' | translate }}
      </button>
      <button nz-button data-test="open-remit" (click)="open('remit')">
        {{ 'NOTARY.UI.ledger.remitInterest' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.reconciliation(); as reconciliation) {
        <div class="kpi-grid">
          <nz-card data-test="kpi-balance">
            <nz-statistic
              [nzTitle]="'NOTARY.UI.ledger.accountBalance' | translate"
              [nzValue]="(amount(reconciliation.totals.dedicated_account_balance) | currency: 'EUR') ?? ''"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-sum">
            <nz-statistic
              [nzTitle]="'NOTARY.UI.ledger.sumOfDossiers' | translate"
              [nzValue]="(amount(reconciliation.totals.sum_of_dossiers) | currency: 'EUR') ?? ''"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-difference">
            <nz-statistic
              [nzTitle]="'NOTARY.UI.ledger.difference' | translate"
              [nzValue]="(amount(reconciliation.totals.difference) | currency: 'EUR') ?? ''"
            ></nz-statistic>
            <nz-tag data-test="reconciled" [nzColor]="reconciliation.totals.reconciled ? 'green' : 'red'">{{
              (reconciliation.totals.reconciled
                ? 'NOTARY.UI.ledger.reconciled'
                : 'NOTARY.UI.ledger.notReconciled') | translate
            }}</nz-tag>
          </nz-card>
          <nz-card data-test="kpi-escrows">
            <nz-statistic
              [nzTitle]="'NOTARY.UI.kpi.unreleasedEscrows' | translate"
              [nzValue]="reconciliation.totals.unreleased_escrows"
            ></nz-statistic>
          </nz-card>
        </div>

        <h3 class="section-title">{{ 'NOTARY.UI.ledger.perDossier' | translate }}</h3>
        <nz-table nzSize="small" [nzData]="reconciliation.dossiers" [nzShowPagination]="false" [nzNoResult]="'NOTARY.UI.empty.ledger' | translate">
          <thead>
            <tr>
              <th>{{ 'NOTARY.UI.column.dossier' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.taxReceived' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.taxDebited' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.taxHeld' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.muiToDebit' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.escrowHeld' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.interestHeld' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.heldTotal' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of reconciliation.dossiers; track row.dossier_id) {
              <tr data-test="ledger-row">
                <td>
                  <a [routerLink]="['/notary/dossiers', row.dossier_id]">{{ row.dossier_code }}</a>
                  @if (amount(row.tax_shortfall) > 0) {
                    <nz-tag nzColor="red" data-test="shortfall">{{
                      'NOTARY.UI.ledger.shortfall' | translate
                    }}: {{ amount(row.tax_shortfall) | currency: 'EUR' }}</nz-tag>
                  }
                </td>
                <td class="amount">{{ amount(row.tax_received) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(row.tax_debited) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(row.tax_held) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(row.mui_to_debit) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(row.escrow_held) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(row.interest_held) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(row.held_total) | currency: 'EUR' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <h3 class="section-title">{{ 'NOTARY.UI.ledger.perClient' | translate }}</h3>
        <nz-table nzSize="small" [nzData]="reconciliation.clients" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'NOTARY.UI.field.client' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.taxHeld' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.escrowHeld' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.ledger.heldTotal' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (client of reconciliation.clients; track $index) {
              <tr data-test="client-row">
                <td>{{ client.client_name ?? '—' }}</td>
                <td class="amount">{{ amount(client.tax_held) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(client.escrow_held) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(client.held_total) | currency: 'EUR' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      }

      <h3 class="section-title">{{ 'NOTARY.UI.ledger.escrows' | translate }}</h3>
      <nz-table nzSize="small" [nzData]="store.escrows()" [nzShowPagination]="false" [nzNoResult]="'NOTARY.UI.empty.escrows' | translate">
        <thead>
          <tr>
            <th>{{ 'NOTARY.UI.column.dossier' | translate }}</th>
            <th>{{ 'NOTARY.UI.ledger.beneficiary' | translate }}</th>
            <th class="amount">{{ 'NOTARY.UI.mui.amount' | translate }}</th>
            <th class="amount">{{ 'NOTARY.UI.ledger.interestAccrued' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.status' | translate }}</th>
            <th>{{ 'NOTARY.UI.ledger.verifiedAt' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (escrow of store.escrows(); track escrow.id) {
            <tr data-test="escrow-row">
              <td>
                <a [routerLink]="['/notary/dossiers', escrow.dossier_id]">{{ codeOf(escrow) }}</a>
              </td>
              <td>{{ escrow.beneficiary }}</td>
              <td class="amount">{{ amount(escrow.amount) | currency: 'EUR' }}</td>
              <td class="amount">{{ amount(escrow.interest_accrued) | currency: 'EUR' }}</td>
              <td>
                <nz-tag [nzColor]="color(escrow)">{{ 'NOTARY.V.' + escrow.status | translate }}</nz-tag>
              </td>
              <td>{{ escrow.clean_transcription_verified_at | date: 'short' }}</td>
              <td>
                @if (escrow.status !== 'released') {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    data-test="release-escrow"
                    [disabled]="!releasable(escrow)"
                    (click)="openRelease(escrow)"
                  >
                    {{ 'NOTARY.UI.ledger.release' | translate }}
                  </button>
                  @if (!releasable(escrow)) {
                    <span class="hint" data-test="release-blocked">{{
                      'NOTARY.UI.ledger.releaseBlocked' | translate
                    }}</span>
                  }
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h3 class="section-title">{{ 'NOTARY.UI.ledger.movements' | translate }}</h3>
      <nz-table nzSize="small" [nzData]="store.movements()" [nzShowPagination]="store.movements().length > 15" [nzPageSize]="15">
        <thead>
          <tr>
            <th>{{ 'NOTARY.UI.column.date' | translate }}</th>
            <th>{{ 'NOTARY.UI.ledger.movementType' | translate }}</th>
            <th>{{ 'NOTARY.UI.ledger.bucket' | translate }}</th>
            <th>{{ 'NOTARY.UI.ledger.account' | translate }}</th>
            <th>{{ 'NOTARY.UI.ledger.reference' | translate }}</th>
            <th class="amount">{{ 'NOTARY.UI.mui.amount' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (movement of store.movements(); track movement.id) {
            <tr data-test="movement-row">
              <td>{{ movement.value_date }}</td>
              <td>{{ 'NOTARY.V.' + movement.movement_type | translate }}</td>
              <td>{{ 'NOTARY.V.' + movement.bucket | translate }}</td>
              <td>{{ 'NOTARY.V.' + movement.account | translate }}</td>
              <td>{{ movement.counterparty ?? movement.bank_reference ?? '—' }}</td>
              <td class="amount">
                {{ movement.direction === 'out' ? '−' : '+' }}{{ amount(movement.amount) | currency: 'EUR' }}
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      nzWidth="640px"
      [nzVisible]="dialog() !== null"
      [nzTitle]="('NOTARY.UI.ledger.dialog.' + (dialog() ?? 'payment')) | translate"
      [nzOkText]="'NOTARY.UI.action.save' | translate"
      [nzCancelText]="'NOTARY.UI.action.cancel' | translate"
      [nzOkDisabled]="!dialogValid()"
      (nzOnOk)="submit()"
      (nzOnCancel)="dialog.set(null)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as error) {
          <nz-alert
            class="feedback"
            data-test="dialog-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="error"
          ></nz-alert>
        }

        @if (dialog() !== 'release') {
          <div class="form-grid single">
            <label class="field" for="nt-l-dossier">
              <span>{{ 'NOTARY.UI.column.dossier' | translate }}</span>
              <nz-select
                nzShowSearch
                nzId="nt-l-dossier"
                [ngModel]="payment().dossier_id"
                (ngModelChange)="chooseDossier($event)"
              >
                @for (dossier of dossiers.dossiers(); track dossier.id) {
                  <nz-option [nzValue]="dossier.id" [nzLabel]="dossier.dossier_code"></nz-option>
                }
              </nz-select>
            </label>
          </div>
        }

        @switch (dialog()) {
          @case ('payment') {
            <div class="form-grid">
              <label class="field" for="nt-p-amount">
                <span>{{ 'NOTARY.UI.ledger.amountReceived' | translate }}</span>
                <nz-input-number
                  nzId="nt-p-amount"
                  [nzMin]="0"
                  [ngModel]="payment().amount"
                  (ngModelChange)="patchPayment({ amount: $event })"
                ></nz-input-number>
              </label>
              <label class="field" for="nt-p-tax">
                <span>{{ 'NOTARY.UI.ledger.taxAdvance' | translate }}</span>
                <nz-input-number
                  nzId="nt-p-tax"
                  [nzMin]="0"
                  [ngModel]="payment().tax_advance"
                  (ngModelChange)="patchPayment({ tax_advance: $event })"
                ></nz-input-number>
              </label>
              <label class="field" for="nt-p-escrow">
                <span>{{ 'NOTARY.UI.ledger.priceEscrow' | translate }}</span>
                <nz-input-number
                  nzId="nt-p-escrow"
                  [nzMin]="0"
                  [ngModel]="payment().price_escrow"
                  (ngModelChange)="patchPayment({ price_escrow: $event })"
                ></nz-input-number>
              </label>
              <label class="field" for="nt-p-fees">
                <span>{{ 'NOTARY.UI.ledger.feesAndVat' | translate }}</span>
                <nz-input-number
                  nzId="nt-p-fees"
                  [nzMin]="0"
                  [ngModel]="payment().fees"
                  (ngModelChange)="patchPayment({ fees: $event })"
                ></nz-input-number>
              </label>
            </div>
            <div class="row-actions">
              <button nz-button nzSize="small" data-test="fill-remainder" (click)="fillRemainder()">
                {{ 'NOTARY.UI.ledger.fillRemainder' | translate }}
              </button>
              <nz-tag data-test="split-status" [nzColor]="splitOk() ? 'green' : 'red'">{{
                (splitOk() ? 'NOTARY.UI.ledger.splitOk' : 'NOTARY.UI.ledger.splitMismatch') | translate
              }}</nz-tag>
            </div>
            <div class="form-grid">
              <label class="field" for="nt-p-counterparty">
                <span>{{ 'NOTARY.UI.ledger.counterparty' | translate }}</span>
                <input
                  nz-input
                  id="nt-p-counterparty"
                  maxlength="160"
                  [ngModel]="payment().counterparty"
                  (ngModelChange)="patchPayment({ counterparty: $event })"
                />
              </label>
              @if (hasEscrow()) {
                <label class="field" for="nt-p-beneficiary">
                  <span>{{ 'NOTARY.UI.ledger.beneficiary' | translate }}</span>
                  <input
                    nz-input
                    id="nt-p-beneficiary"
                    maxlength="160"
                    [ngModel]="payment().escrow_beneficiary"
                    (ngModelChange)="patchPayment({ escrow_beneficiary: $event })"
                  />
                </label>
                <label class="field" for="nt-p-iban">
                  <span>IBAN</span>
                  <input
                    nz-input
                    id="nt-p-iban"
                    maxlength="34"
                    [ngModel]="payment().escrow_beneficiary_iban"
                    (ngModelChange)="patchPayment({ escrow_beneficiary_iban: $event })"
                  />
                </label>
              }
            </div>
          }
          @case ('debit') {
            <div class="form-grid">
              <label class="field" for="nt-d-submission">
                <span>{{ 'NOTARY.UI.ledger.submission' | translate }}</span>
                <nz-select
                  nzId="nt-d-submission"
                  [ngModel]="submissionId()"
                  (ngModelChange)="submissionId.set($event)"
                >
                  @for (submission of store.submissions(); track submission.id) {
                    <nz-option
                      [nzValue]="submission.id"
                      [nzLabel]="('NOTARY.V.' + submission.status | translate) + ' · ' + submission.taxes.total"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="nt-d-amount">
                <span>{{ 'NOTARY.UI.ledger.debitAmount' | translate }}</span>
                <nz-input-number
                  nzId="nt-d-amount"
                  [nzMin]="0"
                  [ngModel]="payment().amount"
                  (ngModelChange)="patchPayment({ amount: $event })"
                ></nz-input-number>
              </label>
            </div>
          }
          @case ('interest') {
            <div class="form-grid">
              <label class="field" for="nt-i-amount">
                <span>{{ 'NOTARY.UI.ledger.interestAmount' | translate }}</span>
                <nz-input-number
                  nzId="nt-i-amount"
                  [nzMin]="0"
                  [ngModel]="payment().amount"
                  (ngModelChange)="patchPayment({ amount: $event })"
                ></nz-input-number>
              </label>
            </div>
          }
          @case ('remit') {
            <div class="form-grid">
              <label class="field" for="nt-r-amount">
                <span>{{ 'NOTARY.UI.ledger.interestAmount' | translate }}</span>
                <nz-input-number
                  nzId="nt-r-amount"
                  [nzMin]="0"
                  [ngModel]="payment().amount"
                  (ngModelChange)="patchPayment({ amount: $event })"
                ></nz-input-number>
              </label>
            </div>
          }
        }

        <div class="form-grid">
          <label class="field" for="nt-l-date">
            <span>{{ 'NOTARY.UI.ledger.valueDate' | translate }}</span>
            <input
              nz-input
              id="nt-l-date"
              type="date"
              [ngModel]="payment().value_date"
              (ngModelChange)="patchPayment({ value_date: $event })"
            />
          </label>
          @if (dialog() !== 'interest') {
            <label class="field" for="nt-l-reference">
              <span>{{ 'NOTARY.UI.ledger.reference' | translate }}</span>
              <input
                nz-input
                id="nt-l-reference"
                maxlength="80"
                [ngModel]="payment().bank_reference"
                (ngModelChange)="patchPayment({ bank_reference: $event })"
              />
            </label>
          }
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class NotaryLedgerComponent implements OnInit {
  protected readonly store = inject(NotaryLedgerStore);
  protected readonly dossiers = inject(NotaryDossiersStore);

  protected readonly feedback = signal<NtFeedback | null>(null);
  protected readonly dialog = signal<LedgerDialog>(null);
  protected readonly dialogError = signal<string | null>(null);
  protected readonly payment = signal<PaymentDraft>(blankPayment());
  protected readonly submissionId = signal<string | null>(null);
  protected readonly releasing = signal<NtEscrow | null>(null);

  protected readonly splitOk = computed(() => {
    const draft = this.payment();
    return splitMatches(draft.amount, draft.tax_advance, draft.price_escrow, draft.fees);
  });
  protected readonly hasEscrow = computed(() => isPositiveAmount(this.payment().price_escrow));
  protected readonly dialogValid = computed(() => {
    const draft = this.payment();
    switch (this.dialog()) {
      case 'payment':
        return isPaymentValid(draft);
      case 'debit':
        return !!draft.dossier_id && !!this.submissionId() && isPositiveAmount(draft.amount) && !!draft.value_date;
      case 'interest':
      case 'remit':
        return !!draft.dossier_id && isPositiveAmount(draft.amount) && !!draft.value_date;
      case 'release':
        return !!draft.value_date;
      default:
        return false;
    }
  });

  async ngOnInit(): Promise<void> {
    await Promise.all([this.store.load(), this.dossiers.load({ per_page: 100 })]);
  }

  protected amount(value: string): number {
    return toNumber(value);
  }

  protected color(escrow: NtEscrow): string {
    return escrowColor(escrow.status);
  }

  protected releasable(escrow: NtEscrow): boolean {
    return isReleasable(escrow);
  }

  protected codeOf(escrow: NtEscrow): string {
    return this.dossiers.dossiers().find((dossier) => dossier.id === escrow.dossier_id)?.dossier_code ?? escrow.dossier_id.slice(0, 8);
  }

  protected open(dialog: Exclude<LedgerDialog, 'release' | null>): void {
    this.payment.set(blankPayment());
    this.submissionId.set(null);
    this.dialogError.set(null);
    this.dialog.set(dialog);
  }

  protected openRelease(escrow: NtEscrow): void {
    this.releasing.set(escrow);
    this.payment.set({ ...blankPayment(), dossier_id: escrow.dossier_id });
    this.dialogError.set(null);
    this.dialog.set('release');
  }

  protected patchPayment(change: Partial<PaymentDraft>): void {
    this.payment.update((draft) => ({ ...draft, ...change }));
  }

  protected async chooseDossier(id: string | null): Promise<void> {
    this.patchPayment({ dossier_id: id });
    this.submissionId.set(null);

    if (id && this.dialog() === 'debit') {
      await this.store.loadSubmissions(id);
    }
  }

  /** Puts what is left of the payment on the fees line so that the split adds up. */
  protected fillRemainder(): void {
    const draft = this.payment();
    this.patchPayment({ fees: splitRemainder(draft.amount, draft.tax_advance, draft.price_escrow) });
  }

  protected async submit(): Promise<void> {
    const draft = this.payment();
    const dialog = this.dialog();
    let outcome: NtOutcome;
    let success = 'NOTARY.UI.msg.paymentRegistered';

    switch (dialog) {
      case 'payment':
        outcome = await this.store.registerPayment(paymentPayload(draft));
        break;
      case 'debit':
        outcome = await this.store.matchMuiDebit({
          dossier_id: draft.dossier_id ?? '',
          mui_submission_id: this.submissionId() ?? '',
          amount: toNumber(draft.amount),
          value_date: draft.value_date,
          bank_reference: blankToNull(draft.bank_reference),
        });
        success = 'NOTARY.UI.msg.debitMatched';
        break;
      case 'interest':
      case 'remit': {
        const payload = {
          dossier_id: draft.dossier_id ?? '',
          amount: toNumber(draft.amount),
          value_date: draft.value_date,
          bank_reference: blankToNull(draft.bank_reference),
        };
        outcome = dialog === 'interest' ? await this.store.accrueInterest(payload) : await this.store.remitInterest(payload);
        success = dialog === 'interest' ? 'NOTARY.UI.msg.interestAccrued' : 'NOTARY.UI.msg.interestRemitted';
        break;
      }
      case 'release': {
        const escrow = this.releasing();
        if (!escrow) {
          return;
        }
        outcome = await this.store.releaseEscrow(escrow.id, {
          value_date: draft.value_date,
          bank_reference: blankToNull(draft.bank_reference),
        });
        success = 'NOTARY.UI.msg.escrowReleased';
        break;
      }
      default:
        return;
    }

    this.feedback.set(feedbackOf(outcome, success));

    if (outcome.ok) {
      this.dialog.set(null);
    } else {
      this.dialogError.set(outcome.message);
    }
  }
}
