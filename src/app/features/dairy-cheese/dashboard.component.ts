import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { DashboardStore } from './dashboard.store';
import { enumKey, statusColor, toNumber } from './dairy-cheese.util';
import { TrendChartComponent } from './trend-chart.component';

/**
 * Dairy dashboard (Mod 298): today's milk intake, average fat, protein and somatic cells, the active vat batches, the cellar
 * occupancy (wheels and kilos after the weight loss), the upcoming care tasks and the SIAN / DBMilch.ch filing deadlines.
 */
@Component({
  selector: 'app-dairy-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    PageHeaderComponent,
    RouterLink,
    TrendChartComponent,
    TranslatePipe,
    NzAlertModule,
    NzCardModule,
    NzEmptyModule,
    NzProgressModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [DashboardStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.DAIRY_DASHBOARD' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.kpis(); as kpis) {
        @if (kpis.positive_inhibitor_alerts > 0) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="'DAIRY.DASHBOARD.INHIBITOR_ALERT' | translate"
            [nzDescription]="
              'DAIRY.DASHBOARD.INHIBITOR_ALERT_DETAIL'
                | translate: { count: kpis.positive_inhibitor_alerts }
            "
          ></nz-alert>
        }

        <div class="kpis">
          <nz-card nzSize="small">
            <nz-statistic
              [nzValue]="(kpis.milk_today_liters | number: '1.0-0') ?? ''"
              [nzTitle]="'DAIRY.KPI.MILK_TODAY_LITERS' | translate"
            ></nz-statistic>
            <span class="sub">{{ kpis.milk_today_kg | number: '1.0-0' }} kg</span>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzValue]="'' + kpis.deliveries_today"
              [nzTitle]="'DAIRY.KPI.DELIVERIES_TODAY' | translate"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzValue]="(kpis.avg_fat_pct | number: '1.2-2') ?? ''"
              nzSuffix="%"
              [nzTitle]="'DAIRY.KPI.AVG_FAT' | translate"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzValue]="(kpis.avg_protein_pct | number: '1.2-2') ?? ''"
              nzSuffix="%"
              [nzTitle]="'DAIRY.KPI.AVG_PROTEIN' | translate"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzValue]="(kpis.avg_scc | number: '1.0-0') ?? ''"
              [nzTitle]="'DAIRY.KPI.AVG_SCC' | translate"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzValue]="'' + kpis.active_vat_batches"
              [nzTitle]="'DAIRY.KPI.ACTIVE_VAT_BATCHES' | translate"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzValue]="'' + kpis.cellar_wheels"
              [nzTitle]="'DAIRY.KPI.CELLAR_WHEELS' | translate"
            ></nz-statistic>
            <span class="sub">{{ kpis.cellar_current_kg | number: '1.0-0' }} kg</span>
          </nz-card>
          <nz-card nzSize="small">
            <span class="sub">{{ 'DAIRY.KPI.OCCUPANCY' | translate }}</span>
            <nz-progress [nzPercent]="occupancy()" nzSize="small"></nz-progress>
            <span class="sub"
              >{{ kpis.cellar_wheels }} / {{ kpis.cellar_capacity_wheels }}
              {{ 'DAIRY.KPI.WHEELS' | translate }}</span
            >
          </nz-card>
        </div>

        <div class="grid">
          <nz-card [nzTitle]="'DAIRY.DASHBOARD.TRENDS' | translate" nzSize="small">
            @if (store.trends().length > 0) {
              <div class="trend">
                <span class="sub">{{ 'DAIRY.KPI.MILK_TODAY_LITERS' | translate }}</span>
                <app-dairy-trend-chart
                  [values]="liters()"
                  [label]="'DAIRY.KPI.MILK_TODAY_LITERS' | translate"
                ></app-dairy-trend-chart>
              </div>
              <div class="trend">
                <span class="sub">{{ 'DAIRY.KPI.AVG_FAT' | translate }}</span>
                <app-dairy-trend-chart
                  [values]="fat()"
                  color="#fa8c16"
                  [label]="'DAIRY.KPI.AVG_FAT' | translate"
                ></app-dairy-trend-chart>
              </div>
              <div class="trend">
                <span class="sub">{{ 'DAIRY.KPI.AVG_PROTEIN' | translate }}</span>
                <app-dairy-trend-chart
                  [values]="protein()"
                  color="#52c41a"
                  [label]="'DAIRY.KPI.AVG_PROTEIN' | translate"
                ></app-dairy-trend-chart>
              </div>
              <div class="trend">
                <span class="sub">{{ 'DAIRY.KPI.AVG_SCC' | translate }}</span>
                <app-dairy-trend-chart
                  [values]="scc()"
                  color="#f5222d"
                  [label]="'DAIRY.KPI.AVG_SCC' | translate"
                ></app-dairy-trend-chart>
              </div>
            } @else {
              <nz-empty></nz-empty>
            }
          </nz-card>

          <div class="column">
            <nz-card
              [nzTitle]="'DAIRY.DASHBOARD.UPCOMING_CARE' | translate"
              nzSize="small"
              [nzExtra]="careExtra"
            >
              @if (store.upcomingCare().length > 0) {
                <nz-table
                  #careTable
                  nzSize="small"
                  [nzData]="store.upcomingCare()"
                  [nzShowPagination]="false"
                >
                  <thead>
                    <tr>
                      <th>{{ 'DAIRY.FIELD.CARE_TYPE' | translate }}</th>
                      <th>{{ 'DAIRY.FIELD.SCOPE' | translate }}</th>
                      <th>{{ 'DAIRY.FIELD.SCHEDULED_FOR' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (care of careTable.data; track care.id) {
                      <tr>
                        <td>
                          {{ careKey(care.care_type) | translate }}
                          @if (care.is_overdue) {
                            <nz-tag nzColor="red">{{ 'DAIRY.FIELD.OVERDUE' | translate }}</nz-tag>
                          }
                        </td>
                        <td>{{ scopeKey(care.scope) | translate }}</td>
                        <td>{{ care.scheduled_for }}</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              } @else {
                <nz-empty [nzNotFoundContent]="'DAIRY.DASHBOARD.NO_CARE' | translate"></nz-empty>
              }
            </nz-card>
            <ng-template #careExtra>
              @if ((store.data()?.overdue_care_count ?? 0) > 0) {
                <a routerLink="/dairy-cheese/cellar">
                  <nz-tag nzColor="red">
                    {{
                      'DAIRY.DASHBOARD.OVERDUE_COUNT'
                        | translate: { count: store.data()?.overdue_care_count ?? 0 }
                    }}
                  </nz-tag>
                </a>
              }
            </ng-template>

            <nz-card [nzTitle]="'DAIRY.DASHBOARD.DEADLINES' | translate" nzSize="small">
              @if (store.deadlines().length > 0) {
                <nz-table
                  #deadlineTable
                  nzSize="small"
                  [nzData]="store.deadlines()"
                  [nzShowPagination]="false"
                >
                  <thead>
                    <tr>
                      <th>{{ 'DAIRY.FIELD.AUTHORITY' | translate }}</th>
                      <th>{{ 'DAIRY.FIELD.PERIOD' | translate }}</th>
                      <th>{{ 'DAIRY.FIELD.DUE_DATE' | translate }}</th>
                      <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (
                      deadline of deadlineTable.data;
                      track deadline.authority + deadline.period
                    ) {
                      <tr>
                        <td>{{ authorityKey(deadline.authority) | translate }}</td>
                        <td>{{ deadline.period }}</td>
                        <td>
                          {{ deadline.due_date }}
                          <nz-tag
                            [nzColor]="
                              deadline.days_left < 0
                                ? 'red'
                                : deadline.days_left <= 5
                                  ? 'orange'
                                  : 'default'
                            "
                          >
                            {{
                              'DAIRY.DASHBOARD.DAYS_LEFT' | translate: { days: deadline.days_left }
                            }}
                          </nz-tag>
                        </td>
                        <td>
                          <nz-tag [nzColor]="color(deadline.status)">{{
                            deadlineStatusKey(deadline.status) | translate
                          }}</nz-tag>
                        </td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              } @else {
                <nz-empty
                  [nzNotFoundContent]="'DAIRY.DASHBOARD.NO_DEADLINES' | translate"
                ></nz-empty>
              }
            </nz-card>
          </div>
        </div>
      } @else if (!store.loading()) {
        <nz-empty></nz-empty>
      }
    </nz-spin>
  `,
  styles: `
    .feedback {
      margin-bottom: 12px;
    }

    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }

    .sub {
      font-size: 12px;
      color: var(--ant-text-color-secondary, #595959);
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 16px;
    }

    .column {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .trend {
      margin-bottom: 8px;
    }
  `,
})
export class DashboardComponent implements OnInit {
  readonly store = inject(DashboardStore);

  protected readonly occupancy = computed(() =>
    Math.min(100, Math.round(toNumber(this.store.kpis()?.occupancy_pct) ?? 0)),
  );
  protected readonly liters = computed(() =>
    this.store.trends().map((point) => toNumber(point.liters) ?? 0),
  );
  protected readonly fat = computed(() =>
    this.store.trends().map((point) => toNumber(point.fat_pct) ?? 0),
  );
  protected readonly protein = computed(() =>
    this.store.trends().map((point) => toNumber(point.protein_pct) ?? 0),
  );
  protected readonly scc = computed(() =>
    this.store.trends().map((point) => toNumber(point.scc) ?? 0),
  );

  ngOnInit(): void {
    void this.store.load();
  }

  protected careKey(type: string): string {
    return enumKey('care_type', type);
  }

  protected scopeKey(scope: string): string {
    return enumKey('care_scope', scope);
  }

  protected authorityKey(authority: string): string {
    return enumKey('authority', authority);
  }

  protected deadlineStatusKey(status: string): string {
    return enumKey('deadline_status', status);
  }

  protected color(status: string): string {
    return statusColor(status);
  }
}
