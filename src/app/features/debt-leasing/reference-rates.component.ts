import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  DL_BENCHMARKS,
  DlBenchmark,
  DlReferenceRate,
  PermissionsService,
  TranslateService,
} from '@core';
import { DateFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { DEBT_LEASING_MODULE, DlOutcome, todayIso } from './debt-leasing.util';
import { OutcomeAlertComponent } from './outcome-alert.component';
import { ReferenceRatesStore } from './reference-rates.store';
import { rateInputsOf, RateRowValue } from './reference-rates.util';

/** Categories of the Italian usury rate (TEGM): the threshold is published for loans and for mortgages. */
const TEGM_CATEGORIES = ['loan', 'mortgage'] as const;

/**
 * Benchmark fixings (SARON, EURIBOR 3M / 6M, TEGM): the list with its filters and the bulk entry form. Saving the rates recalculates
 * the future installments of the floating loans, and the page says how many loans were recalculated.
 */
@Component({
  selector: 'app-dl-reference-rates',
  imports: [
    DateFormatPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    OutcomeAlertComponent,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [ReferenceRatesStore],
  styleUrl: './debt-leasing.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.DEBT_LEASING_RATES' | translate"
      [subtitle]="'debtLeasing.rates.subtitle' | translate"
    ></app-page-header>

    @if (canWrite) {
      <section class="main-card" [attr.aria-label]="'debtLeasing.rates.bulkTitle' | translate">
        <h3 class="section-title">{{ 'debtLeasing.rates.bulkTitle' | translate }}</h3>
        <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />
        @if (store.lastResult(); as result) {
          <nz-alert
            class="feedback"
            nzType="success"
            nzShowIcon
            nzCloseable
            data-test="bulk-result"
            [nzMessage]="
              'debtLeasing.rates.saved'
                | translate: { saved: result.saved, loans: result.recalculated_loans }
            "
          ></nz-alert>
        }
        <form [formGroup]="form" autocomplete="off" (ngSubmit)="save()">
          <div formArrayName="rows">
            @for (row of rows.controls; track row; let index = $index) {
              <div class="toolbar" [formGroupName]="index" [attr.data-test]="'rate-row-' + index">
                <label class="field" [for]="'dl-rate-benchmark-' + index">
                  <span>{{ 'debtLeasing.rates.benchmark' | translate }}</span>
                  <nz-select [nzId]="'dl-rate-benchmark-' + index" formControlName="benchmark">
                    @for (benchmark of benchmarks; track benchmark) {
                      <nz-option
                        [nzValue]="benchmark"
                        [nzLabel]="'debtLeasing.enum.benchmark.' + benchmark | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                @if (row.controls.benchmark.value === 'tegm_it') {
                  <label class="field" [for]="'dl-rate-category-' + index">
                    <span>{{ 'debtLeasing.rates.category' | translate }}</span>
                    <nz-select [nzId]="'dl-rate-category-' + index" formControlName="category">
                      @for (category of categories; track category) {
                        <nz-option
                          [nzValue]="category"
                          [nzLabel]="'debtLeasing.enum.rateCategory.' + category | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                }
                <label class="field" [for]="'dl-rate-date-' + index">
                  <span>{{ 'debtLeasing.rates.fixingDate' | translate }}</span>
                  <input
                    nz-input
                    [id]="'dl-rate-date-' + index"
                    type="date"
                    formControlName="fixing_date"
                  />
                </label>
                <label class="field" [for]="'dl-rate-value-' + index">
                  <span>{{ 'debtLeasing.rates.ratePercent' | translate }}</span>
                  <input
                    nz-input
                    [id]="'dl-rate-value-' + index"
                    inputmode="decimal"
                    formControlName="rate_percent"
                  />
                </label>
                <label class="field" [for]="'dl-rate-source-' + index">
                  <span>{{ 'debtLeasing.rates.source' | translate }}</span>
                  <input
                    nz-input
                    [id]="'dl-rate-source-' + index"
                    maxlength="80"
                    formControlName="source"
                  />
                </label>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="remove-row"
                  [disabled]="rows.length <= 1"
                  (click)="removeRow(index)"
                >
                  {{ 'debtLeasing.action.remove' | translate }}
                </button>
              </div>
            }
          </div>
          <div class="toolbar">
            <button nz-button type="button" data-test="add-row" (click)="addRow()">
              {{ 'debtLeasing.action.addRow' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-rates"
              [disabled]="!hasInput()"
              [nzLoading]="store.saving()"
            >
              {{ 'debtLeasing.action.saveRates' | translate }}
            </button>
          </div>
        </form>
      </section>
    }

    <div class="toolbar">
      <label class="field" for="dl-rates-filter">
        <span>{{ 'debtLeasing.rates.benchmark' | translate }}</span>
        <nz-select
          nzId="dl-rates-filter"
          nzAllowClear
          [(ngModel)]="benchmark"
          (ngModelChange)="reload()"
          data-test="benchmark-filter"
        >
          @for (item of benchmarks; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'debtLeasing.enum.benchmark.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="dl-rates-from">
        <span>{{ 'debtLeasing.rates.from' | translate }}</span>
        <input
          nz-input
          id="dl-rates-from"
          type="date"
          [(ngModel)]="from"
          (ngModelChange)="reload()"
        />
      </label>
      <label class="field" for="dl-rates-to">
        <span>{{ 'debtLeasing.rates.to' | translate }}</span>
        <input nz-input id="dl-rates-to" type="date" [(ngModel)]="to" (ngModelChange)="reload()" />
      </label>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        data-test="rates"
        [nzFrontPagination]="false"
        [nzData]="store.rates()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 50"
        (nzPageIndexChange)="page($event)"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'debtLeasing.rates.benchmark' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.rates.category' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.rates.fixingDate' | translate }}</th>
            <th scope="col" class="num">{{ 'debtLeasing.rates.ratePercent' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.rates.source' | translate }}</th>
            <th scope="col">{{ 'debtLeasing.field.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (rate of table.data; track rate.id) {
            <tr [attr.data-test]="'rate-' + rate.id">
              <th scope="row">{{ 'debtLeasing.enum.benchmark.' + rate.benchmark | translate }}</th>
              <td>
                @if (rate.category) {
                  {{ 'debtLeasing.enum.rateCategory.' + rate.category | translate }}
                } @else {
                  —
                }
              </td>
              <td>{{ rate.fixing_date | appDate: 'regional' }}</td>
              <td class="num">{{ rate.rate_percent }} %</td>
              <td>{{ rate.source ?? '—' }}</td>
              <td class="row-actions">
                @if (canWrite) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="delete-rate"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'debtLeasing.confirm.deleteRate' | translate"
                    (nzOnConfirm)="remove(rate)"
                  >
                    {{ 'debtLeasing.action.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!store.loading() && store.rates().length === 0) {
        <nz-empty [nzNotFoundContent]="'debtLeasing.empty.rates' | translate"></nz-empty>
      }
    </nz-spin>
  `,
})
export class ReferenceRatesComponent implements OnInit {
  protected readonly store = inject(ReferenceRatesStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(DEBT_LEASING_MODULE);
  protected readonly benchmarks = DL_BENCHMARKS;
  protected readonly categories = TEGM_CATEGORIES;
  protected readonly outcome = signal<DlOutcome | null>(null);

  protected benchmark: DlBenchmark | null = null;
  protected from = '';
  protected to = '';

  protected readonly form = this.fb.group({ rows: this.fb.array([this.rowGroup()]) });

  protected get rows() {
    return this.form.controls.rows;
  }

  ngOnInit(): void {
    void this.store.load();
  }

  private rowGroup() {
    return this.fb.group<RateRowValue>({
      benchmark: 'saron',
      category: 'loan',
      fixing_date: todayIso(),
      rate_percent: '',
      source: '',
    });
  }

  protected addRow(): void {
    this.rows.push(this.rowGroup());
  }

  protected removeRow(index: number): void {
    if (this.rows.length > 1) {
      this.rows.removeAt(index);
    }
  }

  /** The Save button waits for at least one row with a date and a rate. */
  protected hasInput(): boolean {
    return rateInputsOf(this.form.getRawValue().rows).length > 0;
  }

  protected reload(): void {
    this.page(1);
  }

  protected page(index: number): void {
    void this.store.load({
      page: index,
      ...(this.benchmark ? { benchmark: this.benchmark } : {}),
      ...(this.from ? { from: this.from } : {}),
      ...(this.to ? { to: this.to } : {}),
    });
  }

  protected async save(): Promise<void> {
    const rates = rateInputsOf(this.form.getRawValue().rows);
    if (rates.length === 0) {
      return;
    }
    const outcome = await this.store.save(rates);
    this.outcome.set(outcome.ok ? null : outcome);
    if (outcome.ok) {
      this.rows.clear();
      this.addRow();
    }
  }

  protected async remove(rate: DlReferenceRate): Promise<void> {
    const outcome = await this.store.remove(rate.id);
    if (outcome.ok) {
      this.outcome.set(null);
      this.message.success(this.i18n.instant('debtLeasing.message.rateDeleted'));
    } else {
      this.outcome.set(outcome);
    }
  }
}
