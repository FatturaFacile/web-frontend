import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  DEFAULT_TELEWORK_THRESHOLDS,
  FrontierCrossBorderApiService,
  I18nService,
  TeleworkDashboard,
  TeleworkLevel,
  TeleworkWorker,
  teleworkLevelColor,
  teleworkLevelTagColor,
} from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { reportHttpError } from '../shared/hr-http.util';
import { TeleworkDrawerComponent } from './telework-drawer.component';

type LevelFilter = TeleworkLevel | 'all';

/** HR dashboard of the 25% cross-border teleworking threshold: KPIs, a filterable table and the drawer of a worker. */
@Component({
  selector: 'app-telework-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzGridModule,
    NzInputModule,
    NzProgressModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
    TeleworkDrawerComponent,
  ],
  template: `
    @if (dashboard(); as d) {
      <div nz-row [nzGutter]="16" class="mb-3">
        <div nz-col [nzXs]="12" [nzMd]="4">
          <nz-card><nz-statistic [nzTitle]="'xborder.kpi.total' | translate" [nzValue]="d.kpis.total_frontier_workers" /></nz-card>
        </div>
        <div nz-col [nzXs]="12" [nzMd]="4">
          <nz-card><nz-statistic [nzTitle]="'xborder.kpi.old' | translate" [nzValue]="d.kpis.old_regime" /></nz-card>
        </div>
        <div nz-col [nzXs]="12" [nzMd]="4">
          <nz-card><nz-statistic [nzTitle]="'xborder.kpi.new' | translate" [nzValue]="d.kpis.new_regime" /></nz-card>
        </div>
        <div nz-col [nzXs]="12" [nzMd]="4">
          <nz-card><nz-statistic [nzTitle]="'xborder.kpi.warning' | translate" [nzValue]="d.kpis.warning_zone" [nzValueStyle]="{ color: warnColor }" /></nz-card>
        </div>
        <div nz-col [nzXs]="12" [nzMd]="4">
          <nz-card><nz-statistic [nzTitle]="'xborder.kpi.atRisk' | translate" [nzValue]="d.kpis.at_risk" [nzValueStyle]="{ color: criticalColor }" /></nz-card>
        </div>
        <div nz-col [nzXs]="12" [nzMd]="4">
          <nz-card><nz-statistic [nzTitle]="'xborder.kpi.breached' | translate" [nzValue]="d.kpis.breached" [nzValueStyle]="{ color: breachColor }" /></nz-card>
        </div>
      </div>

      @if (d.kpis.breached > 0) {
        <nz-alert class="mb-3" nzType="error" nzShowIcon [nzMessage]="'xborder.telework.breachAlert' | translate" [nzDescription]="'xborder.telework.breachAlertHint' | translate" />
      }

      <div class="mb-3 flex gap-2">
        <input nz-input class="w-field-lg" [ngModel]="search()" (ngModelChange)="search.set($event)" [placeholder]="'xborder.telework.search' | translate" />
        <nz-select class="w-field-md" [ngModel]="levelFilter()" (ngModelChange)="levelFilter.set($event)">
          <nz-option nzValue="all" [nzLabel]="'xborder.telework.allLevels' | translate" />
          @for (level of levels; track level) {
            <nz-option [nzValue]="level" [nzLabel]="'xborder.code.' + level | translate" />
          }
        </nz-select>
      </div>

      <nz-table #table [nzData]="rows()" [nzFrontPagination]="true" [nzPageSize]="15" nzSize="small">
        <thead>
          <tr>
            <th [nzSortFn]="byName">{{ 'xborder.col.employee' | translate }}</th>
            <th>{{ 'xborder.col.regime' | translate }}</th>
            <th [nzSortFn]="byAllowed">{{ 'xborder.col.allowedDays' | translate }}</th>
            <th [nzSortFn]="byRemote">{{ 'xborder.col.usedDays' | translate }}</th>
            <th [nzSortFn]="byRemaining">{{ 'xborder.col.remainingDays' | translate }}</th>
            <th [nzSortFn]="byRatio">{{ 'xborder.col.ratio' | translate }}</th>
            <th>{{ 'xborder.col.level' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (w of table.data; track w.employee_id) {
            <tr>
              <td>{{ w.employee_name }}</td>
              <td>
                @if (w.regime) {
                  <nz-tag>{{ 'xborder.code.' + w.regime | translate }}</nz-tag>
                }
              </td>
              <td>{{ w.allowed_remote_days }}</td>
              <td>{{ w.remote_days }}</td>
              <td>{{ w.remaining_remote_days }}</td>
              <td class="w-field-lg">
                <nz-progress
                  [nzPercent]="progressPercent(w)"
                  [nzStrokeColor]="color(w.level)"
                  [nzFormat]="format"
                  nzSize="small"
                />
                <small>{{ w.remote_ratio_percent }}% → {{ w.projected_ratio_percent }}%</small>
              </td>
              <td><nz-tag [nzColor]="tagColor(w.level)">{{ 'xborder.code.' + w.level | translate }}</nz-tag></td>
              <td>
                <button nz-button nzSize="small" (click)="selected.set(w)">{{ 'xborder.telework.inspect' | translate }}</button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    }

    <app-telework-drawer
      [worker]="selected()"
      [year]="year()"
      [canWrite]="canWrite()"
      (closed)="selected.set(null)"
      (changed)="load()"
    />
  `,
})
export class TeleworkDashboardComponent {
  readonly year = input.required<number>();
  readonly canWrite = input(false);

  private readonly api = inject(FrontierCrossBorderApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly dashboard = signal<TeleworkDashboard | null>(null);
  protected readonly selected = signal<TeleworkWorker | null>(null);
  protected readonly search = signal('');
  protected readonly levelFilter = signal<LevelFilter>('all');
  protected readonly levels: TeleworkLevel[] = ['ok', 'warning', 'critical', 'breach'];
  protected readonly warnColor = teleworkLevelColor('warning');
  protected readonly criticalColor = teleworkLevelColor('critical');
  protected readonly breachColor = teleworkLevelColor('breach');

  protected readonly rows = computed(() => {
    const needle = this.search().trim().toLowerCase();
    const level = this.levelFilter();
    return (this.dashboard()?.workers ?? []).filter(
      (w) => (level === 'all' || w.level === level) && (needle === '' || w.employee_name.toLowerCase().includes(needle)),
    );
  });

  protected readonly format = (percent: number): string => `${percent}%`;
  protected readonly byName = (a: TeleworkWorker, b: TeleworkWorker): number => a.employee_name.localeCompare(b.employee_name);
  protected readonly byAllowed = (a: TeleworkWorker, b: TeleworkWorker): number => a.allowed_remote_days - b.allowed_remote_days;
  protected readonly byRemote = (a: TeleworkWorker, b: TeleworkWorker): number => a.remote_days - b.remote_days;
  protected readonly byRemaining = (a: TeleworkWorker, b: TeleworkWorker): number => a.remaining_remote_days - b.remaining_remote_days;
  protected readonly byRatio = (a: TeleworkWorker, b: TeleworkWorker): number => a.remote_ratio_percent - b.remote_ratio_percent;

  constructor() {
    effect(() => {
      this.year();
      this.load();
    });
  }

  load(): void {
    this.api.getTeleworkDashboard(this.year()).subscribe({
      next: (res) => {
        if (res.data?.kpis && Array.isArray(res.data.workers)) {
          this.dashboard.set({ ...res.data, thresholds: res.data.thresholds ?? DEFAULT_TELEWORK_THRESHOLDS });
        }
      },
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  /** The bar is scaled on the breach threshold: a full bar is the 25% limit. */
  protected progressPercent(worker: TeleworkWorker): number {
    const breach = this.dashboard()?.thresholds.breach ?? DEFAULT_TELEWORK_THRESHOLDS.breach;
    return Math.min(100, Math.round((worker.remote_ratio_percent / breach) * 100));
  }

  protected color(level: TeleworkLevel): string {
    return teleworkLevelColor(level);
  }

  protected tagColor(level: TeleworkLevel): string {
    return teleworkLevelTagColor(level);
  }
}
