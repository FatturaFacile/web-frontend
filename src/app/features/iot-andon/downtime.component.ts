import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TranslatePipe } from '@shared';
import { IotStore } from './iot-andon.store';
import { formatDuration, paretoGeometry, pointsAttribute, rangeFilters } from './iot-andon.util';

const CHART_WIDTH = 640;
const CHART_HEIGHT = 280;

/**
 * Downtime Pareto and micro-stop inspector (Mod 163): the stop categories ranked by lost time with the cumulative percentage line, filtered by period,
 * work center and shift, and the split between micro-stops and prolonged stops.
 */
@Component({
  selector: 'app-iot-downtime',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    <div class="filters">
      <nz-range-picker [ngModel]="range()" (ngModelChange)="range.set($event)" data-test="range"></nz-range-picker>
      <nz-select
        class="select"
        nzAllowClear
        [nzPlaceHolder]="'iot.field.workCenter' | translate"
        [ngModel]="workCenterId()"
        (ngModelChange)="workCenterId.set($event)"
      >
        @for (wc of store.lookups()?.work_centers ?? []; track wc.id) {
          <nz-option [nzValue]="wc.id" [nzLabel]="wc.code + ' · ' + wc.name"></nz-option>
        }
      </nz-select>
      <nz-select
        class="select"
        nzAllowClear
        [nzPlaceHolder]="'iot.field.shift' | translate"
        [ngModel]="shiftId()"
        (ngModelChange)="shiftId.set($event)"
      >
        @for (shift of store.lookups()?.shifts ?? []; track shift.id) {
          <nz-option [nzValue]="shift.id" [nzLabel]="shift.name"></nz-option>
        }
      </nz-select>
      <button nz-button nzType="primary" type="button" data-test="apply" (click)="load()">
        {{ 'iot.action.apply' | translate }}
      </button>
    </div>

    @if (store.error(); as key) {
      <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.pareto(); as pareto) {
        @if (pareto.items.length === 0) {
          <nz-empty [nzNotFoundContent]="'iot.downtime.empty' | translate"></nz-empty>
        } @else {
          <div class="summary">
            <div class="card">
              <span>{{ 'iot.downtime.total' | translate }}</span>
              <strong data-test="total">{{ duration(pareto.total_seconds) }}</strong>
            </div>
            <div class="card">
              <span>{{ 'iot.downtime.microStops' | translate }}</span>
              <strong data-test="micro">{{ pareto.micro_stop.count }} · {{ duration(pareto.micro_stop.seconds) }}</strong>
            </div>
            <div class="card">
              <span>{{ 'iot.downtime.prolongedStops' | translate }}</span>
              <strong data-test="prolonged">{{ pareto.prolonged.count }} · {{ duration(pareto.prolonged.seconds) }}</strong>
            </div>
          </div>

          <svg class="chart" [attr.viewBox]="'0 0 ' + width + ' ' + height" role="img" [attr.aria-label]="'iot.downtime.chart' | translate">
            <line x1="24" [attr.y1]="height - 24" [attr.x2]="width - 24" [attr.y2]="height - 24" stroke="#8c8c8c" />
            @for (bar of geometry().bars; track $index; let i = $index) {
              <rect [attr.x]="bar.x" [attr.y]="bar.y" [attr.width]="bar.w" [attr.height]="bar.h" fill="#1677ff" data-test="bar" />
              <text [attr.x]="bar.x + bar.w / 2" [attr.y]="height - 8" text-anchor="middle" font-size="10">
                {{ 'iot.enum.stopCategory.' + pareto.items[i].category | translate }}
              </text>
            }
            <polyline [attr.points]="linePoints()" fill="none" stroke="#cf1322" stroke-width="2" data-test="cumulative-line" />
            @for (point of geometry().line; track $index) {
              <circle [attr.cx]="point.x" [attr.cy]="point.y" r="3" fill="#cf1322" />
            }
          </svg>

          <nz-table [nzData]="pareto.items" nzSize="small" [nzFrontPagination]="false">
            <thead>
              <tr>
                <th scope="col">{{ 'iot.field.stopCategory' | translate }}</th>
                <th scope="col">{{ 'iot.downtime.duration' | translate }}</th>
                <th scope="col">{{ 'iot.downtime.count' | translate }}</th>
                <th scope="col">%</th>
                <th scope="col">{{ 'iot.downtime.cumulative' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of pareto.items; track item.category) {
                <tr>
                  <td>{{ 'iot.enum.stopCategory.' + item.category | translate }}</td>
                  <td>{{ duration(item.seconds) }}</td>
                  <td>{{ item.count }}</td>
                  <td>{{ item.pct }}</td>
                  <td>{{ item.cumulative_pct }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      }
    </nz-spin>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    .select {
      min-width: 220px;
    }
    .summary {
      display: flex;
      gap: 16px;
      margin-bottom: 16px;
    }
    .card {
      display: flex;
      flex-direction: column;
      padding: 12px 16px;
      border: 1px solid #d9d9d9;
      border-radius: 6px;
    }
    .card strong {
      font-size: 20px;
    }
    .chart {
      width: 100%;
      max-width: 800px;
      margin-bottom: 16px;
    }
  `,
})
export class DowntimeComponent implements OnInit {
  protected readonly store = inject(IotStore);

  protected readonly range = signal<Date[]>([]);
  protected readonly workCenterId = signal<string | null>(null);
  protected readonly shiftId = signal<string | null>(null);

  protected readonly width = CHART_WIDTH;
  protected readonly height = CHART_HEIGHT;
  protected readonly duration = formatDuration;

  protected readonly geometry = computed(() =>
    paretoGeometry(this.store.pareto()?.items ?? [], CHART_WIDTH, CHART_HEIGHT),
  );
  protected readonly linePoints = computed(() => pointsAttribute(this.geometry().line));

  ngOnInit(): void {
    void this.load();
  }

  protected load(): Promise<void> {
    return this.store.loadPareto({
      ...rangeFilters(this.range()),
      work_center_id: this.workCenterId() ?? undefined,
      shift_id: this.shiftId() ?? undefined,
    });
  }
}
