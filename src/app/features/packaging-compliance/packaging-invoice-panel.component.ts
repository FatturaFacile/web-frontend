import { Component, effect, inject, input, untracked } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core';
import { AppMoneyPipe, DecimalFormatPipe, TranslatePipe } from '@shared';
import { PackagingInvoiceStore, PackagingOptionsStore } from './packaging.stores';
import { enumKey, tariffKey } from './packaging.util';

/**
 * Packaging panel of an invoice: the contribution lines (CONAI / vRG), the deposit lines (art. 15 c. 1 n. 4 DPR 633/72, nature N1, in Switzerland
 * art. 18 LIVA), the legal notices of the document and the recalculation of a draft invoice.
 */
@Component({
  selector: 'app-pkg-invoice-panel',
  imports: [
    AppMoneyPipe,
    DecimalFormatPipe,
    NzAlertModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [PackagingInvoiceStore],
  styleUrl: './packaging.scss',
  template: `
    <nz-spin [nzSpinning]="store.loading()">
      @if (store.error(); as error) {
        <nz-alert
          data-test="load-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="error.detail ?? ('PKG.UI.load_error' | translate)"
        ></nz-alert>
      }
      @if (canWrite()) {
        <div class="drawer-actions">
          <button
            nz-button
            type="button"
            data-test="recalculate"
            nz-popconfirm
            [nzPopconfirmTitle]="'PKG.UI.recalculate_confirm' | translate"
            [nzOkText]="'PKG.UI.recalculate' | translate"
            [nzCancelText]="'PKG.UI.cancel' | translate"
            [nzLoading]="store.recalculating()"
            [disabled]="!store.canRecalculate()"
            (nzOnConfirm)="recalculate()"
          >
            {{ 'PKG.UI.recalculate' | translate }}
          </button>
        </div>
        @if (store.panel() !== null && !store.canRecalculate()) {
          <p class="hint" data-test="recalculate-locked">
            {{ 'PKG.UI.recalculate_locked' | translate }}
          </p>
        }
      }

      @if (store.panel(); as panel) {
        @if (store.isEmpty()) {
          <p class="hint" data-test="empty">{{ 'PKG.UI.empty_invoice' | translate }}</p>
        }
        <div class="stats">
          <nz-statistic
            [nzTitle]="'PKG.UI.total_gross' | translate"
            [nzValue]="panel.totals.contribution_gross | appMoney: currencyOf(panel)"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'PKG.UI.total_exempt' | translate"
            [nzValue]="panel.totals.contribution_exempt | appMoney: currencyOf(panel)"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'PKG.UI.total_net' | translate"
            [nzValue]="panel.totals.contribution_net | appMoney: currencyOf(panel)"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'PKG.UI.deposit_total' | translate"
            [nzValue]="panel.totals.deposit_total | appMoney: currencyOf(panel)"
          ></nz-statistic>
        </div>

        @if (panel.contributions.length > 0) {
          <h5 class="section-title">{{ 'PKG.UI.contributions_title' | translate }}</h5>
          <nz-table
            nzSize="small"
            data-test="invoice-contributions"
            [nzData]="panel.contributions"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'PKG.UI.col_scheme' | translate }}</th>
                <th>{{ 'PKG.UI.col_tariff_code' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_weight_kg' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_gross' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_exempt' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_net' | translate }}</th>
                <th>{{ 'PKG.UI.f_display_mode' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of panel.contributions; track $index) {
                <tr>
                  <td>{{ schemeKey(line.scheme) | translate }}</td>
                  <td>{{ line.tariff_code ? (tariffLabel(line.tariff_code) | translate) : '' }}</td>
                  <td class="numeric">{{ line.weight_kg | appDecimal: 3 }}</td>
                  <td class="numeric">{{ line.gross_amount | appMoney: line.currency }}</td>
                  <td class="numeric">{{ line.exempt_amount | appMoney: line.currency }}</td>
                  <td class="numeric">{{ line.net_amount | appMoney: line.currency }}</td>
                  <td>
                    <nz-tag>{{ displayKey(line.display_mode) | translate }}</nz-tag>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }

        @if (panel.deposit_lines.length > 0) {
          <h5 class="section-title">{{ 'PKG.UI.deposit_title' | translate }}</h5>
          <nz-table
            nzSize="small"
            data-test="invoice-deposits"
            [nzData]="panel.deposit_lines"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'PKG.UI.col_description' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.f_quantity' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_unit_price' | translate }}</th>
                <th class="numeric">{{ 'PKG.UI.col_line_total' | translate }}</th>
                <th>{{ 'PKG.UI.col_vat_nature' | translate }}</th>
                <th>{{ 'PKG.UI.col_regime' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of panel.deposit_lines; track line.item_id) {
                <tr>
                  <td>{{ line.description }}</td>
                  <td class="numeric">{{ line.quantity | appDecimal: 0 }}</td>
                  <td class="numeric">{{ line.unit_price | appMoney: currencyOf(panel) }}</td>
                  <td class="numeric">{{ line.line_total | appMoney: currencyOf(panel) }}</td>
                  <td>{{ line.natura }}</td>
                  <td>{{ line.regime ? (regimeKey(line.regime) | translate) : '' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }

        @for (notice of panel.notices; track notice.code) {
          <nz-alert class="notice" nzType="info" nzShowIcon [nzMessage]="notice.text"></nz-alert>
        }
      }
    </nz-spin>
  `,
})
export class PkgInvoicePanelComponent {
  protected readonly store = inject(PackagingInvoiceStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly invoiceId = input.required<string>();
  readonly canWrite = input<boolean>(true);
  /** Currency of the invoice; the panel falls back to the currency of its first contribution, then to the one of the tenant. */
  readonly currency = input<string | null>(null);
  private readonly options = inject(PackagingOptionsStore);

  protected readonly schemeKey = (value: string): string => enumKey('SCHEME', value);
  protected readonly displayKey = (value: string): string => enumKey('DISPLAY', value);
  protected readonly regimeKey = (value: string): string => enumKey('REGIME', value);
  protected readonly tariffLabel = tariffKey;

  constructor() {
    void this.options.load();
    effect(() => {
      const id = this.invoiceId();
      untracked(() => void this.store.load(id));
    });
  }

  protected currencyOf(panel: { contributions: { currency: string }[] }): string {
    return this.currency() ?? panel.contributions[0]?.currency ?? this.options.currency();
  }

  protected async recalculate(): Promise<void> {
    const outcome = await this.store.recalculate();
    if (outcome.ok) {
      this.message.success(this.i18n.translate('PKG.UI.recalculated'));
    } else {
      this.message.error(outcome.problem?.detail ?? this.i18n.translate('PKG.UI.save_error'));
    }
  }
}
