import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { FXP_CLAUSE_LOCALES, FxpClauseLocale, FxpPriceList, I18nService } from '@core';
import { RadioControlDirective, TranslatePipe } from '@shared';
import { FxPricingDetailStore } from './fx-pricing.stores';
import { percentText, rateText } from './fx-pricing.util';

/** Preview of the FX adjustment clause as the quote PDF prints it, in the language of the PDF. */
@Component({
  selector: 'app-fx-price-list-clause',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzRadioModule,
    NzSpinModule,
    RadioControlDirective,
    TranslatePipe,
  ],
  styleUrl: './fx-pricing.scss',
  template: `
    @if (!list().fx_clause_enabled) {
      <nz-alert
        class="feedback"
        nzType="info"
        nzShowIcon
        data-test="clause-disabled"
        [nzMessage]="'FXP.UI.clause.disabled' | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <span id="fxp-clause-lang-label">{{ 'FXP.UI.clause.language' | translate }}</span>
        <nz-radio-group
          aria-labelledby="fxp-clause-lang-label"
          nzButtonStyle="solid"
          data-test="clause-locale"
          [ngModel]="store.clauseLocale()"
          (ngModelChange)="select($event)"
        >
          @for (item of locales; track item) {
            <label
              [attr.for]="'fxp-clause-lang-' + item"
              appRadioControl
              nz-radio-button
              [nzValue]="item"
              >{{ 'FXP.UI.clause.lang.' + item | translate }}</label
            >
          }
        </nz-radio-group>
      </div>
    </div>

    <nz-spin [nzSpinning]="store.busy()">
      @if (store.clause(); as clause) {
        <article class="tester" data-test="clause-preview">
          <h4 data-test="clause-title">{{ clause.title }}</h4>
          <p data-test="clause-body">{{ clause.body }}</p>
          <dl class="facts">
            <div>
              <dt>{{ 'FXP.UI.clause.rate' | translate }}</dt>
              <dd data-test="clause-rate">{{ clause.rate_line }}</dd>
            </div>
            <div>
              <dt>{{ 'FXP.UI.field.fxSource' | translate }}</dt>
              <dd>{{ clause.source }}</dd>
            </div>
            <div>
              <dt>{{ 'FXP.UI.clause.threshold' | translate }}</dt>
              <dd>{{ clause.threshold }}</dd>
            </div>
          </dl>
          <span class="hint">{{
            'FXP.UI.clause.configured'
              | translate
                : {
                    rate: rate(list().pegged_fx_rate),
                    threshold: percent(list().fx_clause_threshold_pct),
                  }
          }}</span>
        </article>
      } @else if (!store.busy()) {
        <p class="hint" data-test="clause-empty">{{ 'FXP.UI.clause.empty' | translate }}</p>
      }
    </nz-spin>
  `,
})
export class FxPriceListClauseComponent {
  protected readonly store = inject(FxPricingDetailStore);
  private readonly i18n = inject(I18nService);

  readonly list = input.required<FxpPriceList>();

  protected readonly locales = FXP_CLAUSE_LOCALES;

  constructor() {
    effect(() => {
      // The preview follows the language of the interface until the user picks another one, and is read again when the list changes.
      this.list();
      const language = this.i18n.currentLanguage();

      untracked(() => {
        const chosen = this.store.clauseLocale();
        void this.store.loadClause(chosen ?? language);
      });
    });
  }

  protected select(locale: FxpClauseLocale | null): void {
    if (locale) {
      void this.store.loadClause(locale);
    }
  }

  protected rate(value: string): string {
    return rateText(value);
  }

  protected percent(value: string | null): string {
    return percentText(value);
  }
}
