import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ConsignmentReplenishmentSuggestion } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ConsignmentConsumptionFormComponent } from './consignment-consumption-form.component';
import { ConsignmentWarehouseSelectComponent } from './consignment-selects.component';
import {
  ConsignmentAgreementsStore,
  ConsignmentReplenishmentStore,
} from './consignment-stock.stores';
import { ddtRoute } from './consignment-stock.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
  link: string[] | null;
}

/**
 * Partner self-service: the monthly consumption declaration of an agreement (manual or by shelf count) and the min / max replenishment suggestions with
 * a one click restock (delivery note for our stock at the customer, purchase order for supplier stock).
 */
@Component({
  selector: 'app-consignment-partner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConsignmentConsumptionFormComponent,
    ConsignmentWarehouseSelectComponent,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [ConsignmentAgreementsStore, ConsignmentReplenishmentStore],
  styleUrl: './consignment-stock.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CONSIGNMENT_PARTNER' | translate"
      [subtitle]="'CONSIGNMENT.UI.partner_hint' | translate"
    ></app-page-header>

    <nz-tabs>
      <nz-tab [nzTitle]="'CONSIGNMENT.UI.tab_declaration' | translate">
        <ng-template nz-tab>
          <div class="toolbar">
            <label class="field grow">
              <span>{{ 'CONSIGNMENT.UI.select_agreement' | translate }}</span>
              <nz-select
                nzShowSearch
                data-test="agreement-select"
                [ngModel]="agreementId()"
                (ngModelChange)="agreementId.set($event ?? null)"
              >
                @for (agreement of agreements.active(); track agreement.id) {
                  <nz-option
                    [nzValue]="agreement.id"
                    [nzLabel]="
                      agreement.partner_name +
                      ' · ' +
                      ('CONSIGNMENT.V.DIRECTION.' + agreement.direction | translate)
                    "
                  ></nz-option>
                }
              </nz-select>
            </label>
          </div>
          @if (agreementId() === null) {
            <nz-alert
              nzType="info"
              nzShowIcon
              [nzMessage]="'CONSIGNMENT.UI.select_agreement_hint' | translate"
            ></nz-alert>
          } @else {
            <app-consignment-consumption-form [agreementId]="agreementId()" />
          }
        </ng-template>
      </nz-tab>

      <nz-tab [nzTitle]="'CONSIGNMENT.UI.tab_replenishment' | translate">
        <ng-template nz-tab>
          @if (feedback(); as notice) {
            <nz-alert
              class="feedback"
              data-test="feedback"
              nzShowIcon
              nzCloseable
              [nzType]="notice.type"
              [nzMessage]="notice.text ?? (notice.key | translate)"
              [nzDescription]="notice.link ? linkTpl : null"
              (nzOnClose)="feedback.set(null)"
            ></nz-alert>
            <ng-template #linkTpl>
              <a [routerLink]="notice.link" data-test="document-link">{{
                'CONSIGNMENT.UI.open_document' | translate
              }}</a>
            </ng-template>
          }
          @if (replenishment.error(); as error) {
            <nz-alert
              class="feedback"
              nzType="error"
              nzShowIcon
              [nzMessage]="error.detail ?? ('CONSIGNMENT.UI.load_error' | translate)"
            ></nz-alert>
          }
          <div class="toolbar">
            <div class="field">
              <span>{{ 'CONSIGNMENT.UI.restock_warehouse' | translate }}</span>
              <app-consignment-warehouse-select
                testId="restock-warehouse"
                [(value)]="warehouseId"
              />
            </div>
          </div>
          <nz-spin [nzSpinning]="replenishment.loading()">
            <nz-table
              nzSize="small"
              data-test="replenishment-table"
              [nzData]="replenishment.items()"
              [nzShowPagination]="false"
              [nzNoResult]="'CONSIGNMENT.UI.no_suggestions' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'CONSIGNMENT.UI.col_partner' | translate }}</th>
                  <th>{{ 'CONSIGNMENT.UI.col_direction' | translate }}</th>
                  <th>{{ 'CONSIGNMENT.UI.col_product' | translate }}</th>
                  <th class="num">{{ 'CONSIGNMENT.UI.col_remaining' | translate }}</th>
                  <th class="num">{{ 'CONSIGNMENT.UI.min_threshold' | translate }}</th>
                  <th class="num">{{ 'CONSIGNMENT.UI.max_threshold' | translate }}</th>
                  <th class="num">{{ 'CONSIGNMENT.UI.col_suggested' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of replenishment.items(); track row.agreement_id + row.product_id) {
                  <tr>
                    <td>{{ row.partner_name }}</td>
                    <td>{{ 'CONSIGNMENT.V.DIRECTION.' + row.direction | translate }}</td>
                    <td>{{ row.product_name }}</td>
                    <td class="num">
                      <nz-tag nzColor="red">{{ row.remaining_qty | number: '1.0-3' }}</nz-tag>
                    </td>
                    <td class="num">{{ row.min_stock_threshold | number: '1.0-3' }}</td>
                    <td class="num">
                      {{
                        row.max_stock_threshold === null
                          ? ''
                          : (row.max_stock_threshold | number: '1.0-3')
                      }}
                    </td>
                    <td class="num">{{ row.suggested_qty | number: '1.0-3' }}</td>
                    <td>
                      <button
                        nz-button
                        nzType="primary"
                        nzSize="small"
                        type="button"
                        data-test="restock"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'CONSIGNMENT.UI.restock_confirm' | translate"
                        (nzOnConfirm)="restock(row)"
                      >
                        {{ 'CONSIGNMENT.UI.restock' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-spin>
        </ng-template>
      </nz-tab>
    </nz-tabs>
  `,
})
export class ConsignmentPartnerComponent implements OnInit {
  protected readonly agreements = inject(ConsignmentAgreementsStore);
  protected readonly replenishment = inject(ConsignmentReplenishmentStore);

  protected readonly agreementId = signal<string | null>(null);
  protected readonly warehouseId = signal<string | null>(null);
  protected readonly feedback = signal<Feedback | null>(null);

  ngOnInit(): void {
    void this.agreements.load({ status: 'active', per_page: 100 });
    void this.replenishment.load();
  }

  protected async restock(row: ConsignmentReplenishmentSuggestion): Promise<void> {
    const outcome = await this.replenishment.replenish(row, this.warehouseId());
    const done = outcome.value;
    this.feedback.set(
      outcome.ok
        ? {
            type: 'success',
            key: done?.purchase_order_id
              ? 'CONSIGNMENT.UI.restocked_po'
              : 'CONSIGNMENT.UI.restocked_ddt',
            text: null,
            link: done?.delivery_note_id
              ? ddtRoute(done.delivery_note_id)
              : done?.purchase_order_id
                ? ['/procurement', 'orders']
                : null,
          }
        : {
            type: 'error',
            key: 'CONSIGNMENT.UI.save_error',
            text: outcome.problem?.detail ?? null,
            link: null,
          },
    );
  }
}
