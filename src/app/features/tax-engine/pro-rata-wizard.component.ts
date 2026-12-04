import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  I18nService,
  TaxEngineApiService,
  TeAllocationMethod,
  TeProRataPreview,
  TeVatCode,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { TaxEngineDictionaryStore } from './tax-engine.stores';
import {
  attempt,
  errorText,
  fromIsoDate,
  TeOutcome,
  timelineSegments,
  toAmount,
  toIsoDate,
  toNumber,
} from './tax-engine.util';

/**
 * Pro rata temporis split wizard ("Wizard di scorporo pro-rata cambio aliquota"). Step 1 picks the VAT code, the service period and the amount, step 2
 * shows the period on a bar cut at the legal date of the rate change with the day count, the base and the VAT of every part against the single-rate
 * VAT, step 3 shows the rounding and confirms. Opened by the simulator when a period crosses a rate change, or by hand for a contract line; the
 * `confirmed` event carries the calculated parts so the caller can replace the document line by them.
 */
@Component({
  selector: 'app-pro-rata-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './tax-engine.scss',
  template: `
    <nz-card class="te-card">
      <nz-steps [nzCurrent]="step()" nzSize="small" data-test="wizard-steps">
        <nz-step [nzTitle]="'TAXENG.WIZ.stepSelect' | translate"></nz-step>
        <nz-step [nzTitle]="'TAXENG.WIZ.stepPreview' | translate"></nz-step>
        <nz-step [nzTitle]="'TAXENG.WIZ.stepConfirm' | translate"></nz-step>
      </nz-steps>

      @if (errorMessage(); as message) {
        <nz-alert
          class="te-feedback"
          data-test="wizard-error"
          nzType="error"
          nzShowIcon
          [nzMessage]="message"
        ></nz-alert>
      }

      <nz-spin [nzSpinning]="loading()">
        @switch (step()) {
          @case (0) {
            <div class="te-form-grid" data-test="step-select">
              <label class="te-field">
                <span>{{ 'TAXENG.WIZ.vatCode' | translate }}</span>
                <nz-select
                  nzShowSearch
                  data-test="vat-code"
                  [ngModel]="vatCode()"
                  (ngModelChange)="vatCode.set($event)"
                >
                  @for (code of codes(); track code.code) {
                    <nz-option [nzValue]="code.code" [nzLabel]="code.code + ' - ' + code.name"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="te-field">
                <span>{{ 'TAXENG.WIZ.periodStart' | translate }}</span>
                <nz-date-picker
                  data-test="period-start"
                  [ngModel]="periodStart()"
                  (ngModelChange)="periodStart.set($event)"
                ></nz-date-picker>
              </label>
              <label class="te-field">
                <span>{{ 'TAXENG.WIZ.periodEnd' | translate }}</span>
                <nz-date-picker
                  data-test="period-end"
                  [ngModel]="periodEnd()"
                  (ngModelChange)="periodEnd.set($event)"
                ></nz-date-picker>
              </label>
              <label class="te-field">
                <span>{{ 'TAXENG.WIZ.amount' | translate }}</span>
                <nz-input-number
                  data-test="net-amount"
                  [nzMin]="0"
                  [nzStep]="100"
                  [ngModel]="netAmount()"
                  (ngModelChange)="netAmount.set($event ?? 0)"
                ></nz-input-number>
              </label>
              <label class="te-field">
                <span>{{ 'TAXENG.WIZ.currency' | translate }}</span>
                <input
                  nz-input
                  maxlength="3"
                  data-test="currency"
                  [ngModel]="currency()"
                  (ngModelChange)="currency.set($event)"
                />
              </label>
              <label class="te-field">
                <span>{{ 'TAXENG.WIZ.method' | translate }}</span>
                <nz-select
                  data-test="method"
                  [ngModel]="method()"
                  (ngModelChange)="method.set($event)"
                >
                  @for (option of methods(); track option.value) {
                    <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
                  }
                </nz-select>
              </label>
            </div>
            <div class="te-actions">
              <button
                nz-button
                nzType="primary"
                data-test="preview"
                [disabled]="!canPreview()"
                (click)="preview()"
              >
                {{ 'TAXENG.WIZ.preview' | translate }}
              </button>
            </div>
          }
          @case (1) {
            @if (result(); as r) {
              <div data-test="step-preview">
                @if (!r.is_pro_rata_split) {
                  <nz-alert
                    class="te-feedback"
                    data-test="no-split"
                    nzType="info"
                    nzShowIcon
                    [nzMessage]="'TAXENG.WIZ.noSplit' | translate"
                  ></nz-alert>
                } @else {
                  <nz-alert
                    class="te-feedback"
                    nzType="warning"
                    nzShowIcon
                    [nzMessage]="'TAXENG.WIZ.splitAt' | translate: { date: r.boundary_dates.join(', ') }"
                  ></nz-alert>
                }
                <div class="te-timeline" data-test="timeline">
                  @for (segment of segments(); track segment.line.period_start) {
                    <div
                      class="te-timeline__segment"
                      [class.te-timeline__segment--alt]="segment.index % 2 === 1"
                      [style.left.%]="segment.left"
                      [style.width.%]="segment.width"
                    >
                      <strong>{{ segment.line.rate_percent }} %</strong>
                      <small>{{ segment.line.period_start }} - {{ segment.line.period_end }}</small>
                    </div>
                  }
                </div>
                <nz-table #partsTable [nzData]="r.lines" nzSize="small" [nzShowPagination]="false" data-test="parts">
                  <thead>
                    <tr>
                      <th>{{ 'TAXENG.COL.period' | translate }}</th>
                      <th>{{ 'TAXENG.COL.days' | translate }}</th>
                      <th>{{ 'TAXENG.COL.share' | translate }}</th>
                      <th>{{ 'TAXENG.COL.rate' | translate }}</th>
                      <th class="te-num">{{ 'TAXENG.COL.net' | translate }}</th>
                      <th class="te-num">{{ 'TAXENG.COL.vat' | translate }}</th>
                      <th>{{ 'TAXENG.COL.estv' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (line of partsTable.data; track line.period_start) {
                      <tr>
                        <td>{{ line.period_start }} - {{ line.period_end }}</td>
                        <td>{{ line.days }}</td>
                        <td>{{ line.allocation_share | number: '1.2-2' }} %</td>
                        <td>{{ line.rate_percent }} %</td>
                        <td class="te-num">{{ line.net_amount | number: '1.2-2' }}</td>
                        <td class="te-num">{{ line.vat_amount | number: '1.2-2' }}</td>
                        <td>{{ line.estv_form_code_ch ?? '-' }}</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
                <div class="te-compare" data-test="compare">
                  <span
                    >{{ 'TAXENG.WIZ.singleRateVat' | translate }}:
                    <strong>{{ singleRateVat() | number: '1.2-2' }}</strong></span
                  >
                  <span
                    >{{ 'TAXENG.WIZ.splitVat' | translate }}:
                    <strong>{{ r.total_vat_amount | number: '1.2-2' }}</strong></span
                  >
                  <nz-tag [nzColor]="difference() === 0 ? 'default' : 'orange'">
                    {{ 'TAXENG.WIZ.difference' | translate }}: {{ difference() | number: '1.2-2' }}
                  </nz-tag>
                </div>
                <div class="te-actions">
                  <button nz-button data-test="back" (click)="step.set(0)">
                    {{ 'TAXENG.WIZ.back' | translate }}
                  </button>
                  <button nz-button nzType="primary" data-test="next" (click)="step.set(2)">
                    {{ 'TAXENG.WIZ.next' | translate }}
                  </button>
                </div>
              </div>
            }
          }
          @default {
            @if (result(); as r) {
              <div data-test="step-confirm">
                <p>
                  {{ 'TAXENG.WIZ.rounding' | translate }}:
                  <strong data-test="rounding">{{ r.rounding_adjustment }} {{ r.lines.length > 0 ? currency() : '' }}</strong>
                </p>
                <p>
                  {{ 'TAXENG.WIZ.totals' | translate }}:
                  {{ r.total_net_amount | number: '1.2-2' }} + {{ r.total_vat_amount | number: '1.2-2' }} =
                  <strong>{{ r.total_gross_amount | number: '1.2-2' }}</strong>
                </p>
                @if (confirmedAt()) {
                  <nz-alert
                    class="te-feedback"
                    data-test="confirmed"
                    nzType="success"
                    nzShowIcon
                    [nzMessage]="'TAXENG.WIZ.confirmed' | translate"
                  ></nz-alert>
                }
                <div class="te-actions">
                  <button nz-button data-test="back" (click)="step.set(1)">
                    {{ 'TAXENG.WIZ.back' | translate }}
                  </button>
                  <button nz-button nzType="primary" data-test="confirm" (click)="confirm(r)">
                    {{ 'TAXENG.WIZ.confirm' | translate }}
                  </button>
                </div>
              </div>
            }
          }
        }
      </nz-spin>
    </nz-card>
  `,
})
export class ProRataWizardComponent implements OnInit {
  private readonly api = inject(TaxEngineApiService);
  private readonly i18n = inject(I18nService);
  private readonly dictionary = inject(TaxEngineDictionaryStore);
  private readonly route = inject(ActivatedRoute, { optional: true });

  /** Facts of the document line the wizard starts from. */
  readonly prefill = input<{ vatCode?: string; from?: string; to?: string; net?: string; currency?: string } | null>(null);
  /** The parts the user confirmed: the caller replaces the document line by them. */
  readonly confirmed = output<TeProRataPreview>();

  protected readonly step = signal(0);
  protected readonly loading = signal(false);
  protected readonly result = signal<TeProRataPreview | null>(null);
  protected readonly confirmedAt = signal<string | null>(null);
  private readonly failure = signal<TeOutcome | null>(null);

  protected readonly codes = signal<TeVatCode[]>([]);
  protected readonly vatCode = signal('CH-STD');
  protected readonly periodStart = signal<Date | null>(null);
  protected readonly periodEnd = signal<Date | null>(null);
  protected readonly netAmount = signal(12000);
  protected readonly currency = signal('CHF');
  protected readonly method = signal<TeAllocationMethod>('day_count');

  protected readonly methods = computed(() => this.dictionary.catalogs()?.allocation_methods ?? []);
  protected readonly segments = computed(() => timelineSegments(this.result()?.lines ?? []));
  protected readonly canPreview = computed(
    () => this.vatCode() !== '' && this.periodStart() !== null && this.periodEnd() !== null && this.currency().length === 3,
  );
  /** VAT of the whole amount at the rate of the first part: what the invoice would carry without the split. */
  protected readonly singleRateVat = computed(() => {
    const first = this.result()?.lines[0];
    return first ? (toNumber(this.result()?.total_net_amount) * toNumber(first.rate_percent)) / 100 : 0;
  });
  protected readonly difference = computed(
    () => Math.round((toNumber(this.result()?.total_vat_amount) - this.singleRateVat()) * 100) / 100,
  );
  protected readonly errorMessage = computed(() => {
    const failure = this.failure();
    return failure ? errorText(failure, (key, params) => this.i18n.translate(key, params)) : null;
  });

  ngOnInit(): void {
    void this.dictionary.load();
    const query = this.route?.snapshot.queryParamMap;
    const start = this.prefill();
    this.vatCode.set(start?.vatCode ?? query?.get('vat_code') ?? this.vatCode());
    this.periodStart.set(fromIsoDate(start?.from ?? query?.get('from')));
    this.periodEnd.set(fromIsoDate(start?.to ?? query?.get('to')));
    this.netAmount.set(toNumber(start?.net ?? query?.get('net')) || this.netAmount());
    this.currency.set((start?.currency ?? query?.get('currency') ?? this.currency()).toUpperCase());
    void this.loadCodes();
  }

  protected async preview(): Promise<void> {
    const from = this.periodStart();
    const to = this.periodEnd();
    if (!from || !to) {
      return;
    }
    this.loading.set(true);
    this.failure.set(null);
    this.confirmedAt.set(null);
    const outcome = await attempt(async () => {
      const response = await firstValueFrom(
        this.api.previewProRata({
          vat_code: this.vatCode(),
          service_period_start_date: toIsoDate(from),
          service_period_end_date: toIsoDate(to),
          net_amount: toAmount(this.netAmount()),
          currency: this.currency().toUpperCase(),
          allocation_method: this.method(),
        }),
      );
      this.result.set(response.data);
      this.step.set(1);
    });
    if (!outcome.ok) {
      this.failure.set(outcome);
    }
    this.loading.set(false);
  }

  protected confirm(result: TeProRataPreview): void {
    this.confirmedAt.set(new Date().toISOString());
    this.confirmed.emit(result);
  }

  private async loadCodes(): Promise<void> {
    try {
      const response = await firstValueFrom(this.api.listVatRates({}));
      this.codes.set(response.data.filter((code) => code.intervals.length > 1 || code.tax_category !== 'out_of_scope'));
    } catch {
      this.codes.set([]);
    }
  }
}

/** The wizard as a page of the tax engine. */
@Component({
  selector: 'app-pro-rata-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, ProRataWizardComponent, TranslatePipe],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.TAX_ENGINE_PRO_RATA' | translate"
      [subtitle]="'TAXENG.WIZ.subtitle' | translate"
    ></app-page-header>
    <app-pro-rata-wizard></app-pro-rata-wizard>
  `,
})
export class ProRataPageComponent {}
