import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ConsignmentLotsPanelComponent } from './consignment-lots-panel.component';
import { ConsignmentDashboardStore } from './consignment-stock.stores';

/**
 * Consignment stock dashboard: our goods at third parties (inventory of the balance sheet), supplier goods at our premises (insurance value only), the
 * lots about to reach the one year limit and the lot positions of each direction.
 */
@Component({
  selector: 'app-consignment-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConsignmentLotsPanelComponent,
    DecimalPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSpinModule,
    NzStatisticModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [ConsignmentDashboardStore],
  styleUrl: './consignment-stock.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CONSIGNMENT_DASHBOARD' | translate"
      [subtitle]="'CONSIGNMENT.UI.dashboard_hint' | translate"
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
      @if (store.dashboard(); as dashboard) {
        <div class="kpi-grid" data-test="kpis">
          <nz-card nzSize="small" data-test="kpi-ours">
            <nz-statistic
              [nzTitle]="'CONSIGNMENT.UI.kpi_our_stock' | translate"
              [nzValue]="(dashboard.our_stock_at_third_parties_value | number: '1.2-2') ?? ''"
              [nzSuffix]="dashboard.currency"
            ></nz-statistic>
            <p class="hint">{{ 'CONSIGNMENT.UI.kpi_our_stock_hint' | translate }}</p>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-theirs">
            <nz-statistic
              [nzTitle]="'CONSIGNMENT.UI.kpi_supplier_stock' | translate"
              [nzValue]="
                (dashboard.third_party_stock_at_our_premises_value | number: '1.2-2') ?? ''
              "
              [nzSuffix]="dashboard.currency"
            ></nz-statistic>
            <p class="hint">{{ 'CONSIGNMENT.UI.kpi_supplier_stock_hint' | translate }}</p>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.warn]="dashboard.expiring_soon_count > 0"
            data-test="kpi-expiring"
          >
            <nz-statistic
              [nzTitle]="'CONSIGNMENT.UI.kpi_expiring' | translate"
              [nzValue]="dashboard.expiring_soon_count"
            ></nz-statistic>
            <p class="hint">
              {{ dashboard.expiring_soon_value | number: '1.2-2' }} {{ dashboard.currency }}
            </p>
          </nz-card>
          <nz-card
            nzSize="small"
            [class.danger]="dashboard.overdue_count > 0"
            data-test="kpi-overdue"
          >
            <nz-statistic
              [nzTitle]="'CONSIGNMENT.UI.kpi_overdue' | translate"
              [nzValue]="dashboard.overdue_count"
            ></nz-statistic>
            <p class="hint">
              {{
                'CONSIGNMENT.UI.kpi_auto_invoiced'
                  | translate: { count: dashboard.auto_invoiced_count }
              }}
            </p>
          </nz-card>
        </div>
      }
    </nz-spin>

    <nz-tabs>
      <nz-tab [nzTitle]="'CONSIGNMENT.UI.tab_outbound' | translate">
        <ng-template nz-tab>
          <app-consignment-lots-panel direction="outbound_at_customer" (changed)="store.load()" />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'CONSIGNMENT.UI.tab_inbound' | translate">
        <ng-template nz-tab>
          <app-consignment-lots-panel direction="inbound_from_supplier" (changed)="store.load()" />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'CONSIGNMENT.UI.tab_all' | translate">
        <ng-template nz-tab>
          <app-consignment-lots-panel [showFilters]="true" (changed)="store.load()" />
        </ng-template>
      </nz-tab>
    </nz-tabs>
  `,
})
export class ConsignmentDashboardComponent implements OnInit {
  protected readonly store = inject(ConsignmentDashboardStore);

  ngOnInit(): void {
    void this.store.load();
  }
}
