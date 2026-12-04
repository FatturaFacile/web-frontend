import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsDashboardStore } from './workshop-tire-shop.stores';
import { feedbackOf, T, WtsFeedback } from './workshop-tire-shop.util';
import { WtsFeedbackComponent } from './wts-feedback.component';

interface Tile {
  key: string;
  value: number;
  route: string;
  alert: boolean;
}

/** The entry page of the vertical: the counters of the day and the shortcuts to every screen, plus the one-click set-up of bays and rack. */
@Component({
  selector: 'app-wts-dashboard',
  imports: [
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzSpinModule,
    NzStatisticModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsFeedbackComponent,
  ],
  providers: [WtsDashboardStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_DASHBOARD' | translate">
      <div header-actions>
        <button
          nz-button
          type="button"
          data-test="provision"
          [disabled]="store.loading()"
          (click)="provision()"
        >
          {{ T + '.btn.provision' | translate }}
        </button>
        <button nz-button type="button" data-test="dashboard-refresh" (click)="store.load()">
          {{ T + '.btn.refresh' | translate }}
        </button>
      </div>
    </app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>

    <nz-spin [nzSpinning]="store.loading()">
      <div class="kpi-grid" data-test="tiles">
        @for (tile of tiles(); track tile.key) {
          <a
            class="tile"
            [routerLink]="tile.route"
            [class.alert]="tile.alert"
            [attr.data-test]="'tile-' + tile.key"
          >
            <nz-card nzSize="small">
              <nz-statistic
                [nzTitle]="T + '.dashboard.' + tile.key | translate"
                [nzValue]="tile.value"
              ></nz-statistic>
            </nz-card>
          </a>
        }
      </div>
      @if (store.dashboard()?.last_campaign_run; as run) {
        <p class="hint" data-test="last-run">
          {{ T + '.dashboard.lastRun' | translate: { sent: run.dispatched, failed: run.failed } }} ·
          {{ run.run_date }}
        </p>
      }
    </nz-spin>

    <h3 class="section-title">{{ T + '.dashboard.title' | translate }}</h3>
    <div class="actions" data-test="shortcuts">
      @for (link of links; track link.route) {
        <a nz-button [routerLink]="link.route">{{ link.nav | translate }}</a>
      }
    </div>
  `,
})
export class WtsDashboardComponent implements OnInit {
  protected readonly store = inject(WtsDashboardStore);

  protected readonly T = T;
  protected readonly feedback = signal<WtsFeedback | null>(null);
  protected readonly links = [
    { nav: 'NAV.WTS_VEHICLES', route: '/workshop-tire-shop/vehicles' },
    { nav: 'NAV.WTS_TIRE_HOTEL', route: '/workshop-tire-shop/tire-hotel' },
    { nav: 'NAV.WTS_WAREHOUSE_MAP', route: '/workshop-tire-shop/warehouse-map' },
    { nav: 'NAV.WTS_PICKING', route: '/workshop-tire-shop/picking' },
    { nav: 'NAV.WTS_PLANNER', route: '/workshop-tire-shop/planner' },
    { nav: 'NAV.WTS_WORK_ORDERS', route: '/workshop-tire-shop/work-orders' },
    { nav: 'NAV.WTS_CAMPAIGNS', route: '/workshop-tire-shop/campaigns' },
    { nav: 'NAV.WTS_BOOKING', route: '/workshop-tire-shop/booking' },
    { nav: 'NAV.WTS_TARIFFS', route: '/workshop-tire-shop/tariffs' },
  ];

  protected readonly tiles = computed<Tile[]>(() => {
    const d = this.store.dashboard();
    if (!d) {
      return [];
    }
    const base = '/workshop-tire-shop';
    return [
      { key: 'vehicles', value: d.vehicles, route: `${base}/vehicles`, alert: false },
      {
        key: 'inspectionsDue',
        value: d.inspections_due_30_days,
        route: `${base}/vehicles`,
        alert: false,
      },
      {
        key: 'inspectionsOverdue',
        value: d.inspections_overdue,
        route: `${base}/vehicles`,
        alert: d.inspections_overdue > 0,
      },
      {
        key: 'deposits',
        value: d.deposits_in_warehouse,
        route: `${base}/tire-hotel`,
        alert: false,
      },
      { key: 'pickingQueue', value: d.picking_queue, route: `${base}/picking`, alert: false },
      { key: 'openOrders', value: d.open_work_orders, route: `${base}/work-orders`, alert: false },
      {
        key: 'appointmentsToday',
        value: d.appointments_today,
        route: `${base}/planner`,
        alert: false,
      },
      {
        key: 'toInvoice',
        value: d.to_invoice,
        route: `${base}/work-orders`,
        alert: d.to_invoice > 0,
      },
    ];
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected async provision(): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.provision(), `${T}.message.provisioned`));
  }
}
