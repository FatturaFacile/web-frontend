import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { catchError, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { ToolCalculatorsApiService } from '@core/api/tool-calculators-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import {
  VatCalculationMode,
  VatCalculatorInput,
  VatCountry,
} from '@core/models/tool-calculators.model';
import {
  AppMoneyPipe,
  KpiCardComponent,
  PageHeaderComponent,
  parseDecimal,
  TranslatePipe,
} from '@shared';
import { restoreState } from '../drafts/restore-state';
import { ToolDraftsPanelComponent } from '../drafts/tool-drafts-panel.component';
import { toolCalculation } from '../tool-calculation';

export interface VatRowState {
  amount: string;
  /** Null means the standard rate of the country. */
  rate: number | null;
}

export interface VatState {
  country: string;
  mode: VatCalculationMode;
  cashRounding: boolean;
  /** The day the rates must be in force; empty means today. */
  onDate: string;
  rows: VatRowState[];
}

function initialState(): VatState {
  return {
    country: 'CH',
    mode: 'net',
    cashRounding: false,
    onDate: '',
    rows: [{ amount: '', rate: null }],
  };
}

@Component({
  selector: 'app-vat-calculator',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    NzSelectModule,
    AppMoneyPipe,
    KpiCardComponent,
    PageHeaderComponent,
    ToolDraftsPanelComponent,
    TranslatePipe,
  ],
  templateUrl: './vat-calculator.component.html',
  styleUrl: '../tool-page.scss',
})
export class VatCalculatorComponent {
  private readonly api = inject(ToolCalculatorsApiService);
  private readonly i18n = inject(I18nService);

  protected readonly state = signal<VatState>(initialState());
  protected readonly copied = signal(false);

  private readonly rates = toSignal(
    toObservable(computed(() => this.state().onDate)).pipe(
      distinctUntilChanged(),
      switchMap((onDate) =>
        this.api.vatRates(onDate || undefined).pipe(
          map((response) => ({ countries: response.data.countries, failed: false })),
          catchError(() => of({ countries: [] as VatCountry[], failed: true })),
        ),
      ),
    ),
    { initialValue: { countries: [] as VatCountry[], failed: false } },
  );

  protected readonly countries = computed(() => this.rates().countries);
  protected readonly ratesFailed = computed(() => this.rates().failed);
  protected readonly country = computed(() =>
    this.countries().find((country) => country.country === this.state().country),
  );
  protected readonly rateOptions = computed(() => this.country()?.rates ?? []);

  /** Each row with its parsed amount and the rate that applies. */
  protected readonly rows = computed(() => {
    const locale = this.i18n.locale();
    const rates = this.rateOptions();
    let position = 0;
    return this.state().rows.map((row) => {
      const amount = parseDecimal(row.amount, locale);
      const valid = amount !== null && amount >= 0;
      return {
        text: row.amount,
        amount: valid ? amount : null,
        invalid: row.amount.trim() !== '' && !valid,
        rate: row.rate !== null && rates.includes(row.rate) ? row.rate : (rates[0] ?? null),
        /** The position of the row in the answer of the API. */
        position: valid ? position++ : null,
      };
    });
  });

  private readonly request = computed<VatCalculatorInput | null>(() => {
    const country = this.country();
    const { mode, cashRounding } = this.state();
    const rows = this.rows().flatMap((row) =>
      row.amount !== null && row.rate !== null ? [{ amount: row.amount, rate: row.rate }] : [],
    );
    return country === undefined || rows.length === 0
      ? null
      : {
          country: country.country,
          mode,
          cash_rounding: country.cash_rounding && cashRounding,
          rows,
        };
  });

  protected readonly calculation = toolCalculation(this.request, (input) =>
    this.api.calculateVat(input),
  );

  protected patch(change: Partial<VatState>): void {
    this.copied.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected chooseCountry(country: string): void {
    this.patch({ country, rows: this.state().rows.map((row) => ({ ...row, rate: null })) });
  }

  protected patchRow(index: number, change: Partial<VatRowState>): void {
    this.patch({
      rows: this.state().rows.map((row, i) => (i === index ? { ...row, ...change } : row)),
    });
  }

  protected addRow(): void {
    this.patch({ rows: [...this.state().rows, { amount: '', rate: null }] });
  }

  protected removeRow(index: number): void {
    this.patch({ rows: this.state().rows.filter((_, i) => i !== index) });
  }

  protected restore(payload: Record<string, unknown>): void {
    const state = restoreState(initialState(), payload);
    this.patch({
      ...state,
      rows: state.rows.map((row) => ({
        amount: typeof row?.amount === 'string' ? row.amount : '',
        rate: typeof row?.rate === 'number' ? row.rate : null,
      })),
    });
  }

  /** Puts the totals on the clipboard as plain text. */
  protected async copy(): Promise<void> {
    const result = this.calculation.result();
    if (result === null) {
      return;
    }
    const line = (key: string, value: number) =>
      `${this.i18n.translate(key)}: ${result.currency} ${value.toFixed(2)}`;
    const lines = [
      line('TOOLS.VAT_CALCULATOR.SUBTOTAL', result.subtotal),
      ...result.groups.map(
        (group) => line('TOOLS.VAT_CALCULATOR.VAT_AT', group.vat) + ` (${group.rate}%)`,
      ),
      line('TOOLS.VAT_CALCULATOR.VAT_TOTAL', result.vat_total),
      ...(result.rounding === 0 ? [] : [line('TOOLS.VAT_CALCULATOR.ROUNDING', result.rounding)]),
      line('TOOLS.VAT_CALCULATOR.TOTAL', result.total),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    this.copied.set(true);
  }
}
