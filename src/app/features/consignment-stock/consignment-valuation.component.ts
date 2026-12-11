import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ConsignmentValuationStore } from './consignment-stock.stores';

/**
 * Inventory valuation of the consignment stock: our goods at third parties stay in our inventory and belong to the balance sheet, the goods of suppliers
 * at our premises are never assets and are shown for the insurance value only.
 */
@Component({
  selector: 'app-consignment-valuation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [ConsignmentValuationStore],
  styleUrl: './consignment-stock.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CONSIGNMENT_VALUATION' | translate"
      [subtitle]="'CONSIGNMENT.UI.valuation_hint' | translate"
    >
      <button nz-button type="button" header-actions data-test="refresh" (click)="store.load()">
        {{ 'CONSIGNMENT.UI.refresh' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('CONSIGNMENT.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.valuation(); as valuation) {
        @if (valuation.balance_sheet) {
          <div class="kpi-grid two" data-test="valuation-split">
          <nz-card nzSize="small" data-test="balance-sheet">
            <nz-statistic
              [nzTitle]="'CONSIGNMENT.UI.balance_sheet_value' | translate"
              [nzValue]="
                (valuation.balance_sheet.our_stock_at_third_parties_value | number: '1.2-2') ?? ''
              "
              [nzSuffix]="valuation.currency"
            ></nz-statistic>
            <p class="hint">{{ 'CONSIGNMENT.UI.balance_sheet_hint' | translate }}</p>
            @if (
              valuation.balance_sheet.own_warehouses_value !== null &&
              valuation.balance_sheet.own_warehouses_value !== undefined
            ) {
              <p class="hint">
                {{ 'CONSIGNMENT.UI.own_warehouses_value' | translate }}:
                {{ valuation.balance_sheet.own_warehouses_value | number: '1.2-2' }}
                {{ valuation.currency }}
              </p>
            }
          </nz-card>
          <nz-card nzSize="small" data-test="insurance-only">
            <nz-statistic
              [nzTitle]="'CONSIGNMENT.UI.insurance_value' | translate"
              [nzValue]="
                (valuation.insurance_only.third_party_stock_at_our_premises_value
                  | number: '1.2-2') ?? ''
              "
              [nzSuffix]="valuation.currency"
            ></nz-statistic>
            <p class="hint">{{ 'CONSIGNMENT.UI.insurance_hint' | translate }}</p>
          </nz-card>
        </div>

        <nz-table
          nzSize="small"
          data-test="valuation-lines"
          [nzData]="valuation.lines"
          [nzShowPagination]="false"
          [nzNoResult]="'CONSIGNMENT.UI.empty' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'CONSIGNMENT.UI.col_partner' | translate }}</th>
              <th>{{ 'CONSIGNMENT.UI.col_direction' | translate }}</th>
              <th>{{ 'CONSIGNMENT.UI.col_product' | translate }}</th>
              <th class="num">{{ 'CONSIGNMENT.UI.col_qty' | translate }}</th>
              <th class="num">{{ 'CONSIGNMENT.UI.col_unit_cost' | translate }}</th>
              <th class="num">{{ 'CONSIGNMENT.UI.col_value' | translate }}</th>
              <th>{{ 'CONSIGNMENT.UI.col_treatment' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of valuation.lines; track line.agreement_id + line.product_id) {
              <tr [class.insurance-row]="line.treatment === 'insurance_only'">
                <td>{{ line.partner_name }}</td>
                <td>{{ 'CONSIGNMENT.V.DIRECTION.' + line.direction | translate }}</td>
                <td>{{ line.product_name }}</td>
                <td class="num">{{ line.qty | number: '1.0-3' }}</td>
                <td class="num">{{ line.unit_cost | number: '1.2-4' }}</td>
                <td class="num">{{ line.value | number: '1.2-2' }}</td>
                <td>{{ 'CONSIGNMENT.V.TREATMENT.' + line.treatment | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <p class="hint" data-test="legal-note">{{ valuation.legal_basis_note_key | translate }}</p>
        }
      }
    </nz-spin>
  `,
})
export class ConsignmentValuationComponent implements OnInit {
  protected readonly store = inject(ConsignmentValuationStore);

  ngOnInit(): void {
    void this.store.load();
  }
}
