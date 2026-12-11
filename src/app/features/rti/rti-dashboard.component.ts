import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RtiDashboardStore } from './rti.stores';
import { amountsLabel } from './rti.util';

/** Overview of the returnable transport items: assets by state, items out with the counterparties, overdue custody, demurrage accrued and open pickups. */
@Component({
  selector: 'app-rti-dashboard',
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
    RouterLink,
    TranslatePipe,
  ],
  providers: [RtiDashboardStore],
  styleUrl: './rti.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.RTI_DASHBOARD' | translate"
      [subtitle]="'RTI.UI.dashboard_hint' | translate"
    >
      <button nz-button type="button" header-actions data-test="refresh" (click)="store.load()">
        {{ 'RTI.UI.refresh' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('RTI.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        @if (dashboard.units) {
          <h3 class="section-title">{{ 'RTI.UI.section_units' | translate }}</h3>
        <div class="kpi-grid" data-test="kpi-units">
          <nz-card nzSize="small" data-test="kpi-clean">
            <nz-statistic
              [nzTitle]="'RTI.UI.kpi_available_clean' | translate"
              [nzValue]="dashboard.units.available_clean"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-at-customers">
            <nz-statistic
              [nzTitle]="'RTI.UI.kpi_at_customers' | translate"
              [nzValue]="dashboard.units.at_customers"
            ></nz-statistic>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.warn]="dashboard.units.pending_sanitation > 0"
            data-test="kpi-pending-sanitation"
          >
            <nz-statistic
              [nzTitle]="'RTI.UI.kpi_pending_sanitation' | translate"
              [nzValue]="dashboard.units.pending_sanitation"
            ></nz-statistic>
            <a routerLink="../sanitation">{{ 'RTI.UI.open_queue' | translate }}</a>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.danger]="dashboard.units.adr_expired + dashboard.units.quarantined > 0"
            data-test="kpi-adr-expired"
          >
            <nz-statistic
              [nzTitle]="'RTI.UI.kpi_adr_quarantine' | translate"
              [nzValue]="dashboard.units.adr_expired + dashboard.units.quarantined"
            ></nz-statistic>
            <p class="hint">
              {{
                'RTI.UI.kpi_inspection_due'
                  | translate: { count: dashboard.units.inspection_due_30_days }
              }}
            </p>
          </nz-card>
        </div>

        <h3 class="section-title">{{ 'RTI.UI.section_custody' | translate }}</h3>
        <div class="kpi-grid" data-test="kpi-custody">
          <nz-card nzSize="small" data-test="kpi-pool">
            <nz-statistic
              [nzTitle]="'RTI.UI.kpi_pool_out' | translate"
              [nzValue]="(dashboard.custody.pool_quantity_out | number: '1.0-3') ?? ''"
            ></nz-statistic>
            <p class="hint">
              {{
                'RTI.UI.kpi_counterparties' | translate: { count: dashboard.custody.counterparties }
              }}
            </p>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.danger]="dashboard.custody.overdue_quantity > 0"
            data-test="kpi-overdue"
          >
            <nz-statistic
              [nzTitle]="'RTI.UI.kpi_overdue' | translate"
              [nzValue]="(dashboard.custody.overdue_quantity | number: '1.0-3') ?? ''"
            ></nz-statistic>
            <p class="hint">
              {{
                'RTI.UI.kpi_overdue_units' | translate: { count: dashboard.custody.overdue_units }
              }}
            </p>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-accrued">
            <nz-statistic
              [nzTitle]="'RTI.UI.kpi_accrued' | translate"
              [nzValue]="accrued(dashboard.demurrage.accrued_unbilled)"
            ></nz-statistic>
            <p class="hint">
              {{
                'RTI.UI.kpi_drafts'
                  | translate
                    : {
                        draft: dashboard.demurrage.draft_billings,
                        approved: dashboard.demurrage.approved_billings,
                      }
              }}
            </p>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.warn]="dashboard.pickups.pending > 0"
            data-test="kpi-pickups"
          >
            <nz-statistic
              [nzTitle]="'RTI.UI.kpi_pickups' | translate"
              [nzValue]="dashboard.pickups.pending"
            ></nz-statistic>
            <p class="hint">
              {{
                'RTI.UI.kpi_pickups_scheduled' | translate: { count: dashboard.pickups.scheduled }
              }}
            </p>
          </nz-card>
        </div>

        <h3 class="section-title">{{ 'RTI.UI.section_top_holders' | translate }}</h3>
        <nz-table
          nzSize="small"
          data-test="top-holders"
          [nzData]="dashboard.top_holders"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'RTI.UI.col_counterparty' | translate }}</th>
              <th>{{ 'RTI.UI.col_counterparty_type' | translate }}</th>
              <th class="num">{{ 'RTI.UI.col_quantity' | translate }}</th>
              <th class="num">{{ 'RTI.UI.col_overdue_quantity' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (holder of dashboard.top_holders; track holder.counterparty_id) {
              <tr>
                <td>{{ holder.counterparty_name }}</td>
                <td>{{ 'RTI.V.COUNTERPARTY.' + holder.counterparty_type | translate }}</td>
                <td class="num">{{ holder.quantity | number: '1.0-3' }}</td>
                <td class="num" [class.overdue]="holder.overdue_quantity > 0">
                  {{ holder.overdue_quantity | number: '1.0-3' }}
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        }
      }
    </nz-spin>
  `,
})
export class RtiDashboardComponent implements OnInit {
  protected readonly store = inject(RtiDashboardStore);

  ngOnInit(): void {
    void this.store.load();
  }

  protected accrued(amounts: Record<string, number>): string {
    return amountsLabel(amounts) || '0.00';
  }
}
