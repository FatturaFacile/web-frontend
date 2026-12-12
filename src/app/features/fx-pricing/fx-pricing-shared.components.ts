import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FxpMargin, FxpPriceList, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { FxPricingTesterStore } from './fx-pricing.stores';
import {
  canPreviewRounding,
  corridorColor,
  errorText,
  FxpFeedback,
  FxpRoundingRules,
  hasConversion,
  moneyText,
  percentText,
  PREVIEW_DEBOUNCE_MS,
  previewPayloadOf,
  rateText,
  plainDecimal,
  signedPercentText,
  signOf,
} from './fx-pricing.util';

/** Success or refusal of a write: the refusal is the dictionary text of the API code (`FXP.ERR.<code>`). */
@Component({
  selector: 'app-fx-pricing-feedback',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule],
  template: `
    @if (feedback(); as item) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="item.type"
        [nzMessage]="text(item)"
      ></nz-alert>
    }
  `,
  styles: [':host{display:block}.feedback{margin-bottom:16px}'],
})
export class FxPricingFeedbackComponent {
  private readonly i18n = inject(I18nService);

  readonly feedback = input<FxpFeedback | null>(null);

  protected text(item: FxpFeedback): string {
    return item.type === 'success'
      ? this.i18n.translate(item.key)
      : errorText(item.outcome, (key, params) => this.i18n.translate(key, params));
  }
}

/**
 * The live rounding tester: type any amount and see the raw value, the rounded price, the difference and the strategy applied.
 * It tries a stored profile (`profileId`) or the rules typed in a form (`rules`); the API is asked after the last keystroke.
 */
@Component({
  selector: 'app-fx-rounding-tester',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzIconModule,
    NzInputNumberModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [FxPricingTesterStore],
  styleUrl: './fx-pricing.scss',
  template: `
    <section class="tester" data-test="rounding-tester">
      <h4>{{ 'FXP.UI.tester.title' | translate }}</h4>
      <label class="field" [attr.for]="inputId()">
        <span>{{ 'FXP.UI.tester.amount' | translate }}</span>
        <nz-input-number
          [nzId]="inputId()"
          data-test="tester-amount"
          [nzMin]="0"
          [nzStep]="0.05"
          [ngModel]="amount()"
          [ngModelOptions]="{ standalone: true }"
          (ngModelChange)="amount.set($event)"
        ></nz-input-number>
      </label>
      <span class="hint">{{ 'FXP.UI.tester.hint' | translate }}</span>

      @if (store.error(); as error) {
        <nz-alert
          nzType="error"
          nzShowIcon
          data-test="tester-error"
          [nzMessage]="errorMessage(error)"
        ></nz-alert>
      }

      <div class="tester-result" aria-live="polite" data-test="tester-result">
        @if (store.result(); as result) {
          <div class="metric">
            <span class="label">{{ 'FXP.UI.tester.raw' | translate }}</span>
            <span class="value" data-test="tester-raw">{{ plain(result.raw) }}</span>
          </div>
          <div class="metric">
            <span class="label">{{ 'FXP.UI.tester.rounded' | translate }}</span>
            <strong class="value" data-test="tester-rounded">{{ plain(result.rounded) }}</strong>
          </div>
          <div class="metric">
            <span class="label">{{ 'FXP.UI.tester.delta' | translate }}</span>
            <span class="value" data-test="tester-delta">
              @switch (sign(result.delta)) {
                @case ('up') {
                  <nz-icon nzType="arrow-up" aria-hidden="true"></nz-icon>
                }
                @case ('down') {
                  <nz-icon nzType="arrow-down" aria-hidden="true"></nz-icon>
                }
                @default {
                  <nz-icon nzType="minus" aria-hidden="true"></nz-icon>
                }
              }
              {{ plain(result.delta) }} ({{ signedPercent(result.delta_percent) }})
            </span>
          </div>
          <div class="metric">
            <span class="label">{{ 'FXP.UI.tester.strategy' | translate }}</span>
            <span data-test="tester-strategy">
              <nz-tag>{{
                'FXP.V.ROUNDING_STRATEGY.' + result.applied_strategy | translate
              }}</nz-tag>
              @if (result.tier_applied) {
                <nz-tag nzColor="blue" data-test="tester-tier">{{
                  'FXP.UI.tester.tierApplied' | translate
                }}</nz-tag>
              }
            </span>
          </div>
        } @else if (!store.loading()) {
          <span class="hint" data-test="tester-empty">{{ 'FXP.UI.tester.empty' | translate }}</span>
        }
      </div>
    </section>
  `,
})
export class FxRoundingTesterComponent {
  protected readonly store = inject(FxPricingTesterStore);
  private readonly i18n = inject(I18nService);

  /** A stored profile to test; it wins over `rules`. */
  readonly profileId = input<string | null>(null);
  /** The rules typed in a form. */
  readonly rules = input<FxpRoundingRules | null>(null);
  readonly inputId = input<string>('fxp-tester-amount');

  protected readonly amount = signal<number | null>(47.83);

  constructor() {
    effect((onCleanup) => {
      const amount = this.amount();
      const payload = canPreviewRounding(amount)
        ? previewPayloadOf(amount, this.profileId(), this.rules())
        : null;

      if (payload === null) {
        untracked(() => this.store.clear());
        return;
      }

      const timer = setTimeout(() => void this.store.run(payload), PREVIEW_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected plain(value: string): string {
    return plainDecimal(value, 2);
  }

  protected signedPercent(value: string): string {
    return signedPercentText(value);
  }

  protected sign(value: string): 'up' | 'down' | 'flat' {
    return signOf(value);
  }

  protected errorMessage(error: Parameters<typeof errorText>[0]): string {
    return errorText(error, (key, params) => this.i18n.translate(key, params));
  }
}

/**
 * Banner of a price list whose spot rate has been outside the FX corridor for the configured number of days: the repricing
 * proposal, with the days, the deviation, the reference and the spot rate, the button of the guided repricing and the dismissal.
 */
@Component({
  selector: 'app-fx-breach-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, NzPopconfirmModule, NzTagModule, TranslatePipe],
  styleUrl: './fx-pricing.scss',
  template: `
    @if (list().pending_proposal; as proposal) {
      <nz-alert
        class="banner"
        nzType="error"
        nzShowIcon
        role="alert"
        data-test="breach-banner"
        [nzMessage]="'FXP.UI.banner.title' | translate: { code: list().code, pair: pair() }"
        [nzDescription]="description"
        [nzAction]="actions"
      ></nz-alert>

      <ng-template #description>
        <p>
          {{
            (list().corridor?.last_breach_direction === 'BELOW_LOWER'
              ? 'FXP.UI.banner.textBelow'
              : 'FXP.UI.banner.textAbove'
            )
              | translate
                : { days: proposal.breach_days, deviation: percent(proposal.deviation_pct) }
          }}
        </p>
        <dl class="banner-facts">
          <div>
            <dt class="hint">{{ 'FXP.UI.banner.days' | translate }}</dt>
            <dd data-test="banner-days">{{ proposal.breach_days }}</dd>
          </div>
          <div>
            <dt class="hint">{{ 'FXP.UI.banner.deviation' | translate }}</dt>
            <dd data-test="banner-deviation">{{ signedPercent(proposal.deviation_pct) }}</dd>
          </div>
          <div>
            <dt class="hint">{{ 'FXP.UI.banner.reference' | translate }}</dt>
            <dd data-test="banner-reference">{{ rate(proposal.reference_rate) }}</dd>
          </div>
          <div>
            <dt class="hint">{{ 'FXP.UI.banner.spot' | translate }}</dt>
            <dd data-test="banner-spot">{{ rate(proposal.detected_spot_rate) }}</dd>
          </div>
          <div>
            <dt class="hint">{{ 'FXP.UI.banner.proposed' | translate }}</dt>
            <dd data-test="banner-proposed">{{ rate(proposal.proposed_new_fx_rate) }}</dd>
          </div>
        </dl>
      </ng-template>

      <ng-template #actions>
        @if (canWrite()) {
          <div class="row-actions">
            <button
              nz-button
              nzType="primary"
              data-test="banner-reprice"
              (click)="reprice.emit(list())"
            >
              {{ 'FXP.UI.banner.reprice' | translate }}
            </button>
            <button
              nz-button
              data-test="banner-dismiss"
              nz-popconfirm
              [nzPopconfirmTitle]="'FXP.UI.banner.dismissConfirm' | translate"
              (nzOnConfirm)="dismiss.emit(proposal.id)"
            >
              {{ 'FXP.UI.banner.dismiss' | translate }}
            </button>
          </div>
        }
      </ng-template>
    }
  `,
})
export class FxBreachBannerComponent {
  readonly list = input.required<FxpPriceList>();
  readonly canWrite = input<boolean>(true);
  /** Opens the guided repricing wizard for the list. */
  readonly reprice = output<FxpPriceList>();
  /** Dismisses the proposal (its id). */
  readonly dismiss = output<string>();

  protected pair(): string {
    return `${this.list().base_currency}/${this.list().target_currency}`;
  }

  protected percent(value: string): string {
    return percentText(value);
  }

  protected signedPercent(value: string): string {
    return signedPercentText(value);
  }

  protected rate(value: string): string {
    return rateText(value);
  }
}

/** Tag of the corridor status of a price list (green in the corridor, orange outside, red with a proposal). */
@Component({
  selector: 'app-fx-corridor-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTagModule, TranslatePipe],
  template: `
    @if (status(); as value) {
      <nz-tag [nzColor]="color(value)" data-test="corridor-tag">{{
        'FXP.V.CORRIDOR_STATUS.' + value | translate
      }}</nz-tag>
    } @else {
      <span class="hint" data-test="corridor-none">{{ 'FXP.UI.corridor.none' | translate }}</span>
    }
  `,
  styles: [':host{display:inline-block}.hint{font-size:12px;opacity:.75}'],
})
export class FxCorridorTagComponent {
  readonly status = input<FxpPriceList['corridor_status']>(null);

  protected color(status: NonNullable<FxpPriceList['corridor_status']>): string {
    return corridorColor(status);
  }
}

/** The conversion breakdown of a margin: supplier cost, spot rate, converted cost, real margin against the required minimum. */
@Component({
  selector: 'app-fx-margin-breakdown',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTagModule, TranslatePipe],
  styleUrl: './fx-pricing.scss',
  template: `
    @if (margin(); as m) {
      <dl class="breakdown" data-test="margin-breakdown">
        @if (m.margin_status === 'UNAVAILABLE') {
          <dt>{{ 'FXP.V.MARGIN_STATUS.UNAVAILABLE' | translate }}</dt>
          <dd data-test="breakdown-reason">
            {{
              (m.reason ? 'FXP.V.NO_MARGIN_REASON.' + m.reason : 'FXP.UI.guard.noReason')
                | translate
            }}
          </dd>
        }
        <dt>{{ 'FXP.UI.guard.sellingPrice' | translate }}</dt>
        <dd data-test="breakdown-selling">{{ money(m.net_selling_price, m.currency) }}</dd>
        <dt>{{ 'FXP.UI.guard.supplierCost' | translate }}</dt>
        <dd data-test="breakdown-cost">
          {{ money(m.purchase_cost_original, m.purchase_currency) }}
        </dd>
        @if (m.cost_basis) {
          <dt>{{ 'FXP.UI.guard.costBasis' | translate }}</dt>
          <dd>{{ 'FXP.V.COST_BASIS.' + m.cost_basis | translate }}</dd>
        }
        @if (converts(m)) {
          <dt>{{ 'FXP.UI.guard.spotRate' | translate }}</dt>
          <dd data-test="breakdown-rate">{{ rate(m.spot_fx_rate) }}</dd>
          <dt>{{ 'FXP.UI.guard.spotDate' | translate }}</dt>
          <dd>{{ m.spot_fx_rate_date ?? '—' }} · {{ m.spot_fx_rate_source ?? '—' }}</dd>
        }
        <dt>{{ 'FXP.UI.guard.convertedCost' | translate }}</dt>
        <dd data-test="breakdown-converted">{{ money(m.converted_purchase_cost, m.currency) }}</dd>
        <dt>{{ 'FXP.UI.guard.realMargin' | translate }}</dt>
        <dd data-test="breakdown-margin">{{ percent(m.calculated_margin_pct) }}</dd>
        <dt>{{ 'FXP.UI.guard.requiredMargin' | translate }}</dt>
        <dd data-test="breakdown-required">{{ percent(m.required_min_margin_pct) }}</dd>
        @if (m.threshold_source) {
          <dt>{{ 'FXP.UI.guard.thresholdSource' | translate }}</dt>
          <dd data-test="breakdown-source">
            {{ 'FXP.V.THRESHOLD_SOURCE.' + m.threshold_source | translate }}
          </dd>
        }
      </dl>
    }
  `,
})
export class FxMarginBreakdownComponent {
  readonly margin = input<FxpMargin | null>(null);

  protected money(value: string | null, currency: string | null): string {
    return moneyText(value, currency);
  }

  protected percent(value: string | null): string {
    return percentText(value);
  }

  protected rate(value: string | null): string {
    return rateText(value);
  }

  protected converts(margin: FxpMargin): boolean {
    return hasConversion(margin);
  }
}
