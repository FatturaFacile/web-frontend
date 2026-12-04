import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { I18nService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SurgeryFeesStore } from './surgery-clinic.stores';
import { collectionPercent, errorText, formatMoney } from './surgery-clinic.util';
import { SurgeryMasterTableComponent } from './surgery-master-table.component';
import {
  ScFeedback,
  SurgeryFeedbackComponent,
  SurgeryStatusTagComponent,
} from './surgery-shared.components';

/**
 * Medical team fee splitting: the split rules, the reconciliation dashboard (accrued, collected from the invoice payments, settled, payable now) per
 * party and per procedure, the payout of the collected fees of a doctor and the statements.
 */
@Component({
  selector: 'app-surgery-fees',
  imports: [
    DatePipe,
    NzAlertModule,
    NzButtonModule,
    NzProgressModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    RouterLink,
    SurgeryFeedbackComponent,
    SurgeryMasterTableComponent,
    SurgeryStatusTagComponent,
    TranslatePipe,
  ],
  providers: [SurgeryFeesStore],
  styleUrl: './surgery-clinic.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SURGERY_FEES' | translate"
      [subtitle]="'SURGERY.UI.fees.subtitle' | translate"
    ></app-page-header>

    <app-surgery-feedback [feedback]="feedback()" />
    @if (loadError(); as message) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
    }

    <div class="toolbar">
      <button
        nz-button
        nzType="primary"
        class="touch"
        data-test="reconcile"
        [disabled]="store.busy()"
        (click)="reconcile()"
      >
        {{ 'SURGERY.UI.fees.reconcile' | translate }}
      </button>
      <p class="hint grow">{{ 'SURGERY.UI.fees.reconcileHint' | translate }}</p>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'SURGERY.UI.fees.tabOverview' | translate">
          <nz-table
            #overviewTable
            [nzData]="store.overview()"
            [nzShowPagination]="false"
            nzSize="small"
            data-test="overview"
          >
            <thead>
              <tr>
                <th>{{ 'SURGERY.UI.fees.party' | translate }}</th>
                <th class="amount">{{ 'SURGERY.UI.fees.accrued' | translate }}</th>
                <th class="amount">{{ 'SURGERY.UI.fees.collected' | translate }}</th>
                <th class="amount">{{ 'SURGERY.UI.fees.pending' | translate }}</th>
                <th class="amount">{{ 'SURGERY.UI.fees.settled' | translate }}</th>
                <th class="amount">{{ 'SURGERY.UI.fees.liquidatable' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of overviewTable.data; track row.role + row.staff_member_id) {
                <tr>
                  <td>
                    {{ row.staff_member ?? '' }}
                    <span class="hint">{{ 'SURGERY.V.FEE_ROLE.' + row.role | translate }}</span>
                  </td>
                  <td class="amount">{{ money(row.accrued) }}</td>
                  <td class="amount">{{ money(row.collected) }}</td>
                  <td class="amount">{{ money(row.pending_collection) }}</td>
                  <td class="amount">{{ money(row.settled) }}</td>
                  <td class="amount">{{ money(row.liquidatable) }}</td>
                  <td>
                    @if (row.staff_member_id && row.role !== 'clinic') {
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        data-test="settle"
                        [disabled]="row.liquidatable <= 0 || store.busy()"
                        (click)="settle(row.staff_member_id)"
                      >
                        {{ 'SURGERY.UI.fees.settle' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'SURGERY.UI.fees.tabSplits' | translate">
          <nz-table
            #splitsTable
            [nzData]="store.splits()"
            [nzShowPagination]="false"
            nzSize="small"
            data-test="splits"
          >
            <thead>
              <tr>
                <th>{{ 'SURGERY.UI.fees.procedure' | translate }}</th>
                <th>{{ 'SURGERY.UI.fees.party' | translate }}</th>
                <th class="amount">{{ 'SURGERY.UI.fees.accrued' | translate }}</th>
                <th>{{ 'SURGERY.UI.fees.collection' | translate }}</th>
                <th class="amount">{{ 'SURGERY.UI.fees.settled' | translate }}</th>
                <th>{{ 'SURGERY.UI.fees.status' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (split of splitsTable.data; track split.id) {
                <tr>
                  <td>
                    @if (split.procedure; as procedure) {
                      <a [routerLink]="['/surgery-clinic/procedures', procedure.id, 'billing']">{{
                        procedure.procedure_code
                      }}</a>
                      <br /><span class="hint">{{
                        procedure.surgery_start_at | date: 'short'
                      }}</span>
                    }
                  </td>
                  <td>
                    {{ split.staff_member?.name ?? '' }}
                    <span class="hint">{{ 'SURGERY.V.FEE_ROLE.' + split.role | translate }}</span>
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

        <nz-tab [nzTitle]="'SURGERY.UI.fees.tabSettlements' | translate">
          <nz-table
            #settlementsTable
            [nzData]="store.settlements()"
            [nzShowPagination]="false"
            nzSize="small"
            data-test="settlements"
          >
            <thead>
              <tr>
                <th>{{ 'SURGERY.UI.fees.statement' | translate }}</th>
                <th>{{ 'SURGERY.UI.fees.party' | translate }}</th>
                <th>{{ 'SURGERY.UI.fees.settledOn' | translate }}</th>
                <th class="amount">{{ 'SURGERY.UI.fees.total' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (settlement of settlementsTable.data; track settlement.id) {
                <tr>
                  <td>{{ settlement.statement_number }}</td>
                  <td>{{ settlement.staff_member }}</td>
                  <td>{{ settlement.settled_on | date: 'mediumDate' }}</td>
                  <td class="amount">{{ money(settlement.total_amount, settlement.currency) }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'SURGERY.UI.fees.tabRules' | translate">
          <ng-template nz-tab>
            <app-surgery-master-table entity="fee-rules" />
          </ng-template>
        </nz-tab>
      </nz-tabs>
    </nz-spin>
  `,
})
export class SurgeryFeesComponent implements OnInit {
  protected readonly store = inject(SurgeryFeesStore);
  private readonly i18n = inject(I18nService);

  protected readonly feedback = signal<ScFeedback | null>(null);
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

  protected async reconcile(): Promise<void> {
    this.feedback.set({
      outcome: await this.store.reconcile(),
      successKey: 'SURGERY.MSG.fees_reconciled',
    });
  }

  protected async settle(staffId: string | null): Promise<void> {
    if (staffId) {
      this.feedback.set({
        outcome: await this.store.settle(staffId),
        successKey: 'SURGERY.MSG.fees_settled',
      });
    }
  }
}
