import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { RTI_DEPOSIT_ENTRY_TYPES, RtiDepositEntryType } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RtiDepositsStore } from './rti.stores';

/** Colour of the tag of a deposit entry: charged is neutral, refunded green, forfeited (it became a sale) orange. */
export function depositEntryColor(type: RtiDepositEntryType): string {
  return { charge: 'blue', refund: 'green', forfeit: 'orange' }[type];
}

/**
 * Deposit ledger of the returnable containers: the deposit charged at the shipment, refunded at the return or forfeited when the containers
 * are lost, with the VAT regime of the company (art. 15 DPR 633/72 nature N1 in Italy, art. 18 LIVA in Switzerland), and the deposit still
 * held per customer and container type.
 */
@Component({
  selector: 'app-rti-deposits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, FormsModule, NzAlertModule, NzSelectModule, NzTableModule, NzTagModule, PageHeaderComponent, TranslatePipe],
  providers: [RtiDepositsStore],
  styleUrl: './rti.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.RTI_DEPOSITS' | translate" [subtitle]="'RTI.UI.deposits_hint' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="error.detail ?? ('RTI.UI.load_error' | translate)"></nz-alert>
    }

    <h3>{{ 'RTI.UI.deposit_balances' | translate }}</h3>
    <nz-table nzSize="small" data-test="deposit-balances" [nzData]="store.balances()" [nzLoading]="store.loading()" [nzFrontPagination]="false">
      <thead>
        <tr>
          <th>{{ 'RTI.UI.col_counterparty' | translate }}</th>
          <th>{{ 'RTI.UI.col_type' | translate }}</th>
          <th class="num">{{ 'RTI.UI.deposit_charged' | translate }}</th>
          <th class="num">{{ 'RTI.UI.deposit_refunded' | translate }}</th>
          <th class="num">{{ 'RTI.UI.deposit_forfeited' | translate }}</th>
          <th class="num">{{ 'RTI.UI.deposit_held' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of store.balances(); track row.counterparty_id + row.rti_container_type_id + row.currency) {
          <tr>
            <td>{{ row.counterparty_name }}</td>
            <td>{{ row.container_type_code }} {{ row.container_type_name }}</td>
            <td class="num">{{ row.charged_amount | number: '1.2-2' }} {{ row.currency }}</td>
            <td class="num">{{ row.refunded_amount | number: '1.2-2' }} {{ row.currency }}</td>
            <td class="num">{{ row.forfeited_amount | number: '1.2-2' }} {{ row.currency }}</td>
            <td class="num">
              <strong>{{ row.open_amount | number: '1.2-2' }} {{ row.currency }}</strong>
              <span class="hint"> ({{ row.open_quantity | number: '1.0-3' }})</span>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <h3>{{ 'RTI.UI.deposit_ledger' | translate }}</h3>
    <div class="toolbar">
      <label class="field">
        <span>{{ 'RTI.UI.deposit_entry_type' | translate }}</span>
        <nz-select nzAllowClear data-test="entry-type" [ngModel]="entryType()" (ngModelChange)="onEntryType($event)">
          @for (value of entryTypes; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'RTI.V.DEPOSIT_ENTRY.' + value | translate"></nz-option>
          }
        </nz-select>
      </label>
    </div>
    <nz-table
      nzSize="small"
      data-test="deposit-entries"
      [nzData]="store.entries()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzScroll]="{ x: '1000px' }"
    >
      <thead>
        <tr>
          <th>{{ 'RTI.UI.deposit_entry_number' | translate }}</th>
          <th>{{ 'RTI.UI.deposit_entry_type' | translate }}</th>
          <th>{{ 'RTI.UI.deposit_date' | translate }}</th>
          <th>{{ 'RTI.UI.col_counterparty' | translate }}</th>
          <th>{{ 'RTI.UI.col_type' | translate }}</th>
          <th class="num">{{ 'RTI.UI.col_quantity' | translate }}</th>
          <th class="num">{{ 'RTI.UI.deposit_amount' | translate }}</th>
          <th>{{ 'RTI.UI.deposit_vat' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (entry of store.entries(); track entry.id) {
          <tr>
            <td class="nowrap">{{ entry.entry_number }}</td>
            <td>
              <nz-tag [nzColor]="color(entry.entry_type)">{{ 'RTI.V.DEPOSIT_ENTRY.' + entry.entry_type | translate }}</nz-tag>
            </td>
            <td>{{ entry.entry_date }}</td>
            <td>{{ entry.counterparty_name }}</td>
            <td>{{ entry.container_type?.code }}</td>
            <td class="num">{{ entry.quantity | number: '1.0-3' }}</td>
            <td class="num">{{ entry.amount | number: '1.2-2' }} {{ entry.currency }}</td>
            <td>
              @if (entry.vat_nature) {
                <nz-tag>{{ entry.vat_nature }}</nz-tag>
              }
              @if (entry.vat_rate > 0) {
                {{ entry.vat_rate | number: '1.0-2' }} % ({{ entry.vat_amount | number: '1.2-2' }})
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class RtiDepositsComponent implements OnInit {
  protected readonly store = inject(RtiDepositsStore);

  protected readonly entryTypes = RTI_DEPOSIT_ENTRY_TYPES;
  protected readonly color = depositEntryColor;
  protected readonly entryType = signal<RtiDepositEntryType | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  protected onEntryType(value: RtiDepositEntryType | null): void {
    this.entryType.set(value);
    void this.store.load({ ...this.store.filters(), entry_type: value ?? undefined });
  }
}
