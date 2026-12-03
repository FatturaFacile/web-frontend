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
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  TP_AXES,
  TP_INDICATORS,
  TP_METHODS,
  TP_SERVICE_CATEGORIES,
  TpAxis,
  TpBenchmark,
  TpIndicator,
  TpMethod,
  TpServiceCategory,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BenchmarksStore } from './benchmarks.store';
import {
  blankToNull,
  formatIndicator,
  toNumber,
  TRANSFER_PRICING_MODULE,
} from './transfer-pricing.util';

interface BenchmarkForm {
  service_category: TpServiceCategory;
  tp_method: TpMethod;
  profit_level_indicator: TpIndicator;
  fiscal_year: number;
  jurisdiction_axis: TpAxis;
  study_reference: string;
  sample_size: number;
  min_value: number;
  q1_value: number;
  median_value: number;
  q3_value: number;
  max_value: number;
  notes: string;
  is_active: boolean;
}

function emptyForm(): BenchmarkForm {
  return {
    service_category: 'MANAGEMENT_FEES',
    tp_method: 'COST_PLUS',
    profit_level_indicator: 'NET_COST_PLUS',
    fiscal_year: new Date().getFullYear(),
    jurisdiction_axis: 'CH_IT',
    study_reference: '',
    sample_size: 0,
    min_value: 0,
    q1_value: 0,
    median_value: 0,
    q3_value: 0,
    max_value: 0,
    notes: '',
    is_active: true,
  };
}

/**
 * OECD benchmark corridors (Mod 226): arm's length interquartile range studies (min, Q1, median, Q3, max) by service category, method, profit level indicator,
 * fiscal year and CH-IT axis. The shared reference studies are read-only; the studies of the company can be created, changed and deleted.
 */
@Component({
  selector: 'app-tp-benchmarks',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [BenchmarksStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.TP_BENCHMARKS' | translate"></app-page-header>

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
      <input
        nz-input
        type="number"
        [placeholder]="'tp.field.fiscalYear' | translate"
        [ngModel]="store.filters().fiscal_year ?? null"
        (ngModelChange)="store.setFilters({ fiscal_year: $event ? +$event : null })"
      />
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'tp.field.serviceCategory' | translate"
        [ngModel]="store.filters().service_category ?? null"
        (ngModelChange)="store.setFilters({ service_category: $event ?? null })"
      >
        @for (category of categories; track category) {
          <nz-option
            [nzValue]="category"
            [nzLabel]="'tp.enum.ServiceCategory.' + category | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'tp.field.indicator' | translate"
        [ngModel]="store.filters().profit_level_indicator ?? null"
        (ngModelChange)="store.setFilters({ profit_level_indicator: $event ?? null })"
      >
        @for (indicator of indicators; track indicator) {
          <nz-option
            [nzValue]="indicator"
            [nzLabel]="'tp.enum.ProfitLevelIndicator.' + indicator | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'tp.field.axis' | translate"
        [ngModel]="store.filters().jurisdiction_axis ?? null"
        (ngModelChange)="store.setFilters({ jurisdiction_axis: $event ?? null })"
      >
        @for (axis of axes; track axis) {
          <nz-option
            [nzValue]="axis"
            [nzLabel]="'tp.enum.JurisdictionAxis.' + axis | translate"
          ></nz-option>
        }
      </nz-select>
      @if (canWrite()) {
        <button nz-button nzType="primary" (click)="openNew()">
          {{ 'tp.action.newBenchmark' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'tp.benchmarks.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'tp.field.fiscalYear' | translate }}</th>
              <th scope="col">{{ 'tp.field.serviceCategory' | translate }}</th>
              <th scope="col">{{ 'tp.field.indicator' | translate }}</th>
              <th scope="col">{{ 'tp.field.axis' | translate }}</th>
              <th scope="col">{{ 'tp.corridor.min' | translate }}</th>
              <th scope="col">{{ 'tp.corridor.q1' | translate }}</th>
              <th scope="col">{{ 'tp.corridor.median' | translate }}</th>
              <th scope="col">{{ 'tp.corridor.q3' | translate }}</th>
              <th scope="col">{{ 'tp.corridor.max' | translate }}</th>
              <th scope="col">{{ 'tp.field.sampleSize' | translate }}</th>
              <th scope="col">{{ 'tp.field.studyReference' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ row.fiscal_year }}</td>
                <td>{{ 'tp.enum.ServiceCategory.' + row.service_category | translate }}</td>
                <td>
                  <nz-tag>{{
                    'tp.enum.ProfitLevelIndicator.' + row.profit_level_indicator | translate
                  }}</nz-tag>
                </td>
                <td>{{ 'tp.enum.JurisdictionAxis.' + row.jurisdiction_axis | translate }}</td>
                <td>{{ show(row.profit_level_indicator, row.min_value) }}</td>
                <td>{{ show(row.profit_level_indicator, row.q1_value) }}</td>
                <td>{{ show(row.profit_level_indicator, row.median_value) }}</td>
                <td>{{ show(row.profit_level_indicator, row.q3_value) }}</td>
                <td>{{ show(row.profit_level_indicator, row.max_value) }}</td>
                <td>{{ row.sample_size }}</td>
                <td>
                  {{ row.study_reference }}
                  @if (row.is_global) {
                    <nz-tag nzColor="geekblue">{{ 'tp.benchmarks.global' | translate }}</nz-tag>
                  }
                </td>
                <td class="row-actions">
                  @if (canWrite() && !row.is_global) {
                    <button nz-button nzSize="small" (click)="openEdit(row)">
                      {{ 'tp.action.edit' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'tp.confirm.deleteBenchmark' | translate"
                      (nzOnConfirm)="remove(row.id)"
                    >
                      {{ 'tp.action.delete' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="520"
      [nzTitle]="
        (editingId() === null ? 'tp.action.newBenchmark' : 'tp.action.editBenchmark') | translate
      "
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form class="form" (ngSubmit)="save()">
          <label class="field" for="b-category">
            <span>{{ 'tp.field.serviceCategory' | translate }}</span>
            <nz-select
              nzId="b-category"
              name="category"
              [ngModel]="form().service_category"
              (ngModelChange)="patch({ service_category: $event })"
            >
              @for (category of categories; track category) {
                <nz-option
                  [nzValue]="category"
                  [nzLabel]="'tp.enum.ServiceCategory.' + category | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="b-method">
            <span>{{ 'tp.field.method' | translate }}</span>
            <nz-select
              nzId="b-method"
              name="method"
              [ngModel]="form().tp_method"
              (ngModelChange)="patch({ tp_method: $event })"
            >
              @for (method of methods; track method) {
                <nz-option
                  [nzValue]="method"
                  [nzLabel]="'tp.enum.TpMethod.' + method | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="b-indicator">
            <span>{{ 'tp.field.indicator' | translate }}</span>
            <nz-select
              nzId="b-indicator"
              name="indicator"
              [ngModel]="form().profit_level_indicator"
              (ngModelChange)="patch({ profit_level_indicator: $event })"
            >
              @for (indicator of indicators; track indicator) {
                <nz-option
                  [nzValue]="indicator"
                  [nzLabel]="'tp.enum.ProfitLevelIndicator.' + indicator | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="b-axis">
            <span>{{ 'tp.field.axis' | translate }}</span>
            <nz-select
              nzId="b-axis"
              name="axis"
              [ngModel]="form().jurisdiction_axis"
              (ngModelChange)="patch({ jurisdiction_axis: $event })"
            >
              @for (axis of axes; track axis) {
                <nz-option
                  [nzValue]="axis"
                  [nzLabel]="'tp.enum.JurisdictionAxis.' + axis | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="b-year">
            <span>{{ 'tp.field.fiscalYear' | translate }}</span>
            <input
              id="b-year"
              nz-input
              type="number"
              name="year"
              [ngModel]="form().fiscal_year"
              (ngModelChange)="patch({ fiscal_year: toNum($event) })"
            />
          </label>
          <label class="field" for="b-study">
            <span>{{ 'tp.field.studyReference' | translate }}</span>
            <input
              id="b-study"
              nz-input
              name="study"
              [ngModel]="form().study_reference"
              (ngModelChange)="patch({ study_reference: $event })"
            />
          </label>
          <label class="field" for="b-sample">
            <span>{{ 'tp.field.sampleSize' | translate }}</span>
            <input
              id="b-sample"
              nz-input
              type="number"
              min="0"
              name="sample"
              [ngModel]="form().sample_size"
              (ngModelChange)="patch({ sample_size: toNum($event) })"
            />
          </label>
          <label class="field" for="b-min">
            <span>{{ 'tp.corridor.min' | translate }}</span>
            <input
              id="b-min"
              nz-input
              type="number"
              step="0.0001"
              name="min"
              [ngModel]="form().min_value"
              (ngModelChange)="patch({ min_value: toNum($event) })"
            />
          </label>
          <label class="field" for="b-q1">
            <span>{{ 'tp.corridor.q1' | translate }}</span>
            <input
              id="b-q1"
              nz-input
              type="number"
              step="0.0001"
              name="q1"
              [ngModel]="form().q1_value"
              (ngModelChange)="patch({ q1_value: toNum($event) })"
            />
          </label>
          <label class="field" for="b-median">
            <span>{{ 'tp.corridor.median' | translate }}</span>
            <input
              id="b-median"
              nz-input
              type="number"
              step="0.0001"
              name="median"
              [ngModel]="form().median_value"
              (ngModelChange)="patch({ median_value: toNum($event) })"
            />
          </label>
          <label class="field" for="b-q3">
            <span>{{ 'tp.corridor.q3' | translate }}</span>
            <input
              id="b-q3"
              nz-input
              type="number"
              step="0.0001"
              name="q3"
              [ngModel]="form().q3_value"
              (ngModelChange)="patch({ q3_value: toNum($event) })"
            />
          </label>
          <label class="field" for="b-max">
            <span>{{ 'tp.corridor.max' | translate }}</span>
            <input
              id="b-max"
              nz-input
              type="number"
              step="0.0001"
              name="max"
              [ngModel]="form().max_value"
              (ngModelChange)="patch({ max_value: toNum($event) })"
            />
          </label>
          @if (!orderValid()) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              [nzMessage]="'tp.benchmarks.orderInvalid' | translate"
            ></nz-alert>
          }
          <label class="field" for="b-notes">
            <span>{{ 'tp.field.notes' | translate }}</span>
            <textarea
              id="b-notes"
              nz-input
              rows="2"
              name="notes"
              [ngModel]="form().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            name="active"
            [ngModel]="form().is_active"
            (ngModelChange)="patch({ is_active: $event })"
            >{{ 'tp.field.active' | translate }}</label
          >
          <div class="actions">
            <button nz-button type="button" (click)="drawerOpen.set(false)">
              {{ 'tp.action.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              [disabled]="!formValid()"
              [nzLoading]="store.saving()"
            >
              {{ 'tp.action.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 160px;
      width: auto;
    }
    .row-actions {
      display: flex;
      gap: 4px;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 12px;
    }
  `,
})
export class BenchmarksComponent implements OnInit {
  protected readonly store = inject(BenchmarksStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly permissions = inject(PermissionsService);

  protected readonly categories = TP_SERVICE_CATEGORIES;
  protected readonly methods = TP_METHODS;
  protected readonly indicators = TP_INDICATORS;
  protected readonly axes = TP_AXES;
  protected readonly toNum = toNumber;

  protected readonly drawerOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly form = signal<BenchmarkForm>(emptyForm());

  protected readonly canWrite = computed(() => this.permissions.canWrite(TRANSFER_PRICING_MODULE));
  protected readonly orderValid = computed(() => {
    const form = this.form();
    return (
      form.min_value <= form.q1_value &&
      form.q1_value <= form.median_value &&
      form.median_value <= form.q3_value &&
      form.q3_value <= form.max_value
    );
  });
  protected readonly formValid = computed(
    () =>
      this.orderValid() &&
      this.form().study_reference.trim() !== '' &&
      this.form().fiscal_year > 2000,
  );

  ngOnInit(): void {
    void this.store.init();
  }

  protected show(indicator: TpIndicator, value: string): string {
    return formatIndicator(indicator, value);
  }

  protected patch(change: Partial<BenchmarkForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected openNew(): void {
    this.editingId.set(null);
    this.form.set(emptyForm());
    this.drawerOpen.set(true);
  }

  protected openEdit(row: TpBenchmark): void {
    this.editingId.set(row.id);
    this.form.set({
      service_category: row.service_category,
      tp_method: row.tp_method,
      profit_level_indicator: row.profit_level_indicator,
      fiscal_year: row.fiscal_year,
      jurisdiction_axis: row.jurisdiction_axis,
      study_reference: row.study_reference,
      sample_size: row.sample_size,
      min_value: toNumber(row.min_value),
      q1_value: toNumber(row.q1_value),
      median_value: toNumber(row.median_value),
      q3_value: toNumber(row.q3_value),
      max_value: toNumber(row.max_value),
      notes: row.notes ?? '',
      is_active: row.is_active,
    });
    this.drawerOpen.set(true);
  }

  protected async save(): Promise<void> {
    if (!this.formValid()) {
      return;
    }
    const form = this.form();
    const outcome = await this.store.save(this.editingId(), {
      service_category: form.service_category,
      tp_method: form.tp_method,
      profit_level_indicator: form.profit_level_indicator,
      fiscal_year: form.fiscal_year,
      jurisdiction_axis: form.jurisdiction_axis,
      study_reference: form.study_reference.trim(),
      sample_size: form.sample_size,
      min_value: form.min_value.toFixed(4),
      q1_value: form.q1_value.toFixed(4),
      median_value: form.median_value.toFixed(4),
      q3_value: form.q3_value.toFixed(4),
      max_value: form.max_value.toFixed(4),
      notes: blankToNull(form.notes),
      is_active: form.is_active,
    });
    if (outcome.ok) {
      this.message.success(this.translate.instant('tp.message.benchmarkSaved'));
      this.drawerOpen.set(false);
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }

  protected async remove(id: string): Promise<void> {
    const outcome = await this.store.remove(id);
    if (!outcome.ok) {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }
}
