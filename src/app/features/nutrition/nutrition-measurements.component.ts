import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, NuMeasurement, NuMeasurementPayload, NuRecord } from '@core';
import { TranslatePipe } from '@shared';
import { NutritionMeasurementFormComponent } from './nutrition-measurement-form.component';
import { NutritionChartComponent, NutritionFeedbackComponent } from './nutrition-shared.components';
import { NutritionMeasurementsStore } from './nutrition.stores';
import {
  feedbackOf,
  metricValue,
  NU_COMPARED_METRICS,
  NU_METRICS,
  NuChartLine,
  NuFeedback,
  signed,
  trendArrow,
  trendOption,
} from './nutrition.util';

/** Chart definitions of the lab: the series of each chart and the key of its title. */
const CHARTS: readonly {
  id: string;
  title: string;
  lines: readonly Pick<NuChartLine, 'key' | 'secondary' | 'unit'>[];
  axes: { primary: string; secondary?: string };
}[] = [
  {
    id: 'weight',
    title: 'NUTRITION.BIA.chartWeight',
    lines: [{ key: 'weight_kg' }, { key: 'bmi', secondary: true }],
    axes: { primary: 'kg', secondary: 'BMI' },
  },
  {
    id: 'composition',
    title: 'NUTRITION.BIA.chartComposition',
    lines: [
      { key: 'fat_mass_kg' },
      { key: 'fat_free_mass_kg' },
      { key: 'skeletal_muscle_mass_kg' },
    ],
    axes: { primary: 'kg' },
  },
  {
    id: 'water',
    title: 'NUTRITION.BIA.chartWater',
    lines: [{ key: 'tbw_liters' }, { key: 'ecw_liters' }, { key: 'icw_liters' }],
    axes: { primary: 'L' },
  },
  {
    id: 'phase',
    title: 'NUTRITION.BIA.chartPhase',
    lines: [{ key: 'phase_angle_deg' }, { key: 'phase_angle_percentile', secondary: true }],
    axes: { primary: '°', secondary: 'P' },
  },
];

/**
 * Tab 1, the anthropometry and BIA lab: the visits of the patient with the entry drawer and its live calculation, the multi-parameter trend charts, the
 * visit-to-visit comparison and the patient PDF report.
 */
@Component({
  selector: 'app-nutrition-measurements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NutritionChartComponent,
    NutritionFeedbackComponent,
    NutritionMeasurementFormComponent,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [NutritionMeasurementsStore],
  styleUrl: './nutrition.scss',
  template: `
    <app-nutrition-feedback [feedback]="feedback()"></app-nutrition-feedback>
    @if (store.error(); as error) {
      <app-nutrition-feedback
        [feedback]="{ type: 'error', key: '', outcome: error }"
      ></app-nutrition-feedback>
    }

    <div class="toolbar">
      <button nz-button nzType="primary" data-test="new-visit" (click)="openNew()">
        {{ 'NUTRITION.BIA.newVisit' | translate }}
      </button>
      <button
        nz-button
        data-test="download-report"
        [nzLoading]="store.busy()"
        (click)="downloadReport()"
      >
        {{ 'NUTRITION.BTN.downloadReport' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <h3 class="section-title">{{ 'NUTRITION.BIA.trends' | translate }}</h3>
      @if (store.points().length > 0) {
        <div class="chart-grid">
          @for (chart of charts(); track chart.id) {
            <nz-card [nzTitle]="chart.title | translate" size="small">
              <app-nutrition-chart
                [option]="chart.option"
                [label]="chart.title | translate"
                [testId]="'chart-' + chart.id"
              ></app-nutrition-chart>
            </nz-card>
          }
        </div>
      } @else {
        <p class="hint" data-test="no-trend">{{ 'NUTRITION.EMPTY.trend' | translate }}</p>
      }

      <h3 class="section-title">{{ 'NUTRITION.BIA.compare' | translate }}</h3>
      @if (store.measurements().length >= 2) {
        <div class="toolbar">
          <label class="field" for="nu-cmp-previous">
            <span>{{ 'NUTRITION.BIA.comparePrevious' | translate }}</span>
            <nz-select
              nzId="nu-cmp-previous"
              [ngModel]="previousId()"
              (ngModelChange)="previousId.set($event); compare()"
            >
              @for (visit of store.measurements(); track visit.id) {
                <nz-option
                  [nzValue]="visit.id"
                  [nzLabel]="(visit.measured_at | date: 'medium') ?? ''"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="nu-cmp-current">
            <span>{{ 'NUTRITION.BIA.compareCurrent' | translate }}</span>
            <nz-select
              nzId="nu-cmp-current"
              [ngModel]="currentId()"
              (ngModelChange)="currentId.set($event); compare()"
            >
              @for (visit of store.measurements(); track visit.id) {
                <nz-option
                  [nzValue]="visit.id"
                  [nzLabel]="(visit.measured_at | date: 'medium') ?? ''"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>
      }
      @if (store.comparison(); as comparison) {
        @if (comparison.current && comparison.previous) {
          <nz-table
            nzSize="small"
            [nzShowPagination]="false"
            [nzData]="metricRows"
            [nzLoading]="store.comparing()"
            data-test="compare-table"
          >
            <thead>
              <tr>
                <th>{{ 'NUTRITION.COL.metric' | translate }}</th>
                <th class="amount">{{ comparison.previous.measured_at | date: 'mediumDate' }}</th>
                <th class="amount">{{ comparison.current.measured_at | date: 'mediumDate' }}</th>
                <th class="amount">{{ 'NUTRITION.COL.delta' | translate }}</th>
                <th class="amount">{{ 'NUTRITION.COL.deltaPct' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (key of metricRows; track key) {
                @if (comparison.metrics[key]; as metric) {
                  <tr [attr.data-test]="'compare-' + key">
                    <td>
                      {{ 'NUTRITION.METRIC.' + key | translate }}
                      {{ unit(key) ? '(' + unit(key) + ')' : '' }}
                    </td>
                    <td class="amount">
                      {{ metric.previous === null ? '—' : (metric.previous | number: '1.0-2') }}
                    </td>
                    <td class="amount">
                      {{ metric.current === null ? '—' : (metric.current | number: '1.0-2') }}
                    </td>
                    <td class="amount" [attr.data-direction]="arrow(metric.delta)">
                      <span aria-hidden="true">{{ arrowSymbol(metric.delta) }}</span>
                      {{ sign(metric.delta, 2) }}
                    </td>
                    <td class="amount">
                      {{ metric.delta_pct === null ? '—' : sign(metric.delta_pct, 1) + ' %' }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </nz-table>
        } @else {
          <p class="hint" data-test="no-compare">{{ 'NUTRITION.EMPTY.compare' | translate }}</p>
        }
      }

      <h3 class="section-title">{{ 'NUTRITION.BIA.history' | translate }}</h3>
      <nz-table
        #table
        nzSize="small"
        nzFrontPagination="false"
        [nzData]="store.measurements()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        (nzPageIndexChange)="page($event)"
        [nzNoResult]="'NUTRITION.EMPTY.visits' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'NUTRITION.COL.date' | translate }}</th>
            <th>{{ 'NUTRITION.FIELD.visitType' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.METRIC.weight_kg' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.METRIC.bmi' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.METRIC.fat_mass_pct' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.METRIC.fat_free_mass_kg' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.METRIC.phase_angle_deg' | translate }}</th>
            <th class="amount">{{ 'NUTRITION.METRIC.tdee_kcal' | translate }}</th>
            <th>{{ 'NUTRITION.COL.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (visit of table.data; track visit.id) {
            <tr data-test="visit-row">
              <td>{{ visit.measured_at | date: 'medium' }}</td>
              <td>
                <nz-tag>{{ 'NUTRITION.V.VISIT_TYPE.' + visit.visit_type | translate }}</nz-tag>
                @if (visit.care_package_id) {
                  <nz-tag nzColor="blue">{{ 'NUTRITION.COL.package' | translate }}</nz-tag>
                }
              </td>
              <td class="amount">{{ cell(visit, 'weight_kg') }}</td>
              <td class="amount">{{ cell(visit, 'bmi') }}</td>
              <td class="amount">{{ cell(visit, 'fat_mass_pct') }}</td>
              <td class="amount">{{ cell(visit, 'fat_free_mass_kg') }}</td>
              <td class="amount">{{ cell(visit, 'phase_angle_deg') }}</td>
              <td class="amount">{{ cell(visit, 'tdee_kcal') }}</td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  nz-popconfirm
                  data-test="delete-visit"
                  [nzPopconfirmTitle]="'NUTRITION.BIA.confirmDelete' | translate"
                  [nzOkText]="'NUTRITION.BTN.delete' | translate"
                  [nzCancelText]="'NUTRITION.BTN.cancel' | translate"
                  (nzOnConfirm)="remove(visit)"
                >
                  {{ 'NUTRITION.BTN.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="720"
      [nzTitle]="'NUTRITION.BIA.newVisit' | translate"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (drawerOpen()) {
          <app-nutrition-measurement-form
            [recordId]="record().id"
            [heightCm]="record().height_cm"
            [packages]="store.activePackages()"
            [busy]="store.busy()"
            [error]="drawerError()"
            (submitted)="save($event)"
            (cancelled)="drawerOpen.set(false)"
          ></app-nutrition-measurement-form>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class NutritionMeasurementsComponent implements OnInit {
  protected readonly store = inject(NutritionMeasurementsStore);
  private readonly i18n = inject(I18nService);

  readonly record = input.required<NuRecord>();
  /** A visit or a deletion changed the patient (package counters, latest visit): the page reads the record again. */
  readonly changed = output<void>();

  protected readonly feedback = signal<NuFeedback | null>(null);
  protected readonly drawerError = signal<NuFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly currentId = signal<string | null>(null);
  protected readonly previousId = signal<string | null>(null);
  protected readonly metricRows = NU_COMPARED_METRICS;

  /** Trend charts with the translated names of their series (they follow the language of the interface). */
  protected readonly charts = computed(() => {
    this.i18n.currentLanguage();
    const points = this.store.points();

    return CHARTS.map((chart) => ({
      id: chart.id,
      title: chart.title,
      option: trendOption(
        points,
        chart.lines.map((line) => ({
          ...line,
          name: this.i18n.translate(`NUTRITION.METRIC.${line.key}`),
        })),
        chart.axes,
      ),
    }));
  });

  constructor() {
    // The chosen visits follow the comparison the API answered.
    effect(() => {
      const comparison = this.store.comparison();
      untracked(() => {
        this.currentId.set(comparison?.current?.id ?? null);
        this.previousId.set(comparison?.previous?.id ?? null);
      });
    });
  }

  ngOnInit(): Promise<void> {
    return this.store.load(this.record().id);
  }

  protected page(page: number): Promise<void> {
    return this.store.load(this.record().id, page);
  }

  protected openNew(): void {
    this.drawerError.set(null);
    this.drawerOpen.set(true);
  }

  protected async save(payload: NuMeasurementPayload): Promise<void> {
    const outcome = await this.store.create(this.record().id, payload);
    if (!outcome.ok) {
      this.drawerError.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.visitSaved'));
      return;
    }
    this.drawerOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.visitSaved'));
    this.changed.emit();
  }

  protected async remove(visit: NuMeasurement): Promise<void> {
    const outcome = await this.store.remove(this.record().id, visit.id);
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.visitDeleted'));
    if (outcome.ok) {
      this.changed.emit();
    }
  }

  protected async compare(): Promise<void> {
    const outcome = await this.store.compare(this.record().id, this.currentId(), this.previousId());
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected async downloadReport(): Promise<void> {
    const record = this.record();
    const outcome = await this.store.downloadReport(
      record.id,
      `nutrition-report-${record.record_code}.pdf`,
    );
    this.feedback.set(feedbackOf(outcome, 'NUTRITION.FEEDBACK.reportDownloaded'));
  }

  protected cell(visit: NuMeasurement, key: string): string {
    const value = metricValue(visit, key);
    return value === null ? '—' : `${Number(value.toFixed(2))}`;
  }

  protected unit(key: string): string {
    return NU_METRICS[key] ?? '';
  }

  protected arrow = trendArrow;

  protected arrowSymbol(delta: number | null): string {
    const direction = trendArrow(delta);
    return direction === 'up' ? '↑' : direction === 'down' ? '↓' : '→';
  }

  protected sign = signed;
}
