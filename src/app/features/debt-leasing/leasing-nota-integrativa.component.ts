import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { DL_NOTA_COLUMNS, DlNotaColumn, TranslateService } from '@core';
import { AppMoneyPipe, DecimalFormatPipe, TranslatePipe } from '@shared';
import { asNumber, notaIntegrativaCsv, saveText } from './debt-leasing.util';
import { LeasingStore } from './leasing.store';

/**
 * Nota Integrativa (art. 2427 n. 22 c.c.) of the leases booked with the patrimonial method (OIC 12): per fiscal year the effects the
 * financial method would have had (asset, depreciation, liability, financial charges, result and equity). The table can be exported as CSV.
 */
@Component({
  selector: 'app-dl-leasing-nota',
  imports: [
    AppMoneyPipe,
    DecimalFormatPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSpinModule,
    NzTableModule,
    TranslatePipe,
  ],
  styleUrl: './debt-leasing.scss',
  template: `
    <p class="muted">{{ 'debtLeasing.nota.hint' | translate }}</p>
    <div class="toolbar">
      <label class="field" for="dl-nota-year">
        <span>{{ 'debtLeasing.nota.fiscalYear' | translate }}</span>
        <input
          nz-input
          id="dl-nota-year"
          inputmode="numeric"
          data-test="nota-year"
          [(ngModel)]="fiscalYear"
          (keyup.enter)="reload()"
        />
      </label>
      <label class="field" for="dl-nota-tax">
        <span>{{ 'debtLeasing.nota.taxRate' | translate }}</span>
        <input
          nz-input
          id="dl-nota-tax"
          inputmode="decimal"
          data-test="nota-tax"
          [(ngModel)]="taxRate"
          (keyup.enter)="reload()"
        />
      </label>
      <button nz-button type="button" data-test="nota-refresh" (click)="reload()">
        {{ 'debtLeasing.action.refresh' | translate }}
      </button>
      <button
        nz-button
        type="button"
        data-test="nota-export"
        [disabled]="(store.nota()?.contracts ?? []).length === 0"
        (click)="exportCsv()"
      >
        {{ 'debtLeasing.action.exportCsv' | translate }}
      </button>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.nota(); as nota) {
        @for (contract of nota.contracts; track contract.leasing_id) {
          <h4 class="section-title" [attr.data-test]="'nota-contract-' + contract.contract_number">
            {{ contract.contract_number }} · {{ 'debtLeasing.leasing.implicitRate' | translate }}:
            {{ contract.implicit_rate_percent }} %
          </h4>
          <nz-table
            #contractTable
            nzSize="small"
            [nzData]="contract.rows"
            [nzShowPagination]="false"
            [nzScroll]="{ x: '2200px' }"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'debtLeasing.nota.fiscalYear' | translate }}</th>
                @for (column of columns; track column) {
                  <th scope="col" class="num">
                    {{ 'debtLeasing.nota.col.' + column | translate }}
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of contractTable.data; track row.fiscal_year) {
                <tr
                  [attr.data-test]="'nota-row-' + contract.contract_number + '-' + row.fiscal_year"
                >
                  <th scope="row">{{ row.fiscal_year }}</th>
                  @for (column of columns; track column) {
                    <td class="num">{{ row[column] | appMoney: contract.currency }}</td>
                  }
                </tr>
              }
            </tbody>
          </nz-table>
        }
        @if (nota.totals.length > 0) {
          <h4 class="section-title">{{ 'debtLeasing.nota.totals' | translate }}</h4>
          <nz-table
            #totalsTable
            nzSize="small"
            data-test="nota-totals"
            [nzData]="nota.totals"
            [nzShowPagination]="false"
            [nzScroll]="{ x: '2200px' }"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'debtLeasing.nota.fiscalYear' | translate }}</th>
                @for (column of columns; track column) {
                  <th scope="col" class="num">
                    {{ 'debtLeasing.nota.col.' + column | translate }}
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of totalsTable.data; track row.fiscal_year) {
                <tr [attr.data-test]="'nota-total-' + row.fiscal_year">
                  <th scope="row">{{ row.fiscal_year }}</th>
                  @for (column of columns; track column) {
                    <td class="num">{{ toNumber(row[column]) | appDecimal }}</td>
                  }
                </tr>
              }
            </tbody>
          </nz-table>
        }
        @if (nota.contracts.length === 0) {
          <nz-empty [nzNotFoundContent]="'debtLeasing.empty.nota' | translate"></nz-empty>
        }
      }
    </nz-spin>
  `,
})
export class LeasingNotaIntegrativaComponent implements OnInit {
  protected readonly store = inject(LeasingStore);
  private readonly i18n = inject(TranslateService);

  protected readonly columns = DL_NOTA_COLUMNS;
  protected fiscalYear = '';
  protected taxRate = '24';

  protected readonly toNumber = asNumber;

  ngOnInit(): void {
    void this.store.loadNota();
  }

  protected reload(): void {
    const year = Number(this.fiscalYear);
    void this.store.loadNota({
      ...(this.fiscalYear.trim() !== '' && Number.isFinite(year) ? { fiscal_year: year } : {}),
      ...(this.taxRate.trim() !== '' ? { tax_rate_percent: this.taxRate.trim() } : {}),
    });
  }

  /** CSV of the table as it stands, with the headers in the language of the user. */
  protected exportCsv(): void {
    const nota = this.store.nota();
    if (nota === null) {
      return;
    }
    const columns = Object.fromEntries(
      DL_NOTA_COLUMNS.map((column) => [
        column,
        this.i18n.instant(`debtLeasing.nota.col.${column}`),
      ]),
    ) as Record<DlNotaColumn, string>;
    const csv = notaIntegrativaCsv(nota.contracts, nota.totals, {
      contract: this.i18n.instant('debtLeasing.field.contractNumber'),
      fiscalYear: this.i18n.instant('debtLeasing.nota.fiscalYear'),
      total: this.i18n.instant('debtLeasing.nota.totals'),
      columns,
    });
    saveText(csv, `nota-integrativa-${nota.fiscal_year ?? 'all'}.csv`);
  }
}
