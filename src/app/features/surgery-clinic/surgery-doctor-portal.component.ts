import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { I18nService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SurgeryPortalStore } from './surgery-clinic.stores';
import { collectionPercent, errorText, formatMoney } from './surgery-clinic.util';
import { SurgeryStatusTagComponent } from './surgery-shared.components';

/**
 * Doctor portal: a physician sees the own scheduled and past surgeries, the fees accrued, collected from the invoice payments, still waiting for the
 * collection and settled, and the payout statements.
 */
@Component({
  selector: 'app-surgery-doctor-portal',
  imports: [
    DatePipe,
    NzAlertModule,
    NzCardModule,
    NzProgressModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    SurgeryStatusTagComponent,
    TranslatePipe,
  ],
  providers: [SurgeryPortalStore],
  styleUrl: './surgery-clinic.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SURGERY_DOCTOR_PORTAL' | translate"
      [subtitle]="store.portal()?.staff_member?.name ?? ''"
    ></app-page-header>

    @if (loadError(); as message) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.portal(); as portal) {
        <div class="kpi-grid" data-test="fees">
          <nz-card
            ><nz-statistic
              [nzTitle]="'SURGERY.UI.portal.accrued' | translate"
              [nzValue]="money(portal.fees.accrued)"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              [nzTitle]="'SURGERY.UI.portal.collected' | translate"
              [nzValue]="money(portal.fees.collected)"
            ></nz-statistic
          ></nz-card>
          <nz-card data-test="pending">
            <nz-statistic
              [nzTitle]="'SURGERY.UI.portal.pending' | translate"
              [nzValue]="money(portal.fees.pending_collection)"
            ></nz-statistic>
          </nz-card>
          <nz-card
            ><nz-statistic
              [nzTitle]="'SURGERY.UI.portal.liquidatable' | translate"
              [nzValue]="money(portal.fees.liquidatable)"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              [nzTitle]="'SURGERY.UI.portal.settled' | translate"
              [nzValue]="money(portal.fees.settled)"
            ></nz-statistic
          ></nz-card>
        </div>

        <nz-tabs>
          <nz-tab [nzTitle]="'SURGERY.UI.portal.upcoming' | translate">
            <nz-table
              #upcomingTable
              [nzData]="portal.upcoming"
              [nzShowPagination]="false"
              nzSize="small"
              data-test="upcoming"
            >
              <thead>
                <tr>
                  <th>{{ 'SURGERY.UI.dashboard.when' | translate }}</th>
                  <th>{{ 'SURGERY.UI.dashboard.procedure' | translate }}</th>
                  <th>{{ 'SURGERY.UI.dashboard.room' | translate }}</th>
                  <th>{{ 'SURGERY.UI.dashboard.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of upcomingTable.data; track row.id) {
                  <tr>
                    <td>{{ row.surgery_start_at | date: 'short' }}</td>
                    <td>
                      {{ row.procedure_name }} <span class="hint">{{ row.patient_reference }}</span>
                    </td>
                    <td>{{ row.operating_room?.code }}</td>
                    <td>
                      <app-surgery-status-tag enumName="PROCEDURE_STATUS" [value]="row.status" />
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'SURGERY.UI.portal.past' | translate">
            <nz-table
              #pastTable
              [nzData]="portal.past"
              [nzShowPagination]="false"
              nzSize="small"
              data-test="past"
            >
              <thead>
                <tr>
                  <th>{{ 'SURGERY.UI.dashboard.when' | translate }}</th>
                  <th>{{ 'SURGERY.UI.dashboard.procedure' | translate }}</th>
                  <th>{{ 'SURGERY.UI.dashboard.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of pastTable.data; track row.id) {
                  <tr>
                    <td>{{ row.surgery_start_at | date: 'short' }}</td>
                    <td>
                      {{ row.procedure_name }} <span class="hint">{{ row.patient_reference }}</span>
                    </td>
                    <td>
                      <app-surgery-status-tag enumName="PROCEDURE_STATUS" [value]="row.status" />
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'SURGERY.UI.portal.fees' | translate">
            <nz-table
              #splitTable
              [nzData]="portal.splits"
              [nzShowPagination]="false"
              nzSize="small"
              data-test="splits"
            >
              <thead>
                <tr>
                  <th>{{ 'SURGERY.UI.fees.procedure' | translate }}</th>
                  <th class="amount">{{ 'SURGERY.UI.fees.accrued' | translate }}</th>
                  <th>{{ 'SURGERY.UI.fees.collection' | translate }}</th>
                  <th class="amount">{{ 'SURGERY.UI.fees.settled' | translate }}</th>
                  <th>{{ 'SURGERY.UI.fees.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (split of splitTable.data; track split.id) {
                  <tr>
                    <td>
                      {{ split.procedure?.procedure_code }}
                      <span class="hint">{{ split.procedure?.procedure_name }}</span>
                    </td>
                    <td class="amount">{{ money(split.accrued_amount, split.currency) }}</td>
                    <td>
                      <nz-progress [nzPercent]="percent(split)" nzSize="small"></nz-progress>
                      <span class="hint">{{ money(split.collected_amount, split.currency) }}</span>
                    </td>
                    <td class="amount">{{ money(split.settled_amount, split.currency) }}</td>
                    <td><app-surgery-status-tag enumName="FEE_STATUS" [value]="split.status" /></td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'SURGERY.UI.portal.statements' | translate">
            <nz-table
              #statementTable
              [nzData]="portal.settlements"
              [nzShowPagination]="false"
              nzSize="small"
              data-test="statements"
            >
              <thead>
                <tr>
                  <th>{{ 'SURGERY.UI.fees.statement' | translate }}</th>
                  <th>{{ 'SURGERY.UI.fees.settledOn' | translate }}</th>
                  <th class="amount">{{ 'SURGERY.UI.fees.total' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (statement of statementTable.data; track statement.id) {
                  <tr>
                    <td>{{ statement.statement_number }}</td>
                    <td>{{ statement.settled_on | date: 'mediumDate' }}</td>
                    <td class="amount">{{ money(statement.total_amount, statement.currency) }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>
        </nz-tabs>
      }
    </nz-spin>
  `,
})
export class SurgeryDoctorPortalComponent implements OnInit {
  protected readonly store = inject(SurgeryPortalStore);
  private readonly i18n = inject(I18nService);

  protected readonly loadError = computed(() => {
    const error = this.store.error();

    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected money(amount: number, currency = 'CHF'): string {
    return formatMoney(amount, currency, this.i18n.currentLanguage());
  }

  protected percent(split: Parameters<typeof collectionPercent>[0]): number {
    return collectionPercent(split);
  }
}
