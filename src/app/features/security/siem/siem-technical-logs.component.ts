import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import {
  SIEM_COMPONENTS,
  SIEM_SEVERITIES,
  SiemTechnicalErrorFilters,
} from '../../../core/models/siem.model';
import { SiemTraceDrawerComponent } from './siem-trace-drawer.component';
import { SiemStore } from './siem.store';
import {
  barPercent,
  componentKey,
  isoDay,
  isTraceId,
  seriesMax,
  severityColor,
  severityKey,
} from './siem.util';

/**
 * Technical logs and OpenTelemetry trace inspector: the trend of HTTP 4xx / 5xx errors, slow database queries and failed (dead-letter) jobs,
 * the error log filtered by trace id, component, severity and period, and the slide-over detail of a whole trace.
 */
@Component({
  selector: 'app-siem-technical-logs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzEmptyModule,
    NzInputModule,
    NzPaginationModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    SiemTraceDrawerComponent,
    TranslatePipe,
  ],
  styleUrl: './siem.scss',
  template: `
    <div class="section-title">{{ 'SIEM.TECH.TREND_TITLE' | translate }}</div>
    @if (store.series().length === 0) {
      <nz-empty [nzNotFoundContent]="'SIEM.TECH.TREND_EMPTY' | translate"></nz-empty>
    } @else {
      <div
        class="trend"
        role="img"
        [attr.aria-label]="'SIEM.TECH.TREND_TITLE' | translate"
        data-test="trend"
      >
        @for (point of store.series(); track point.bucket) {
          <div
            class="trend-slot"
            [attr.title]="point.bucket"
            [attr.data-test]="'bucket-' + point.bucket"
          >
            <div class="trend-bar trend-4xx" [style.height.%]="percent(point.http_4xx)"></div>
            <div class="trend-bar trend-5xx" [style.height.%]="percent(point.http_5xx)"></div>
            <div class="trend-bar trend-slow" [style.height.%]="percent(point.slow_queries)"></div>
            <div class="trend-bar trend-jobs" [style.height.%]="percent(point.failed_jobs)"></div>
          </div>
        }
      </div>
      <div class="trend-legend">
        <span
          ><span class="legend-swatch trend-4xx"></span>{{ 'SIEM.TECH.HTTP_4XX' | translate }}</span
        >
        <span
          ><span class="legend-swatch trend-5xx"></span>{{ 'SIEM.TECH.HTTP_5XX' | translate }}</span
        >
        <span
          ><span class="legend-swatch trend-slow"></span
          >{{ 'SIEM.TECH.SLOW_QUERIES' | translate }}</span
        >
        <span
          ><span class="legend-swatch trend-jobs"></span
          >{{ 'SIEM.TECH.FAILED_JOBS' | translate }}</span
        >
      </div>
    }

    <div class="filters">
      <input
        nz-input
        type="search"
        class="mono"
        maxlength="32"
        [placeholder]="'SIEM.FILTER.TRACE_ID' | translate"
        data-test="filter-trace"
        [ngModel]="traceInput()"
        (ngModelChange)="traceInput.set($event)"
        (keyup.enter)="searchTrace()"
      />
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="search-trace"
        (click)="searchTrace()"
      >
        {{ 'SIEM.ACTION.SEARCH' | translate }}
      </button>
      <nz-select
        [ngModel]="store.errorFilters().service_component ?? null"
        nzAllowClear
        [nzPlaceHolder]="'SIEM.FILTER.COMPONENT' | translate"
        data-test="filter-component"
        (ngModelChange)="apply({ service_component: $event ?? undefined })"
      >
        @for (component of components; track component) {
          <nz-option
            [nzValue]="component"
            [nzLabel]="componentLabel(component) | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        [ngModel]="store.errorFilters().severity ?? null"
        nzAllowClear
        [nzPlaceHolder]="'SIEM.FILTER.SEVERITY' | translate"
        data-test="filter-severity"
        (ngModelChange)="apply({ severity: $event ?? undefined })"
      >
        @for (severity of severities; track severity) {
          <nz-option
            [nzValue]="severity"
            [nzLabel]="severityLabel(severity) | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-range-picker
        data-test="filter-range"
        (ngModelChange)="applyRange($event)"
        [ngModel]="range()"
      ></nz-range-picker>
      <nz-select
        [ngModel]="store.errorFilters().bucket ?? 'hour'"
        data-test="filter-bucket"
        (ngModelChange)="apply({ bucket: $event })"
      >
        <nz-option nzValue="hour" [nzLabel]="'SIEM.TECH.BUCKET_HOUR' | translate"></nz-option>
        <nz-option nzValue="day" [nzLabel]="'SIEM.TECH.BUCKET_DAY' | translate"></nz-option>
      </nz-select>
    </div>

    @if (traceInvalid()) {
      <nz-alert
        class="feedback"
        nzType="warning"
        nzShowIcon
        [nzMessage]="'SIEM.TECH.TRACE_INVALID' | translate"
        data-test="trace-invalid"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.errorsLoading()">
      <nz-table
        #errors
        nzSize="small"
        [nzData]="store.errors()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '1000px' }"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'SIEM.COL.SEVERITY' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.COMPONENT' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.MESSAGE' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.ROUTE' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.HTTP' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.TIMESTAMP' | translate }}</th>
            <th scope="col">{{ 'SIEM.COL.ACTIONS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (error of errors.data; track error.id) {
            <tr [attr.data-test]="'error-' + error.id">
              <td>
                <nz-tag [nzColor]="tone(error.severity)">{{
                  severityLabel(error.severity) | translate
                }}</nz-tag>
              </td>
              <td>{{ componentLabel(error.service_component) | translate }}</td>
              <td>
                <span class="ellipsis" [attr.title]="error.message">{{ error.message }}</span>
                <span class="muted mono">{{ error.exception_class }}</span>
              </td>
              <td>
                <span class="mono">{{ error.request_route ?? '—' }}</span>
              </td>
              <td>{{ error.http_status_code ?? '—' }}</td>
              <td>{{ error.occurred_at | date: 'medium' }}</td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [attr.data-test]="'open-trace-' + error.id"
                  [disabled]="!error.trace_id"
                  (click)="openTrace(error.trace_id)"
                >
                  {{ 'SIEM.TECH.OPEN_TRACE' | translate }}
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="7">
                <nz-empty [nzNotFoundContent]="'SIEM.TECH.EMPTY' | translate"></nz-empty>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    @if (store.errorsMeta(); as meta) {
      <nz-pagination
        class="pager"
        [nzPageIndex]="meta.current_page"
        [nzPageSize]="meta.per_page"
        [nzTotal]="meta.total"
        (nzPageIndexChange)="apply({}, $event)"
      ></nz-pagination>
    }

    <app-siem-trace-drawer
      [trace]="store.trace()"
      [loading]="store.traceLoading()"
      (closed)="store.closeTrace()"
    />
  `,
})
export class SiemTechnicalLogsComponent implements OnInit {
  protected readonly store = inject(SiemStore);

  protected readonly components = SIEM_COMPONENTS;
  protected readonly severities = SIEM_SEVERITIES;
  protected readonly traceInput = signal('');
  protected readonly traceInvalid = signal(false);
  protected readonly range = signal<Date[]>([]);
  private readonly max = computed(() => seriesMax(this.store.series()));

  ngOnInit(): void {
    void this.store.loadErrors({ ...this.store.errorFilters(), page: 1 });
  }

  protected percent(value: number): number {
    return Math.max(barPercent(value, this.max()), value > 0 ? 4 : 0);
  }

  protected apply(change: Partial<SiemTechnicalErrorFilters>, page = 1): void {
    void this.store.loadErrors({ ...this.store.errorFilters(), ...change, page });
  }

  protected applyRange(range: Date[] | null): void {
    this.range.set(range ?? []);
    this.apply({ from: isoDay(range?.[0]), to: isoDay(range?.[1]) });
  }

  /** Filters the log by the trace id, and opens its timeline when it is a valid W3C trace id. */
  protected searchTrace(): void {
    const value = this.traceInput().trim().toLowerCase();
    if (value === '') {
      this.traceInvalid.set(false);
      this.apply({ trace_id: undefined });
      return;
    }
    if (!isTraceId(value)) {
      this.traceInvalid.set(true);
      return;
    }
    this.traceInvalid.set(false);
    this.apply({ trace_id: value });
    void this.store.openTrace(value);
  }

  protected openTrace(traceId: string | null): void {
    if (traceId) {
      void this.store.openTrace(traceId);
    }
  }

  protected componentLabel = componentKey;
  protected severityLabel = severityKey;
  protected tone = severityColor;
}
