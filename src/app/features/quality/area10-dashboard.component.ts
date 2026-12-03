import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Area10Dashboard, Area10ApiService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';

interface QuickAction {
  readonly labelKey: string;
  readonly route: string;
}

/** Area 10 executive dashboard: quality and maintenance indicators, alerts and quick actions. */
@Component({
  selector: 'app-area10-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ['.toolbar { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; } .stats-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; margin-bottom: 16px; } .alert-row { padding: 4px 0; }'],
  imports: [
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzSkeletonModule,
    NzStatisticModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'AREA10.DASHBOARD_TITLE' | translate" [subtitle]="'AREA10.DASHBOARD_SUBTITLE' | translate" />

    <div class="toolbar">
      @for (action of actions; track action.route) {
        <a nz-button [routerLink]="action.route">{{ action.labelKey | translate }}</a>
      }
    </div>

    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'AREA10.LOAD_ERROR' | translate" />
    } @else if (loading()) {
      <nz-card class="main-card"><nz-skeleton [nzActive]="true" /></nz-card>
    } @else if (data(); as d) {
      <h3>{{ 'AREA10.SECTION_QMS' | translate }}</h3>
      <div class="stats-grid">
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_FPY' | translate" [nzValue]="d.qms.fpy_percent ?? '-'" nzSuffix="%" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_NCR_MINOR' | translate" [nzValue]="d.qms.open_ncr_by_severity.minor" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_NCR_MAJOR' | translate" [nzValue]="d.qms.open_ncr_by_severity.major" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_NCR_CRITICAL' | translate" [nzValue]="d.qms.open_ncr_by_severity.critical" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_COPQ_CHF' | translate" [nzValue]="d.qms.copq.CHF" nzSuffix="CHF" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_COPQ_EUR' | translate" [nzValue]="d.qms.copq.EUR" nzSuffix="EUR" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_ON_TIME_CLOSURE' | translate" [nzValue]="d.qms.on_time_closure_rate ?? '-'" nzSuffix="%" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_OVERDUE_CALIBRATIONS' | translate" [nzValue]="d.qms.overdue_calibrations" /></nz-card>
      </div>

      <h3>{{ 'AREA10.SECTION_EAM' | translate }}</h3>
      <div class="stats-grid">
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_PM_COMPLIANCE' | translate" [nzValue]="d.eam.pm_compliance_percent ?? '-'" nzSuffix="%" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_MTTR' | translate" [nzValue]="d.eam.mttr_hours ?? '-'" nzSuffix="h" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_MTBF' | translate" [nzValue]="d.eam.mtbf_days ?? '-'" nzSuffix="d" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_OPEN_BREAKDOWNS' | translate" [nzValue]="d.eam.open_breakdown_work_orders" /></nz-card>
        <nz-card nzSize="small"><nz-statistic [nzTitle]="'AREA10.KPI_MAINTENANCE_COST' | translate" [nzValue]="d.eam.total_maintenance_cost" /></nz-card>
      </div>

      <div class="stats-grid alerts-grid">
        <nz-card nzSize="small" [nzTitle]="'AREA10.ALERT_OVERDUE_CAPA' | translate">
          @for (item of d.alerts.overdue_capa; track item.id) {
            <div class="alert-row"><nz-tag nzColor="red">{{ item.due_date }}</nz-tag> {{ item.description }}</div>
          } @empty {
            <nz-empty nzNotFoundImage="simple" />
          }
        </nz-card>
        <nz-card nzSize="small" [nzTitle]="'AREA10.ALERT_OVERDUE_CALIBRATIONS' | translate">
          @for (item of d.alerts.overdue_calibrations; track item.id) {
            <div class="alert-row"><nz-tag nzColor="red">{{ item.next_due_on }}</nz-tag> {{ item.code }} - {{ item.name }}</div>
          } @empty {
            <nz-empty nzNotFoundImage="simple" />
          }
        </nz-card>
        <nz-card nzSize="small" [nzTitle]="'AREA10.ALERT_UPCOMING_PM' | translate">
          @for (item of d.alerts.upcoming_preventive; track item.id) {
            <div class="alert-row"><nz-tag nzColor="blue">{{ item.next_due_date }}</nz-tag> {{ item.name }}</div>
          } @empty {
            <nz-empty nzNotFoundImage="simple" />
          }
        </nz-card>
      </div>
    }
  `,
})
export class Area10DashboardComponent implements OnInit {
  private readonly api = inject(Area10ApiService);

  readonly data = signal<Area10Dashboard | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);

  readonly actions: readonly QuickAction[] = [
    { labelKey: 'AREA10.ACTION_INSPECTIONS', route: '/quality/inspections' },
    { labelKey: 'AREA10.ACTION_EIGHT_D', route: '/quality/eight-d' },
    { labelKey: 'AREA10.ACTION_NONCONFORMITIES', route: '/quality/ncrs' },
    { labelKey: 'AREA10.ACTION_INSTRUMENTS', route: '/quality/instruments' },
    { labelKey: 'AREA10.ACTION_MAINTENANCE', route: '/cmms/work-orders' },
  ];

  ngOnInit(): void {
    this.api.getDashboard().subscribe({
      next: (response) => {
        this.data.set(response.data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }
}
