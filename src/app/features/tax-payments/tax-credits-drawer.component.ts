import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TaxF24Section, TAX_CREDIT_TYPES, TaxCredit, TaxCreditType } from '@core';
import { TranslatePipe } from '@shared';
import { TaxCreditsStore } from './tax-payments.stores';
import { toCents } from './tax-payments.util';

/** What the drawer hands to the F24 editor: the credit, the amount to offset and the section it goes to. */
export interface CreditInsertion {
  credit: TaxCredit;
  amount: string;
  section: TaxF24Section;
}

/**
 * Drawer of the credits available for horizontal offset (cassetto crediti tributari in compensazione): original, already offset and residual amount by tax
 * code and year, with a one-click insertion of the credit into the open F24 and a form to register a new credit.
 */
@Component({
  selector: 'app-tax-credits-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    TranslatePipe,
  ],
  providers: [TaxCreditsStore],
  styleUrl: './tax-payments.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="720"
      [nzVisible]="open()"
      [nzTitle]="'TAXPAY.UI.credits_title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <p class="hint">{{ 'TAXPAY.UI.credits_hint' | translate }}</p>
        @if (feedback(); as text) {
          <nz-alert
            class="feedback"
            data-test="credit-feedback"
            nzType="error"
            nzShowIcon
            nzCloseable
            [nzMessage]="text"
            (nzOnClose)="feedback.set(null)"
          ></nz-alert>
        }
        @if (store.error(); as error) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="error.detail ?? ('TAXPAY.UI.load_error' | translate)"
          ></nz-alert>
        }
        <nz-spin [nzSpinning]="store.loading()">
          @if (store.drawer(); as drawer) {
            <div class="kpi-grid" data-test="credit-totals">
              <div>
                <span class="hint">{{ 'TAXPAY.UI.credit_original' | translate }}</span>
                <strong>{{ drawer.totals.original | number: '1.2-2' }}</strong>
              </div>
              <div>
                <span class="hint">{{ 'TAXPAY.UI.credit_used' | translate }}</span>
                <strong>{{ drawer.totals.used | number: '1.2-2' }}</strong>
              </div>
              <div>
                <span class="hint">{{ 'TAXPAY.UI.credit_residual' | translate }}</span>
                <strong>{{ drawer.totals.residual | number: '1.2-2' }}</strong>
              </div>
            </div>
          }
          @if (store.credits().length === 0 && !store.loading()) {
            <nz-empty
              data-test="credits-empty"
              [nzNotFoundContent]="'TAXPAY.UI.credits_empty' | translate"
            ></nz-empty>
          } @else {
            <nz-table
              nzSize="small"
              data-test="credits-table"
              [nzData]="store.credits()"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ 'TAXPAY.UI.f_credit_type' | translate }}</th>
                  <th>{{ 'TAXPAY.UI.f_tax_code' | translate }}</th>
                  <th>{{ 'TAXPAY.UI.f_credit_year' | translate }}</th>
                  <th class="num">{{ 'TAXPAY.UI.credit_original' | translate }}</th>
                  <th class="num">{{ 'TAXPAY.UI.credit_used' | translate }}</th>
                  <th class="num">{{ 'TAXPAY.UI.credit_residual' | translate }}</th>
                  <th>{{ 'TAXPAY.UI.credit_amount_to_use' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (credit of store.credits(); track credit.id) {
                  <tr [attr.data-test]="'credit-' + credit.id">
                    <td>{{ 'TAXPAY.V.credit_type.' + credit.credit_type | translate }}</td>
                    <td>{{ credit.tax_code }}</td>
                    <td>{{ credit.credit_year }}</td>
                    <td class="num">{{ credit.original_amount | number: '1.2-2' }}</td>
                    <td class="num">{{ credit.used_amount | number: '1.2-2' }}</td>
                    <td class="num">{{ credit.residual_amount | number: '1.2-2' }}</td>
                    <td>
                      <input
                        nz-input
                        nzSize="small"
                        type="number"
                        min="0"
                        step="0.01"
                        data-test="use-amount"
                        [ngModel]="amountFor(credit)"
                        (ngModelChange)="setAmount(credit.id, $event)"
                      />
                    </td>
                    <td>
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        type="button"
                        data-test="insert"
                        [disabled]="toCents(credit.residual_amount) <= 0"
                        (click)="insertCredit(credit)"
                      >
                        {{ 'TAXPAY.UI.credit_insert' | translate }}
                      </button>
                      @if (toCents(credit.used_amount) === 0) {
                        <a
                          nz-popconfirm
                          [nzPopconfirmTitle]="'TAXPAY.UI.confirm_delete' | translate"
                          (nzOnConfirm)="remove(credit)"
                          >{{ 'TAXPAY.UI.delete' | translate }}</a
                        >
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-spin>

        <h4 style="margin-top: 20px">{{ 'TAXPAY.UI.add_credit' | translate }}</h4>
        <div class="form-grid" data-test="credit-form">
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_credit_type' | translate }}</span>
            <nz-select data-test="new-type" [(ngModel)]="newType">
              @for (type of types; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'TAXPAY.V.credit_type.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_tax_code' | translate }}</span>
            <input nz-input data-test="new-code" [(ngModel)]="newCode" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_credit_year' | translate }}</span>
            <input nz-input type="number" data-test="new-year" [(ngModel)]="newYear" />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.f_original_amount' | translate }}</span>
            <input
              nz-input
              type="number"
              min="0"
              step="0.01"
              data-test="new-amount"
              [(ngModel)]="newAmount"
            />
          </label>
        </div>
        <button
          nz-button
          type="button"
          style="margin-top: 12px"
          data-test="create-credit"
          (click)="create()"
        >
          {{ 'TAXPAY.UI.add_credit' | translate }}
        </button>
      </ng-container>
    </nz-drawer>
  `,
})
export class TaxCreditsDrawerComponent {
  readonly open = input(false);
  readonly section = input<TaxF24Section>('erario');
  readonly closed = output<void>();
  readonly insert = output<CreditInsertion>();

  protected readonly store = inject(TaxCreditsStore);
  protected readonly types = TAX_CREDIT_TYPES;
  protected readonly amounts = signal<Record<string, string>>({});
  protected readonly feedback = signal<string | null>(null);
  protected readonly toCents = toCents;

  protected newType: TaxCreditType = 'vat_annual';
  protected newCode = '6099';
  protected newYear = new Date().getFullYear() - 1;
  protected newAmount = '';

  constructor() {
    effect(() => {
      if (this.open()) {
        void this.store.load();
      }
    });
  }

  protected setAmount(id: string, value: string): void {
    this.amounts.update((map) => ({ ...map, [id]: value }));
  }

  protected amountFor(credit: TaxCredit): string {
    return this.amounts()[credit.id] ?? credit.residual_amount;
  }

  protected insertCredit(credit: TaxCredit): void {
    const wanted = Math.min(toCents(this.amountFor(credit)), toCents(credit.residual_amount));
    if (wanted <= 0) {
      return;
    }
    this.insert.emit({ credit, amount: (wanted / 100).toFixed(2), section: this.section() });
  }

  protected async create(): Promise<void> {
    const outcome = await this.store.create({
      tax_code: this.newCode,
      credit_type: this.newType,
      credit_year: Number(this.newYear),
      original_amount: this.newAmount,
    });
    this.feedback.set(outcome.ok ? null : (outcome.problem?.detail ?? null));
    if (outcome.ok) {
      this.newAmount = '';
    }
  }

  protected async remove(credit: TaxCredit): Promise<void> {
    const outcome = await this.store.remove(credit.id);
    this.feedback.set(outcome.ok ? null : (outcome.problem?.detail ?? null));
  }
}
