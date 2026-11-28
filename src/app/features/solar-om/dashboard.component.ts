import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { SoCountry, SoPlantType, SoSlaStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SOLAR_OM_STYLES } from './solar-om.styles';
import { SolarOmStore } from './solar-om.store';
import { complianceColor, percent, slaColor } from './solar-om.util';

/**
 * Solar O&M control room (Mod 397): the managed MWp and BESS MWh, the portfolio weighted performance ratio (IEC 61724-1), the
 * contractual availability against the guarantee, the lost production and its opportunity cost, the active alerts and the next
 * regulatory deadlines, with a portfolio table filtered by country, plant type, SLA status and soiling alert.
 */
@Component({
  selector: 'app-solar-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    NzTimelineModule,
  ],
  providers: [SolarOmStore],
  styles: [SOLAR_OM_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.SOLAR_OM_DASHBOARD' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.portfolio(); as portfolio) {
        <div class="summary" data-testid="kpis">
          <nz-card nzSize="small" class="stat">
            <nz-statistic
              [nzTitle]="'solarOm.kpi.managedMwp' | translate"
              [nzValue]="portfolio.kpis.managed_mwp"
              nzSuffix="MWp"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" class="stat">
            <nz-statistic
              [nzTitle]="'solarOm.kpi.bessMwh' | translate"
              [nzValue]="portfolio.kpis.bess_mwh"
              nzSuffix="MWh"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" class="stat">
            <nz-statistic
              [nzTitle]="'solarOm.kpi.weightedPr' | translate"
              [nzValue]="pr(portfolio.kpis.weighted_pr)"
              nzSuffix="%"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" class="stat" [class.danger]="portfolio.kpis.plants_below_sla > 0">
            <nz-statistic
              [nzTitle]="'solarOm.kpi.availability' | translate"
              [nzValue]="pr(portfolio.kpis.availability_percent)"
              nzSuffix="%"
            ></nz-statistic>
            @if (portfolio.kpis.plants_below_sla > 0) {
              <nz-tag nzColor="red" data-testid="below-sla">
                {{ 'solarOm.kpi.belowSla' | translate: { count: portfolio.kpis.plants_below_sla } }}
              </nz-tag>
            }
          </nz-card>
          <nz-card
            nzSize="small"
            class="stat"
            [class.warn]="portfolio.kpis.lost_production_kwh > 0"
          >
            <nz-statistic
              [nzTitle]="'solarOm.kpi.lostProduction' | translate"
              [nzValue]="portfolio.kpis.lost_production_kwh"
              nzSuffix="kWh"
            ></nz-statistic>
            @for (entry of costs(portfolio.kpis.lost_production_cost); track entry.currency) {
              <nz-tag nzColor="orange">{{ entry.amount }} {{ entry.currency }}</nz-tag>
            }
          </nz-card>
          <nz-card nzSize="small" class="stat" [class.danger]="portfolio.kpis.active_alerts > 0">
            <nz-statistic
              [nzTitle]="'solarOm.kpi.activeAlerts' | translate"
              [nzValue]="portfolio.kpis.active_alerts"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" class="stat" [class.warn]="portfolio.kpis.critical_deadlines > 0">
            <nz-statistic
              [nzTitle]="'solarOm.kpi.deadlines' | translate"
              [nzValue]="portfolio.kpis.critical_deadlines"
            ></nz-statistic>
          </nz-card>
        </div>

        <div class="toolbar">
          <label class="field">
            <span>{{ 'solarOm.field.country' | translate }}</span>
            <nz-select
              nzAllowClear
              [ngModel]="country()"
              (ngModelChange)="country.set($event ?? null)"
            >
              @for (value of store.lookups()?.country ?? []; track value) {
                <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'solarOm.field.plantType' | translate }}</span>
            <nz-select
              nzAllowClear
              [ngModel]="plantType()"
              (ngModelChange)="plantType.set($event ?? null)"
            >
              @for (value of store.lookups()?.plant_type ?? []; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'solarOm.plantType.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'solarOm.field.slaStatus' | translate }}</span>
            <nz-select
              nzAllowClear
              [ngModel]="slaStatus()"
              (ngModelChange)="slaStatus.set($event ?? null)"
            >
              @for (value of slaStatuses; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'solarOm.slaStatus.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-checkbox [ngModel]="soilingOnly()" (ngModelChange)="soilingOnly.set($event)">
            {{ 'solarOm.field.soilingAlert' | translate }}
          </label>
          <button nz-button nzType="primary" type="button" (click)="apply()">
            {{ 'solarOm.action.apply' | translate }}
          </button>
        </div>

        <nz-table
          #table
          nzSize="small"
          [nzData]="portfolio.plants"
          [nzPageSize]="20"
          data-testid="plants"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'solarOm.field.code' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.name' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.country' | translate }}</th>
              <th scope="col">{{ 'solarOm.field.plantType' | translate }}</th>
              <th scope="col">kWp</th>
              <th scope="col">{{ 'solarOm.column.pr' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.availability' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.sla' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.lostProduction' | translate }}</th>
              <th scope="col">{{ 'solarOm.column.alerts' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (plant of table.data; track plant.id) {
              <tr>
                <td>
                  <a [routerLink]="['/solar-om/twin']" [queryParams]="{ plant: plant.id }">{{
                    plant.code
                  }}</a>
                </td>
                <td>{{ plant.name }}</td>
                <td>{{ plant.country }}</td>
                <td>{{ 'solarOm.plantType.' + plant.plant_type | translate }}</td>
                <td>{{ plant.nominal_power_kwp }}</td>
                <td>{{ pct(plant.performance_ratio) }}</td>
                <td>
                  @if (plant.availability_percent !== null) {
                    <nz-progress
                      nzSize="small"
                      [nzPercent]="plant.availability_percent"
                      [nzStatus]="plant.sla_status === 'below' ? 'exception' : 'success'"
                      [nzFormat]="noFormat"
                    ></nz-progress>
                    {{ pct(plant.availability_percent) }}
                  } @else {
                    —
                  }
                </td>
                <td>
                  <nz-tag [nzColor]="slaColor(plant.sla_status)">
                    {{ 'solarOm.slaStatus.' + plant.sla_status | translate }}
                  </nz-tag>
                </td>
                <td>
                  {{ plant.lost_production_kwh }} kWh · {{ plant.lost_production_cost }}
                  {{ plant.currency }}
                </td>
                <td>
                  @if (plant.soiling_alert) {
                    <nz-tag nzColor="gold">{{ 'solarOm.badge.soiling' | translate }}</nz-tag>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <h3 class="section">{{ 'solarOm.section.deadlines' | translate }}</h3>
        @if (portfolio.deadlines.length === 0) {
          <nz-empty [nzNotFoundContent]="'solarOm.empty.deadlines' | translate"></nz-empty>
        } @else {
          <nz-timeline data-testid="deadlines">
            @for (deadline of portfolio.deadlines; track deadline.id) {
              <nz-timeline-item [nzColor]="deadline.status === 'overdue' ? 'red' : 'orange'">
                <nz-tag [nzColor]="complianceColor(deadline.status)">
                  {{ 'solarOm.complianceStatus.' + deadline.status | translate }}
                </nz-tag>
                {{ 'solarOm.complianceType.' + deadline.compliance_type | translate }} —
                {{ deadline.plant_code }} —
                {{ deadline.due_date }}
                ({{
                  'solarOm.countdown.' + (deadline.days_left < 0 ? 'overdue' : 'left')
                    | translate: { days: abs(deadline.days_left) }
                }})
              </nz-timeline-item>
            }
          </nz-timeline>
        }
      }
    </nz-spin>
  `,
})
export class DashboardComponent implements OnInit {
  protected readonly store = inject(SolarOmStore);

  protected readonly country = signal<SoCountry | null>(null);
  protected readonly plantType = signal<SoPlantType | null>(null);
  protected readonly slaStatus = signal<SoSlaStatus | null>(null);
  protected readonly soilingOnly = signal(false);
  protected readonly slaStatuses: SoSlaStatus[] = ['ok', 'below', 'no_data'];
  protected readonly slaColor = slaColor;
  protected readonly complianceColor = complianceColor;
  protected readonly noFormat = (): string => '';

  async ngOnInit(): Promise<void> {
    await this.store.loadLookups();
    await this.apply();
  }

  protected apply(): Promise<void> {
    return this.store.loadPortfolio({
      country: this.country(),
      plant_type: this.plantType(),
      sla_status: this.slaStatus(),
      soiling_alert: this.soilingOnly(),
    });
  }

  protected pr(value: number | null): number | string {
    return value === null ? '—' : value;
  }

  protected pct(value: number | null): string {
    return percent(value, 1);
  }

  protected abs(value: number): number {
    return Math.abs(value);
  }

  protected costs(map: Record<string, number>): { currency: string; amount: number }[] {
    return Object.entries(map).map(([currency, amount]) => ({ currency, amount }));
  }
}
