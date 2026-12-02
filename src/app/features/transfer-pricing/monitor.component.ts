import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  TpIndicatorResult,
  TpMonitorEntry,
  TpPosition,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MonitorStore } from './monitor.store';
import {
  corridorGeometry,
  CorridorGeometry,
  corridorStatusColor,
  formatIndicator,
  isOutOfRange,
  toNumber,
  TRANSFER_PRICING_MODULE,
} from './transfer-pricing.util';

interface Calculator {
  entry: TpMonitorEntry;
  indicator: TpIndicatorResult;
}

/**
 * OECD arm's length corridor monitor (Mod 226): for every active agreement the year-to-date and projected profit level indicators (ROS, net cost plus, Berry
 * ratio, ROCE) against the min - Q1 - median - Q3 - max corridor of the benchmark study, alerts for the entities outside the interquartile range, and the
 * year-end transfer pricing adjustment calculator that brings the entity back to the median with a one-click adjustment run.
 */
@Component({
  selector: 'app-tp-monitor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzSpinModule,
    NzStatisticModule,
    NzTagModule,
  ],
  providers: [MonitorStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.TP_MONITOR' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="inline">
        <span>{{ 'tp.field.fiscalYear' | translate }}</span>
        <input
          nz-input
          type="number"
          [ngModel]="store.filters().fiscal_year"
          (ngModelChange)="store.setFilters({ fiscal_year: toNum($event) })"
        />
      </label>
      <label class="inline">
        <span>{{ 'tp.monitor.asOf' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="store.filters().as_of"
          (ngModelChange)="store.setFilters({ as_of: $event })"
        />
      </label>
      <label class="inline">
        <span>{{ 'tp.monitor.buffer' | translate }}</span>
        <input
          nz-input
          type="number"
          min="0"
          max="50"
          step="1"
          [ngModel]="store.filters().buffer_pct"
          (ngModelChange)="
            store.setFilters({
              buffer_pct: $event === null || $event === '' ? null : toNum($event),
            })
          "
        />
      </label>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.monitor(); as monitor) {
        @if (alerts().length > 0) {
          <nz-alert
            nzType="error"
            nzShowIcon
            [nzMessage]="'tp.monitor.alertTitle' | translate"
            [nzDescription]="alertText()"
            class="alert"
          ></nz-alert>
        }
        @if (monitor.entries.length === 0) {
          <nz-empty [nzNotFoundContent]="'tp.monitor.empty' | translate"></nz-empty>
        }
        @for (entry of monitor.entries; track entry.agreement_id) {
          <nz-card
            class="entry"
            [nzTitle]="entry.recipient_name + ' · ' + entry.contract_code"
            [nzExtra]="tag"
          >
            <ng-template #tag>
              @if (entry.alert) {
                <nz-tag nzColor="red">{{ 'tp.monitor.outside' | translate }}</nz-tag>
              } @else {
                <nz-tag nzColor="green">{{ 'tp.monitor.compliant' | translate }}</nz-tag>
              }
            </ng-template>
            <p class="meta">
              {{ 'tp.enum.ServiceCategory.' + entry.service_category | translate }} ·
              {{ 'tp.enum.TpMethod.' + entry.tp_method | translate }} · {{ monitor.months_elapsed }}
              {{ 'tp.monitor.months' | translate }}
            </p>
            @for (indicator of entry.indicators; track indicator.indicator) {
              <div class="indicator" [class.primary]="indicator.primary">
                <div class="head">
                  <strong>{{
                    'tp.enum.ProfitLevelIndicator.' + indicator.indicator | translate
                  }}</strong>
                  @if (indicator.primary) {
                    <nz-tag nzColor="blue">{{ 'tp.monitor.primary' | translate }}</nz-tag>
                  }
                </div>
                @if (indicator.corridor; as corridor) {
                  @let geometry = geometryOf(indicator);
                  <div class="bar" role="img" [attr.aria-label]="corridor.study_reference">
                    <div
                      class="box"
                      [style.left.%]="geometry.boxLeft"
                      [style.width.%]="geometry.boxWidth"
                    ></div>
                    <div class="median" [style.left.%]="geometry.medianLeft"></div>
                    @if (geometry.markers[0] !== null) {
                      <div
                        class="marker ytd"
                        [style.left.%]="geometry.markers[0]"
                        [title]="'tp.monitor.ytd' | translate"
                      ></div>
                    }
                    @if (geometry.markers[1] !== null) {
                      <div
                        class="marker projected"
                        [style.left.%]="geometry.markers[1]"
                        [title]="'tp.monitor.projected' | translate"
                      ></div>
                    }
                  </div>
                  <div class="scale">
                    <span
                      >{{ 'tp.corridor.min' | translate }}
                      {{ show(indicator, corridor.min_value) }}</span
                    >
                    <span
                      >{{ 'tp.corridor.q1' | translate }}
                      {{ show(indicator, corridor.q1_value) }}</span
                    >
                    <span
                      >{{ 'tp.corridor.median' | translate }}
                      {{ show(indicator, corridor.median_value) }}</span
                    >
                    <span
                      >{{ 'tp.corridor.q3' | translate }}
                      {{ show(indicator, corridor.q3_value) }}</span
                    >
                    <span
                      >{{ 'tp.corridor.max' | translate }}
                      {{ show(indicator, corridor.max_value) }}</span
                    >
                  </div>
                  <small class="meta"
                    >{{ corridor.study_reference }} · {{ 'tp.field.sampleSize' | translate }}
                    {{ corridor.sample_size }}</small
                  >
                } @else {
                  <nz-alert
                    nzType="warning"
                    nzShowIcon
                    [nzMessage]="'tp.error.no_corridor' | translate"
                  ></nz-alert>
                }
                <div class="positions">
                  <div>
                    <small>{{ 'tp.monitor.ytd' | translate }}</small>
                    <div>
                      <strong>{{ show(indicator, indicator.ytd.value) }}</strong>
                      <nz-tag [nzColor]="statusColor(indicator.ytd.status)">{{
                        'tp.enum.CorridorStatus.' + indicator.ytd.status | translate
                      }}</nz-tag>
                    </div>
                    <small
                      >{{ 'tp.monitor.profit' | translate }}: {{ indicator.ytd.operating_profit }}
                      {{ entry.currency }}</small
                    >
                  </div>
                  <div>
                    <small>{{ 'tp.monitor.projected' | translate }}</small>
                    <div>
                      <strong>{{ show(indicator, indicator.projected.value) }}</strong>
                      <nz-tag [nzColor]="statusColor(indicator.projected.status)">{{
                        'tp.enum.CorridorStatus.' + indicator.projected.status | translate
                      }}</nz-tag>
                    </div>
                    <small
                      >{{ 'tp.monitor.profit' | translate }}:
                      {{ indicator.projected.operating_profit }} {{ entry.currency }}</small
                    >
                  </div>
                  @if (indicator.adjustment && indicator.adjustment.direction !== 'NONE') {
                    <div>
                      <small>{{ 'tp.monitor.adjustment' | translate }}</small>
                      <div>
                        <strong
                          >{{ indicator.adjustment.adjustment_amount }} {{ entry.currency }}</strong
                        >
                        <nz-tag
                          [nzColor]="
                            indicator.adjustment.direction === 'TRUE_UP' ? 'blue' : 'orange'
                          "
                        >
                          {{ 'tp.monitor.' + indicator.adjustment.direction | translate }}
                        </nz-tag>
                      </div>
                    </div>
                  }
                </div>
                @if (
                  indicator.corridor && (offRange(indicator.ytd) || offRange(indicator.projected))
                ) {
                  <nz-alert
                    nzType="warning"
                    nzShowIcon
                    [nzMessage]="'tp.monitor.driftAlert' | translate"
                    [nzDescription]="'tp.monitor.driftHint' | translate"
                  ></nz-alert>
                }
                @if (indicator.corridor) {
                  <button nz-button nzSize="small" (click)="openCalculator(entry, indicator)">
                    {{ 'tp.action.yearEndCalculator' | translate }}
                  </button>
                }
              </div>
            }
          </nz-card>
        }
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="calculator() !== null"
      nzPlacement="right"
      [nzWidth]="520"
      [nzTitle]="'tp.monitor.calculatorTitle' | translate"
      (nzOnClose)="closeCalculator()"
    >
      <ng-container *nzDrawerContent>
        @if (calculator(); as current) {
          <p>
            {{ current.entry.recipient_name }} ·
            {{ 'tp.enum.ProfitLevelIndicator.' + current.indicator.indicator | translate }} ·
            {{ 'tp.field.fiscalYear' | translate }} {{ store.filters().fiscal_year }}
          </p>
          <nz-spin [nzSpinning]="store.saving()">
            @let result = store.calculator() ?? current.indicator;
            @if (result.adjustment; as adjustment) {
              <div class="stats">
                <nz-statistic
                  [nzTitle]="'tp.monitor.target' | translate"
                  [nzValue]="show(result, adjustment.target)"
                ></nz-statistic>
                <nz-statistic
                  [nzTitle]="'tp.monitor.currentRevenue' | translate"
                  [nzValue]="result.ytd.revenue"
                ></nz-statistic>
                <nz-statistic
                  [nzTitle]="'tp.monitor.requiredRevenue' | translate"
                  [nzValue]="adjustment.required_revenue"
                ></nz-statistic>
                <nz-statistic
                  [nzTitle]="'tp.monitor.adjustment' | translate"
                  [nzValue]="adjustment.adjustment_amount"
                  [nzSuffix]="current.entry.currency"
                ></nz-statistic>
              </div>
              <nz-tag
                [nzColor]="
                  adjustment.direction === 'TRUE_UP'
                    ? 'blue'
                    : adjustment.direction === 'TRUE_DOWN'
                      ? 'orange'
                      : 'green'
                "
              >
                {{ 'tp.monitor.' + adjustment.direction | translate }}
              </nz-tag>
              <p class="meta">{{ 'tp.monitor.medianHint' | translate }}</p>
              @if (adjustment.direction !== 'NONE' && canWrite()) {
                <label class="field" for="y-notes">
                  <span>{{ 'tp.field.notes' | translate }}</span>
                  <textarea
                    id="y-notes"
                    nz-input
                    rows="2"
                    [ngModel]="notes()"
                    (ngModelChange)="notes.set($event)"
                  ></textarea>
                </label>
                <div class="actions">
                  <button
                    nz-button
                    nzType="primary"
                    [nzLoading]="store.saving()"
                    (click)="generate(current)"
                  >
                    {{ 'tp.action.generateAdjustment' | translate }}
                  </button>
                </div>
              }
            } @else {
              <nz-alert
                nzType="info"
                nzShowIcon
                [nzMessage]="'tp.error.no_adjustment_needed' | translate"
              ></nz-alert>
            }
            @if (store.createdRun(); as run) {
              <nz-alert
                nzType="success"
                nzShowIcon
                [nzMessage]="'tp.monitor.runCreated' | translate"
                [nzDescription]="run.run_code"
              ></nz-alert>
              <a nz-button [routerLink]="['/transfer-pricing/runs', run.id]">{{
                'tp.action.open' | translate
              }}</a>
            }
          </nz-spin>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: flex-end;
      margin-bottom: 16px;
    }
    .inline,
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .alert,
    .entry {
      margin-bottom: 16px;
    }
    .meta {
      color: #8c8c8c;
    }
    .indicator {
      border-top: 1px solid #f0f0f0;
      padding: 12px 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .indicator.primary {
      background: #fafcff;
    }
    .head {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .bar {
      position: relative;
      height: 22px;
      background: linear-gradient(#f0f0f0, #f0f0f0) center / 100% 2px no-repeat;
    }
    .box {
      position: absolute;
      top: 3px;
      height: 16px;
      background: #b7eb8f;
      border: 1px solid #52c41a;
      border-radius: 3px;
    }
    .median {
      position: absolute;
      top: 0;
      width: 2px;
      height: 22px;
      background: #237804;
    }
    .marker {
      position: absolute;
      top: 0;
      width: 4px;
      height: 22px;
      transform: translateX(-2px);
    }
    .marker.ytd {
      background: #1677ff;
    }
    .marker.projected {
      background: #fa8c16;
    }
    .scale {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 12px;
      color: #595959;
    }
    .positions {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }
    .stats {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 12px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      margin-top: 12px;
    }
  `,
})
export class MonitorComponent implements OnInit {
  protected readonly store = inject(MonitorStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly permissions = inject(PermissionsService);

  protected readonly statusColor = corridorStatusColor;
  protected readonly toNum = toNumber;
  protected readonly calculator = signal<Calculator | null>(null);
  protected readonly notes = signal('');

  protected readonly canWrite = computed(() => this.permissions.canWrite(TRANSFER_PRICING_MODULE));
  protected readonly alerts = computed(() =>
    (this.store.monitor()?.entries ?? []).filter((entry) => entry.alert),
  );
  protected readonly alertText = computed(() =>
    this.alerts()
      .map((entry) => `${entry.recipient_name ?? ''} (${entry.contract_code})`)
      .join(', '),
  );

  ngOnInit(): void {
    void this.store.load();
  }

  protected show(
    indicator: Pick<TpIndicatorResult, 'indicator'>,
    value: number | string | null | undefined,
  ): string {
    return formatIndicator(indicator.indicator, value);
  }

  protected geometryOf(indicator: TpIndicatorResult): CorridorGeometry {
    return corridorGeometry(indicator.corridor!, [indicator.ytd.value, indicator.projected.value]);
  }

  protected offRange(position: TpPosition): boolean {
    return isOutOfRange(position.status);
  }

  protected async openCalculator(
    entry: TpMonitorEntry,
    indicator: TpIndicatorResult,
  ): Promise<void> {
    this.notes.set('');
    this.calculator.set({ entry, indicator });
    const outcome = await this.store.calculate(entry.agreement_id, indicator.indicator);
    if (!outcome.ok) {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }

  protected closeCalculator(): void {
    this.calculator.set(null);
    this.store.closeCalculator();
  }

  protected async generate(current: Calculator): Promise<void> {
    const outcome = await this.store.generate(
      current.entry.agreement_id,
      current.indicator.indicator,
      this.notes().trim() === '' ? null : this.notes().trim(),
    );
    if (outcome.ok) {
      this.message.success(this.translate.instant('tp.message.adjustmentCreated'));
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }
}
