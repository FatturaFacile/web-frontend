import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { catchError, map, of } from 'rxjs';
import { ToolCalculatorsApiService } from '@core/api/tool-calculators-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { MarginInput, MarginMode, VatCountry } from '@core/models/tool-calculators.model';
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

export interface MarginState {
  country: string;
  /** Null means the standard rate of the country. */
  vatRate: number | null;
  cost: string;
  mode: MarginMode;
  /** The price, markup or margin, depending on the mode. */
  value: string;
  discount: string;
}

function initialState(): MarginState {
  return { country: 'CH', vatRate: null, cost: '', mode: 'price', value: '', discount: '' };
}

@Component({
  selector: 'app-margin-calculator',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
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
  templateUrl: './margin-calculator.component.html',
  styleUrl: '../tool-page.scss',
})
export class MarginCalculatorComponent {
  private readonly api = inject(ToolCalculatorsApiService);
  private readonly i18n = inject(I18nService);

  protected readonly modes: readonly MarginMode[] = ['price', 'markup', 'margin'];
  protected readonly state = signal<MarginState>(initialState());
  protected readonly copied = signal(false);

  protected readonly countries = toSignal(
    this.api.vatRates().pipe(
      map((response) => response.data.countries),
      catchError(() => of([] as VatCountry[])),
    ),
    { initialValue: [] as VatCountry[] },
  );

  private readonly country = computed(() =>
    this.countries().find((country) => country.country === this.state().country),
  );
  protected readonly currency = computed(() => this.country()?.currency ?? 'CHF');
  protected readonly rateOptions = computed(() => this.country()?.rates ?? []);
  protected readonly vatRate = computed(() => {
    const chosen = this.state().vatRate;
    const rates = this.rateOptions();
    return chosen !== null && rates.includes(chosen) ? chosen : (rates[0] ?? null);
  });

  private readonly numbers = computed(() => {
    const locale = this.i18n.locale();
    const { cost, value, discount } = this.state();
    return {
      cost: parseDecimal(cost, locale),
      value: parseDecimal(value, locale),
      discount: parseDecimal(discount, locale),
    };
  });

  /** The translation keys of the fields that cannot be used. */
  protected readonly errors = computed(() => {
    const { cost, value, discount, mode } = this.state();
    const numbers = this.numbers();
    const amountError = (text: string, number: number | null) =>
      text.trim() !== '' && (number === null || number < 0)
        ? 'TOOLS.CALCULATION.INVALID_AMOUNT'
        : null;
    let valueError: string | null = null;
    if (mode === 'price') {
      valueError = amountError(value, numbers.value);
    } else if (value.trim() !== '' && numbers.value === null) {
      valueError = 'TOOLS.CALCULATION.INVALID_NUMBER';
    } else if (mode === 'margin' && (numbers.value ?? 0) >= 100) {
      valueError = 'TOOLS.MARGIN_CALCULATOR.MARGIN_LIMIT';
    } else if (mode === 'markup' && (numbers.value ?? 0) < -100) {
      valueError = 'TOOLS.CALCULATION.INVALID_NUMBER';
    }
    const discountError =
      discount.trim() !== '' &&
      (numbers.discount === null || numbers.discount < 0 || numbers.discount > 100)
        ? 'TOOLS.MARGIN_CALCULATOR.DISCOUNT_LIMIT'
        : null;
    return { cost: amountError(cost, numbers.cost), value: valueError, discount: discountError };
  });

  private readonly request = computed<MarginInput | null>(() => {
    const { cost, value, discount } = this.numbers();
    const rate = this.vatRate();
    const errors = this.errors();
    if (cost === null || value === null || rate === null || errors.cost || errors.value) {
      return null;
    }
    const { country, mode } = this.state();
    return {
      country,
      vat_rate: rate,
      cost,
      mode,
      value,
      discount_percent: errors.discount ? null : discount,
    };
  });

  protected readonly calculation = toolCalculation(this.request, (input) =>
    this.api.calculateMargin(input),
  );

  protected patch(change: Partial<MarginState>): void {
    this.copied.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected restore(payload: Record<string, unknown>): void {
    this.patch(restoreState(initialState(), payload));
  }

  /** Puts the figures of the list price on the clipboard as plain text. */
  protected async copy(): Promise<void> {
    const result = this.calculation.result();
    if (result === null) {
      return;
    }
    const money = (key: string, value: number) =>
      `${this.i18n.translate(key)}: ${result.currency} ${value.toFixed(2)}`;
    const percent = (key: string, value: number | null) =>
      value === null ? [] : [`${this.i18n.translate(key)}: ${value}%`];
    const block = result.list;
    const lines = [
      money('TOOLS.MARGIN_CALCULATOR.PRICE', block.price),
      money('TOOLS.MARGIN_CALCULATOR.PROFIT', block.profit),
      ...percent('TOOLS.MARGIN_CALCULATOR.MARKUP', block.markup_percent),
      ...percent('TOOLS.MARGIN_CALCULATOR.MARGIN', block.margin_percent),
      money('TOOLS.MARGIN_CALCULATOR.VAT', block.vat),
      money('TOOLS.MARGIN_CALCULATOR.GROSS', block.gross),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    this.copied.set(true);
  }
}
