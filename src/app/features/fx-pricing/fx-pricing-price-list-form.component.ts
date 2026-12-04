import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  FXP_CURRENCIES,
  FxpCurrency,
  FxpFxSource,
  FxpPegSource,
  FxpPriceList,
  FxpPriceListPayload,
  I18nService,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  FxPricingFeedbackComponent,
  FxRoundingTesterComponent,
} from './fx-pricing-shared.components';
import { FxPricingLookupStore, FxPricingSpotStore } from './fx-pricing.stores';
import {
  blankPriceListForm,
  errorText,
  FxpFeedback,
  nameOf,
  plainDecimal,
  priceListFormOf,
  priceListFormValid,
  priceListPayloadOf,
} from './fx-pricing.util';

/** Create and edit form of a currency price list: pair and pegged rate, source, markup, rounding, minimum margin, FX clause and validity. */
@Component({
  selector: 'app-fx-price-list-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FxPricingFeedbackComponent,
    FxRoundingTesterComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [FxPricingSpotStore],
  styleUrl: './fx-pricing.scss',
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" data-test="price-list-form" novalidate>
      <app-fx-pricing-feedback [feedback]="error()"></app-fx-pricing-feedback>

      <h4 class="section-title">{{ 'FXP.UI.form.sectionIdentity' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="fxp-pl-code">
          <span>{{ 'FXP.UI.field.code' | translate }} *</span>
          <input
            nz-input
            id="fxp-pl-code"
            maxlength="40"
            formControlName="code"
            aria-required="true"
          />
        </label>
        <label class="field wide" for="fxp-pl-name">
          <span>{{ 'FXP.UI.field.name' | translate }} *</span>
          <input
            nz-input
            id="fxp-pl-name"
            maxlength="160"
            formControlName="name"
            aria-required="true"
          />
        </label>
        <label class="field inline" for="fxp-pl-active">
          <nz-switch nzId="fxp-pl-active" formControlName="is_active"></nz-switch>
          <span>{{ 'FXP.UI.field.active' | translate }}</span>
        </label>
      </div>

      <h4 class="section-title">{{ 'FXP.UI.form.sectionPeg' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="fxp-pl-peg">
          <span>{{ 'FXP.UI.field.pegSource' | translate }} *</span>
          <nz-select nzId="fxp-pl-peg" formControlName="peg_source_type">
            @for (item of pegSources(); track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'FXP.V.PEG_SOURCE.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        @if (value().peg_source_type === 'BASE_PRICE_LIST') {
          <label class="field" for="fxp-pl-base">
            <span>{{ 'FXP.UI.field.basePriceList' | translate }} *</span>
            <nz-select
              nzId="fxp-pl-base"
              nzShowSearch
              nzAllowClear
              formControlName="base_price_list_id"
              [nzPlaceHolder]="'FXP.UI.form.basePriceListPlaceholder' | translate"
            >
              @for (item of lookup.basePriceLists(); track item.id) {
                <nz-option
                  [nzValue]="item.id"
                  [nzLabel]="item.name + ' (' + item.currency + ')'"
                ></nz-option>
              }
            </nz-select>
          </label>
        }
        <label class="field" for="fxp-pl-base-currency">
          <span>{{ 'FXP.UI.field.baseCurrency' | translate }} *</span>
          <nz-select nzId="fxp-pl-base-currency" formControlName="base_currency">
            @for (item of currencies(); track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'FXP.V.CURRENCY.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="fxp-pl-target-currency">
          <span>{{ 'FXP.UI.field.targetCurrency' | translate }} *</span>
          <nz-select nzId="fxp-pl-target-currency" formControlName="target_currency">
            @for (item of currencies(); track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'FXP.V.CURRENCY.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        @if (samePair()) {
          <span class="hint wide" role="alert" data-test="same-currency">{{
            'FXP.ERR.same_currency' | translate
          }}</span>
        }
        <label class="field" for="fxp-pl-fx-source">
          <span>{{ 'FXP.UI.field.fxSource' | translate }} *</span>
          <nz-select nzId="fxp-pl-fx-source" formControlName="fx_source">
            @for (item of fxSources(); track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'FXP.V.FX_SOURCE.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <div class="field">
          <label for="fxp-pl-rate">
            <span class="hint">{{ 'FXP.UI.field.peggedRate' | translate }} *</span>
          </label>
          <nz-input-number
            nzId="fxp-pl-rate"
            data-test="pegged-rate"
            [nzMin]="0"
            [nzStep]="0.0001"
            formControlName="pegged_fx_rate"
          ></nz-input-number>
          <button
            nz-button
            type="button"
            nzSize="small"
            data-test="use-spot"
            [nzLoading]="spot.loading()"
            [disabled]="samePair() || spot.loading()"
            (click)="useSpot()"
          >
            {{ 'FXP.UI.btn.useSpot' | translate }}
          </button>
          @if (spot.spot(); as rate) {
            <span class="hint" data-test="spot-info">{{
              'FXP.UI.form.spotInfo'
                | translate
                  : {
                      pair: rate.from + '/' + rate.to,
                      rate: plain(rate.rate),
                      date: rate.effective_date,
                      source: rate.source,
                    }
            }}</span>
          }
          @if (spot.error(); as spotError) {
            <span class="hint" role="alert" data-test="spot-error">{{ spotText(spotError) }}</span>
          }
        </div>
        <label class="field" for="fxp-pl-markup">
          <span>{{ 'FXP.UI.field.markup' | translate }} (%)</span>
          <nz-input-number
            nzId="fxp-pl-markup"
            [nzMin]="-99.9999"
            [nzMax]="1000"
            [nzStep]="0.5"
            formControlName="markup_percentage"
          ></nz-input-number>
        </label>
      </div>

      <h4 class="section-title">{{ 'FXP.UI.form.sectionRounding' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="fxp-pl-rounding">
          <span>{{ 'FXP.UI.field.roundingProfile' | translate }}</span>
          <nz-select nzId="fxp-pl-rounding" nzAllowClear formControlName="rounding_profile_id">
            @for (item of lookup.profiles(); track item.id) {
              <nz-option [nzValue]="item.id" [nzLabel]="profileName(item)"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="fxp-pl-margin">
          <span>{{ 'FXP.UI.field.minMargin' | translate }} (%)</span>
          <nz-input-number
            nzId="fxp-pl-margin"
            [nzMin]="0"
            [nzMax]="99.9999"
            [nzStep]="0.5"
            formControlName="min_margin_percentage"
          ></nz-input-number>
          @if (lookup.defaults(); as defaults) {
            <span class="hint">{{
              'FXP.UI.hint.minMargin' | translate: { value: plain(defaults.min_margin_percentage) }
            }}</span>
          }
        </label>
        <div class="wide">
          @if (value().rounding_profile_id) {
            <app-fx-rounding-tester
              inputId="fxp-pl-tester-amount"
              [profileId]="value().rounding_profile_id"
            ></app-fx-rounding-tester>
          } @else {
            <span class="hint" data-test="tester-needs-profile">{{
              'FXP.UI.tester.pickProfile' | translate
            }}</span>
          }
        </div>
      </div>

      <h4 class="section-title">{{ 'FXP.UI.form.sectionClause' | translate }}</h4>
      <div class="form-grid">
        <label class="field inline wide" for="fxp-pl-clause">
          <nz-switch
            nzId="fxp-pl-clause"
            data-test="clause-switch"
            formControlName="fx_clause_enabled"
          ></nz-switch>
          <span>{{ 'FXP.UI.field.clauseEnabled' | translate }}</span>
        </label>
        <span class="hint wide">{{ 'FXP.UI.hint.clause' | translate }}</span>
        @if (value().fx_clause_enabled) {
          <label class="field" for="fxp-pl-clause-threshold">
            <span>{{ 'FXP.UI.field.clauseThreshold' | translate }} (%) *</span>
            <nz-input-number
              nzId="fxp-pl-clause-threshold"
              [nzMin]="0.01"
              [nzMax]="100"
              [nzStep]="0.5"
              formControlName="fx_clause_threshold_pct"
            ></nz-input-number>
          </label>
          <label class="field" for="fxp-pl-clause-template">
            <span>{{ 'FXP.UI.field.clauseTemplate' | translate }}</span>
            <input
              nz-input
              id="fxp-pl-clause-template"
              maxlength="120"
              formControlName="fx_clause_template_key"
            />
          </label>
        }
      </div>

      <h4 class="section-title">{{ 'FXP.UI.form.sectionValidity' | translate }}</h4>
      <div class="form-grid">
        <label class="field" for="fxp-pl-from">
          <span>{{ 'FXP.UI.field.validFrom' | translate }}</span>
          <input nz-input id="fxp-pl-from" type="date" formControlName="valid_from" />
        </label>
        <label class="field" for="fxp-pl-to">
          <span>{{ 'FXP.UI.field.validTo' | translate }}</span>
          <input nz-input id="fxp-pl-to" type="date" formControlName="valid_to" />
        </label>
        @if (validityInvalid()) {
          <span class="hint wide" role="alert" data-test="validity-error">{{
            'FXP.ERR.validity_range_invalid' | translate
          }}</span>
        }
      </div>

      <div class="row-actions">
        <button
          nz-button
          nzType="primary"
          type="submit"
          data-test="save"
          [disabled]="!canSubmit() || busy()"
          [nzLoading]="busy()"
        >
          {{ 'FXP.UI.btn.save' | translate }}
        </button>
        <button nz-button type="button" data-test="cancel" (click)="cancelled.emit()">
          {{ 'FXP.UI.btn.cancel' | translate }}
        </button>
      </div>
    </form>
  `,
})
export class FxPriceListFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly i18n = inject(I18nService);
  protected readonly lookup = inject(FxPricingLookupStore);
  protected readonly spot = inject(FxPricingSpotStore);

  readonly list = input<FxpPriceList | null>(null);
  readonly busy = input<boolean>(false);
  readonly error = input<FxpFeedback | null>(null);

  readonly submitted = output<FxpPriceListPayload>();
  readonly cancelled = output<void>();

  protected readonly form = this.fb.group({
    code: this.fb.control('', [Validators.required, Validators.maxLength(40)]),
    name: this.fb.control('', [Validators.required, Validators.maxLength(160)]),
    peg_source_type: this.fb.control<FxpPegSource>('BASE_PRICE_LIST'),
    base_price_list_id: this.fb.control<string | null>(null),
    base_currency: this.fb.control<FxpCurrency>('EUR'),
    target_currency: this.fb.control<FxpCurrency>('CHF'),
    pegged_fx_rate: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    fx_source: this.fb.control<FxpFxSource>('SNB_BNS'),
    markup_percentage: this.fb.control<number | null>(null),
    rounding_profile_id: this.fb.control<string | null>(null),
    min_margin_percentage: this.fb.control<number | null>(null),
    fx_clause_enabled: this.fb.control(false),
    fx_clause_threshold_pct: this.fb.control<number | null>(null),
    fx_clause_template_key: this.fb.control(''),
    valid_from: this.fb.control(''),
    valid_to: this.fb.control(''),
    is_active: this.fb.control(true),
  });

  protected readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  protected readonly pegSources = computed(
    () =>
      this.lookup.enums()?.peg_sources ?? [
        'BASE_PRICE_LIST',
        'LAST_PURCHASE_COST',
        'STANDARD_COST',
      ],
  );
  protected readonly currencies = computed(
    () => this.lookup.enums()?.currencies ?? [...FXP_CURRENCIES],
  );
  protected readonly fxSources = computed(
    () => this.lookup.enums()?.fx_sources ?? ['SNB_BNS', 'ECB_BCE', 'ESTV_AFC', 'MANUAL'],
  );
  protected readonly samePair = computed(
    () => this.value().base_currency === this.value().target_currency,
  );
  protected readonly validityInvalid = computed(() => {
    const { valid_from, valid_to } = this.value();
    return !!valid_from && !!valid_to && valid_to < valid_from;
  });
  protected readonly canSubmit = computed(() => {
    const value = this.value();
    const clauseOk = !value.fx_clause_enabled || (value.fx_clause_threshold_pct ?? 0) > 0;

    return clauseOk && priceListFormValid(value);
  });

  constructor() {
    // The currency of the chosen base price list is the base currency of the pair, when the pricing supports it.
    this.form.controls.base_price_list_id.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((id) => this.onBaseChanged(id));

    effect(() => {
      const list = this.list();
      const defaults = this.lookup.defaults();
      const company = this.lookup.companyCurrency();

      untracked(() => {
        if (list) {
          this.form.reset(priceListFormOf(list));
          return;
        }
        // The defaults of the dictionary arrive after the form opened: never overwrite what the user already typed.
        if (this.form.dirty) {
          return;
        }
        const base = FXP_CURRENCIES.find((item) => item === company) ?? 'EUR';
        const target: FxpCurrency = base === 'CHF' ? 'EUR' : 'CHF';
        this.form.reset(blankPriceListForm(base, target, defaults?.clause_template_key ?? ''));
      });
    });
  }

  async ngOnInit(): Promise<void> {
    await Promise.all([
      this.lookup.load(),
      this.lookup.loadProfiles(),
      this.lookup.loadBasePriceLists(),
    ]);
  }

  private onBaseChanged(id: string | null): void {
    const base = this.lookup.basePriceLists().find((item) => item.id === id);
    const currency = FXP_CURRENCIES.find((item) => item === base?.currency?.toUpperCase());
    if (currency) {
      this.form.controls.base_currency.setValue(currency);
    }
  }

  /** Fills the pegged rate with the latest spot rate of the pair from the chosen source. */
  protected async useSpot(): Promise<void> {
    const { base_currency, target_currency, fx_source } = this.form.getRawValue();
    const rate = await this.spot.fetch(base_currency, target_currency, fx_source);
    if (rate) {
      this.form.controls.pegged_fx_rate.setValue(Number(rate.rate));
      this.form.controls.pegged_fx_rate.markAsDirty();
    }
  }

  protected submit(): void {
    if (!this.canSubmit()) {
      return;
    }
    this.submitted.emit(priceListPayloadOf(this.form.getRawValue()));
  }

  protected profileName(profile: { name: string; name_key: string | null }): string {
    return nameOf(profile, (key) => this.i18n.translate(key));
  }

  protected plain(value: string): string {
    return plainDecimal(value, 2);
  }

  protected spotText(error: Parameters<typeof errorText>[0]): string {
    return errorText(error, (key, params) => this.i18n.translate(key, params));
  }
}
