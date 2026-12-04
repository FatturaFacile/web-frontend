import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { ConsExportFormat, ConsStatementRow, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ConsAmountPipe } from './cons-amount.pipe';
import { GroupConsolidationStore } from './group-consolidation.store';
import { CONS_EXPORT_FORMATS, isNegative } from './group-consolidation.util';

/** Consolidated financial statements: balance sheet, income statement, cash flow statement (OIC 10 / FER 4) and statement of changes in equity, with the Excel and XBRL downloads. */
@Component({
  selector: 'app-cons-statements',
  imports: [
    NgTemplateOutlet,
    ConsAmountPipe,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzTableModule,
    NzTabsModule,
  ],
  template: `
    <div class="cons-head">
      <h3>{{ 'CONS.UI.STATEMENTS_TITLE' | translate }}</h3>
      <div class="actions">
        @for (format of formats; track format) {
          <button
            nz-button
            (click)="download(format)"
            [disabled]="store.statements() === null"
            [attr.data-testid]="'cons-export-' + format"
          >
            {{ 'CONS.UI.EXPORT_' + format.toUpperCase() | translate }}
          </button>
        }
      </div>
    </div>

    <ng-template #statementRows let-rows>
      <nz-table [nzData]="rows" [nzShowPagination]="false" nzSize="small">
        <tbody>
          @for (row of rows; track row.key) {
            <tr [class.subtotal]="row.kind !== 'line'" data-testid="cons-statement-row">
              <td [style.padding-left.px]="12 + row.level * 20">
                @if (row.label_key) {
                  {{ row.label_key | translate }}
                } @else {
                  {{ row.account_code ?? '' }} {{ row.label ?? '' }}
                }
              </td>
              <td class="num" [class.neg]="neg(row)">{{ row.amount | consAmount }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </ng-template>

    @if (store.statements(); as statements) {
      <nz-tabs>
        <nz-tab [nzTitle]="'CONS.UI.STMT_BALANCE_SHEET' | translate">
          @if (!statements.balance_sheet.is_balanced) {
            <nz-alert
              nzType="error"
              nzShowIcon
              [nzMessage]="'CONS.UI.STMT_UNBALANCED' | translate"
              data-testid="cons-bs-unbalanced"
            />
          }
          <ng-container
            *ngTemplateOutlet="statementRows; context: { $implicit: statements.balance_sheet.rows }"
          />
          <p class="totals" data-testid="cons-bs-totals">
            {{ 'CONS.UI.STMT_TOTAL_ASSETS' | translate }}:
            <strong>{{ statements.balance_sheet.total_assets | consAmount }}</strong> ·
            {{ 'CONS.UI.STMT_TOTAL_LIABILITIES_EQUITY' | translate }}:
            <strong>{{ statements.balance_sheet.total_liabilities_equity | consAmount }}</strong>
          </p>
        </nz-tab>
        <nz-tab [nzTitle]="'CONS.UI.STMT_INCOME' | translate">
          <ng-container
            *ngTemplateOutlet="
              statementRows;
              context: { $implicit: statements.income_statement.rows }
            "
          />
          <p class="totals" data-testid="cons-is-totals">
            {{ 'CONS.UI.STMT_NET_INCOME' | translate }}:
            <strong>{{ statements.income_statement.net_income | consAmount }}</strong> ·
            {{ 'CONS.UI.STMT_NET_INCOME_NCI' | translate }}:
            <strong>{{ statements.income_statement.net_income_nci | consAmount }}</strong> ·
            {{ 'CONS.UI.STMT_NET_INCOME_GROUP' | translate }}:
            <strong>{{ statements.income_statement.net_income_group | consAmount }}</strong>
          </p>
        </nz-tab>
        <nz-tab [nzTitle]="'CONS.UI.STMT_CASH_FLOW' | translate">
          @if (statements.cash_flow.available) {
            <ng-container
              *ngTemplateOutlet="statementRows; context: { $implicit: statements.cash_flow.rows }"
            />
            <p class="totals" data-testid="cons-cf-totals">
              {{ 'CONS.UI.STMT_OPENING_CASH' | translate }}:
              <strong>{{ statements.cash_flow.opening_cash | consAmount }}</strong> ·
              {{ 'CONS.UI.STMT_NET_CHANGE' | translate }}:
              <strong>{{ statements.cash_flow.net_change | consAmount }}</strong> ·
              {{ 'CONS.UI.STMT_CLOSING_CASH' | translate }}:
              <strong>{{ statements.cash_flow.closing_cash | consAmount }}</strong>
            </p>
          } @else {
            <nz-alert
              nzType="info"
              nzShowIcon
              [nzMessage]="
                statements.cash_flow.reason_key ?? 'CONS.UI.STMT_CASH_FLOW_UNAVAILABLE' | translate
              "
              data-testid="cons-cf-unavailable"
            />
          }
        </nz-tab>
        <nz-tab [nzTitle]="'CONS.UI.STMT_EQUITY' | translate">
          <nz-table
            [nzData]="statements.equity_changes.rows"
            [nzShowPagination]="false"
            nzSize="small"
            data-testid="cons-equity-table"
          >
            <thead>
              <tr>
                <th></th>
                @for (column of statements.equity_changes.columns; track column.key) {
                  <th class="num">{{ column.label_key | translate }}</th>
                }
                <th class="num">{{ 'CONS.UI.STMT_TOTAL' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of statements.equity_changes.rows; track row.key) {
                <tr>
                  <td>{{ row.label_key | translate }}</td>
                  @for (column of statements.equity_changes.columns; track column.key) {
                    <td class="num">{{ row.cells[column.key] | consAmount }}</td>
                  }
                  <td class="num">
                    <strong>{{ row.total | consAmount }}</strong>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>
      </nz-tabs>
    } @else {
      <p>{{ 'CONS.UI.STMT_EMPTY' | translate }}</p>
    }
  `,
  styles: [
    '.cons-head{display:flex;justify-content:space-between;align-items:center}.actions{display:flex;gap:8px}.num{text-align:right;white-space:nowrap}.neg{color:var(--ant-color-error,#ff4d4f)}.subtotal td{font-weight:600}.totals{margin-top:12px}',
  ],
})
export class ConsStatementsComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  protected readonly formats = CONS_EXPORT_FORMATS;

  ngOnInit(): void {
    void this.store.loadStatements();
  }

  protected neg(row: ConsStatementRow): boolean {
    return isNegative(row.amount);
  }

  protected async download(format: ConsExportFormat): Promise<void> {
    if (await this.store.exportFile(format)) {
      this.message.success(this.i18n.translate('CONS.UI.EXPORTED'));
    }
  }
}
