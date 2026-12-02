import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FxpPriceList, FxpRepriceResult, FxpRepriceRow, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { FxPricingFeedbackComponent } from './fx-pricing-shared.components';
import { FxPricingRepricingStore, FxPricingSpotStore } from './fx-pricing.stores';
import {
  errorText,
  FxpFeedback,
  moneyText,
  percentText,
  plainDecimal,
  rateText,
  repriceActionColor,
  signedPercentText,
  signOf,
} from './fx-pricing.util';

/**
 * Guided repricing wizard of a price list after an FX corridor breach: 1. the deviation and the new rate, 2. the diff of the affected
 * items (with the option to preserve the manual overrides), 3. the confirmation and the result.
 */
@Component({
  selector: 'app-fx-repricing-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    FxPricingFeedbackComponent,
    NzAlertModule,
    NzButtonModule,
    NzIconModule,
    NzInputNumberModule,
    NzModalModule,
    NzSpinModule,
    NzStatisticModule,
    NzStepsModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [FxPricingRepricingStore, FxPricingSpotStore],
  styleUrl: './fx-pricing.scss',
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzWidth]="1080"
      [nzTitle]="'FXP.UI.wizard.title' | translate"
      [nzFooter]="null"
      [nzMaskClosable]="false"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        @if (store.list(); as list) {
          <div data-test="wizard">
            <nz-steps class="wizard-steps" nzSize="small" [nzCurrent]="store.step()">
              <nz-step [nzTitle]="'FXP.UI.wizard.step1' | translate"></nz-step>
              <nz-step [nzTitle]="'FXP.UI.wizard.step2' | translate"></nz-step>
              <nz-step [nzTitle]="'FXP.UI.wizard.step3' | translate"></nz-step>
            </nz-steps>

            <app-fx-pricing-feedback [feedback]="errorFeedback()"></app-fx-pricing-feedback>

            <div class="wizard-body">
              @switch (store.step()) {
                @case (0) {
                  <section data-test="wizard-step-1">
                    <h4>{{ list.code }} · {{ pair(list) }}</h4>
                    @if (store.proposal(); as proposal) {
                      <dl class="facts">
                        <div>
                          <dt>{{ 'FXP.UI.banner.reference' | translate }}</dt>
                          <dd data-test="wizard-reference">{{ rate(proposal.reference_rate) }}</dd>
                        </div>
                        <div>
                          <dt>{{ 'FXP.UI.banner.spot' | translate }}</dt>
                          <dd data-test="wizard-spot">{{ rate(proposal.detected_spot_rate) }}</dd>
                        </div>
                        <div>
                          <dt>{{ 'FXP.UI.banner.deviation' | translate }}</dt>
                          <dd data-test="wizard-deviation">
                            {{ signedPercent(proposal.deviation_pct) }}
                          </dd>
                        </div>
                        <div>
                          <dt>{{ 'FXP.UI.banner.days' | translate }}</dt>
                          <dd>{{ proposal.breach_days }}</dd>
                        </div>
                        <div>
                          <dt>{{ 'FXP.UI.banner.proposed' | translate }}</dt>
                          <dd data-test="wizard-proposed">
                            {{ rate(proposal.proposed_new_fx_rate) }}
                          </dd>
                        </div>
                      </dl>
                    }
                    <dl class="facts">
                      <div>
                        <dt>{{ 'FXP.UI.wizard.currentRate' | translate }}</dt>
                        <dd data-test="wizard-current">{{ rate(list.pegged_fx_rate) }}</dd>
                      </div>
                      <div>
                        <dt>{{ 'FXP.UI.field.fxSource' | translate }}</dt>
                        <dd>{{ 'FXP.V.FX_SOURCE.' + list.fx_source | translate }}</dd>
                      </div>
                    </dl>

                    <div class="toolbar">
                      <label class="field" for="fxp-wizard-rate">
                        <span>{{ 'FXP.UI.wizard.newRate' | translate }} *</span>
                        <nz-input-number
                          nzId="fxp-wizard-rate"
                          data-test="wizard-rate"
                          [nzMin]="0"
                          [nzStep]="0.0001"
                          [ngModel]="store.newRate()"
                          (ngModelChange)="store.setRate($event)"
                        ></nz-input-number>
                      </label>
                      @if (store.proposal(); as proposal) {
                        <button
                          nz-button
                          type="button"
                          data-test="use-proposed"
                          (click)="useProposed(proposal.proposed_new_fx_rate)"
                        >
                          {{ 'FXP.UI.wizard.useProposed' | translate }}
                        </button>
                      }
                      <button
                        nz-button
                        type="button"
                        data-test="use-spot"
                        [nzLoading]="spot.loading()"
                        (click)="useSpot(list)"
                      >
                        {{ 'FXP.UI.btn.useSpot' | translate }}
                      </button>
                    </div>
                    @if (spot.spot(); as latest) {
                      <p class="hint" data-test="wizard-spot-info">
                        {{
                          'FXP.UI.form.spotInfo'
                            | translate
                              : {
                                  pair: latest.from + '/' + latest.to,
                                  rate: rate(latest.rate),
                                  date: latest.effective_date,
                                  source: latest.source,
                                }
                        }}
                      </p>
                    }
                    @if (spot.error(); as spotError) {
                      <p class="hint" role="alert" data-test="wizard-spot-error">
                        {{ text(spotError) }}
                      </p>
                    }

                    <div class="wizard-actions">
                      <button nz-button type="button" data-test="wizard-cancel" (click)="close()">
                        {{ 'FXP.UI.btn.cancel' | translate }}
                      </button>
                      <button
                        nz-button
                        nzType="primary"
                        type="button"
                        data-test="wizard-next"
                        [disabled]="!store.canContinue() || store.loading()"
                        [nzLoading]="store.loading()"
                        (click)="store.loadPreview()"
                      >
                        {{ 'FXP.UI.wizard.showImpact' | translate }}
                      </button>
                    </div>
                  </section>
                }
                @case (1) {
                  <section data-test="wizard-step-2">
                    <div class="toolbar">
                      <label class="field inline" for="fxp-wizard-preserve">
                        <nz-switch
                          nzId="fxp-wizard-preserve"
                          data-test="wizard-preserve"
                          [ngModel]="store.preserveOverrides()"
                          (ngModelChange)="store.setPreserve($event)"
                        ></nz-switch>
                        <span>{{ 'FXP.UI.wizard.preserveOverrides' | translate }}</span>
                      </label>
                    </div>
                    <span class="hint">{{ 'FXP.UI.wizard.preserveHint' | translate }}</span>

                    @if (store.summary(); as summary) {
                      <div class="kpi-grid" data-test="wizard-summary">
                        <nz-statistic
                          [nzValue]="'' + summary.total"
                          [nzTitle]="'FXP.UI.wizard.sumTotal' | translate"
                        ></nz-statistic>
                        <nz-statistic
                          [nzValue]="'' + summary.auto_updated"
                          [nzTitle]="'FXP.UI.wizard.sumUpdated' | translate"
                        ></nz-statistic>
                        <nz-statistic
                          [nzValue]="'' + summary.overrides_preserved"
                          [nzTitle]="'FXP.UI.wizard.sumPreserved' | translate"
                        ></nz-statistic>
                        <nz-statistic
                          [nzValue]="'' + summary.overrides_recalculated"
                          [nzTitle]="'FXP.UI.wizard.sumRecalculated' | translate"
                        ></nz-statistic>
                        <nz-statistic
                          [nzValue]="'' + summary.margin_breaches_after"
                          [nzTitle]="'FXP.UI.wizard.sumBreaches' | translate"
                        ></nz-statistic>
                        <nz-statistic
                          [nzValue]="signedPercent(summary.average_delta_pct)"
                          [nzTitle]="'FXP.UI.wizard.sumAverage' | translate"
                        ></nz-statistic>
                      </div>
                      @if (summary.margin_breaches_after > 0) {
                        <nz-alert
                          nzType="warning"
                          nzShowIcon
                          data-test="wizard-breach-warning"
                          [nzMessage]="
                            'FXP.UI.wizard.breachWarning'
                              | translate: { count: summary.margin_breaches_after }
                          "
                        ></nz-alert>
                      }
                    }

                    <nz-spin [nzSpinning]="store.loading()">
                      <nz-table
                        #diff
                        nzSize="small"
                        [nzData]="store.rows()"
                        [nzPageSize]="10"
                        [nzScroll]="{ x: '900px' }"
                        [nzNoResult]="'FXP.UI.wizard.noRows' | translate"
                      >
                        <thead>
                          <tr>
                            <th>{{ 'FXP.UI.col.product' | translate }}</th>
                            <th class="amount">{{ 'FXP.UI.col.oldPrice' | translate }}</th>
                            <th class="amount">{{ 'FXP.UI.col.newRaw' | translate }}</th>
                            <th class="amount">{{ 'FXP.UI.col.newRounded' | translate }}</th>
                            <th class="amount">{{ 'FXP.UI.col.delta' | translate }}</th>
                            <th class="amount">{{ 'FXP.UI.col.marginBefore' | translate }}</th>
                            <th class="amount">{{ 'FXP.UI.col.marginAfter' | translate }}</th>
                            <th>{{ 'FXP.UI.col.action' | translate }}</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (row of diff.data; track row.item_id) {
                            <tr
                              data-test="diff-row"
                              [class.row-override]="row.is_manual_override"
                              [class.row-breached]="row.margin_breach_after"
                              [class.row-no-base]="row.action === 'NO_BASE'"
                            >
                              <td>
                                <strong>{{ row.sku }}</strong>
                                <div class="hint">{{ row.product_name }}</div>
                                @if (row.is_manual_override) {
                                  <nz-tag nzColor="gold" data-test="override-tag">{{
                                    'FXP.UI.items.manualOverride' | translate
                                  }}</nz-tag>
                                }
                              </td>
                              <td class="amount">{{ money(row.old_price, list) }}</td>
                              <td class="amount">{{ money(row.new_raw_price, list) }}</td>
                              <td class="amount">
                                <strong>{{ money(row.new_price, list) }}</strong>
                              </td>
                              <td class="amount">
                                @switch (sign(row.delta_pct)) {
                                  @case ('up') {
                                    <nz-icon nzType="arrow-up" aria-hidden="true"></nz-icon>
                                  }
                                  @case ('down') {
                                    <nz-icon nzType="arrow-down" aria-hidden="true"></nz-icon>
                                  }
                                }
                                {{ signedPercent(row.delta_pct) }}
                              </td>
                              <td class="amount">{{ percent(row.margin_before_pct) }}</td>
                              <td class="amount">
                                {{ percent(row.margin_after_pct) }}
                                @if (row.margin_breach_after) {
                                  <nz-tag nzColor="error" data-test="row-breach">{{
                                    'FXP.V.MARGIN_STATUS.BREACHED' | translate
                                  }}</nz-tag>
                                }
                              </td>
                              <td>
                                <nz-tag [nzColor]="actionColor(row)">{{
                                  'FXP.V.REPRICE_ACTION.' + row.action | translate
                                }}</nz-tag>
                              </td>
                            </tr>
                          }
                        </tbody>
                      </nz-table>
                    </nz-spin>

                    <div class="wizard-actions">
                      <button
                        nz-button
                        type="button"
                        data-test="wizard-back"
                        (click)="store.back()"
                      >
                        {{ 'FXP.UI.btn.back' | translate }}
                      </button>
                      <button
                        nz-button
                        nzType="primary"
                        type="button"
                        data-test="wizard-to-confirm"
                        [disabled]="store.loading() || !store.preview()"
                        (click)="store.toConfirm()"
                      >
                        {{ 'FXP.UI.btn.next' | translate }}
                      </button>
                    </div>
                  </section>
                }
                @default {
                  <section data-test="wizard-step-3">
                    @if (store.result(); as result) {
                      <nz-alert
                        nzType="success"
                        nzShowIcon
                        data-test="wizard-result"
                        [nzMessage]="'FXP.UI.wizard.resultTitle' | translate"
                        [nzDescription]="
                          'FXP.UI.wizard.resultText'
                            | translate
                              : {
                                  rate: rate(result.new_fx_rate),
                                  count: result.summary.auto_updated,
                                }
                        "
                      ></nz-alert>
                      <div class="kpi-grid">
                        <nz-statistic
                          [nzValue]="'' + result.summary.auto_updated"
                          [nzTitle]="'FXP.UI.wizard.sumUpdated' | translate"
                        ></nz-statistic>
                        <nz-statistic
                          [nzValue]="'' + result.summary.overrides_preserved"
                          [nzTitle]="'FXP.UI.wizard.sumPreserved' | translate"
                        ></nz-statistic>
                        <nz-statistic
                          [nzValue]="'' + result.summary.overrides_recalculated"
                          [nzTitle]="'FXP.UI.wizard.sumRecalculated' | translate"
                        ></nz-statistic>
                        <nz-statistic
                          [nzValue]="'' + result.summary.margin_breaches_after"
                          [nzTitle]="'FXP.UI.wizard.sumBreaches' | translate"
                        ></nz-statistic>
                      </div>
                      <div class="wizard-actions">
                        <button
                          nz-button
                          nzType="primary"
                          type="button"
                          data-test="wizard-close"
                          (click)="close()"
                        >
                          {{ 'FXP.UI.btn.close' | translate }}
                        </button>
                      </div>
                    } @else {
                      <nz-alert
                        nzType="warning"
                        nzShowIcon
                        [nzMessage]="'FXP.UI.wizard.confirmTitle' | translate"
                        [nzDescription]="
                          'FXP.UI.wizard.confirmText'
                            | translate
                              : {
                                  code: list.code,
                                  from: rate(list.pegged_fx_rate),
                                  to: rate('' + (store.newRate() ?? '')),
                                  count: store.summary()?.total ?? 0,
                                }
                        "
                      ></nz-alert>
                      <p class="hint" data-test="wizard-confirm-preserve">
                        {{
                          (store.preserveOverrides()
                            ? 'FXP.UI.wizard.confirmPreserve'
                            : 'FXP.UI.wizard.confirmRecalculate'
                          ) | translate
                        }}
                      </p>
                      <div class="wizard-actions">
                        <button
                          nz-button
                          type="button"
                          data-test="wizard-back"
                          [disabled]="store.applying()"
                          (click)="store.back()"
                        >
                          {{ 'FXP.UI.btn.back' | translate }}
                        </button>
                        <button
                          nz-button
                          nzType="primary"
                          type="button"
                          data-test="wizard-apply"
                          [nzLoading]="store.applying()"
                          [disabled]="store.applying()"
                          (click)="apply()"
                        >
                          {{ 'FXP.UI.wizard.apply' | translate }}
                        </button>
                      </div>
                    }
                  </section>
                }
              }
            </div>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class FxRepricingWizardComponent {
  protected readonly store = inject(FxPricingRepricingStore);
  protected readonly spot = inject(FxPricingSpotStore);
  private readonly i18n = inject(I18nService);

  /** The price list to reprice (its pending proposal gives the suggested rate). */
  readonly list = input<FxpPriceList | null>(null);
  readonly visible = model<boolean>(false);
  /** The repricing was applied: the host reads the list again. */
  readonly applied = output<FxpRepriceResult>();

  protected readonly errorFeedback = computed<FxpFeedback | null>(() => {
    const error = this.store.error();
    return error ? { type: 'error', key: '', outcome: error } : null;
  });

  private opened = false;

  constructor() {
    effect(() => {
      const visible = this.visible();
      const list = this.list();

      untracked(() => {
        if (visible && list && !this.opened) {
          this.opened = true;
          this.spot.clear();
          this.store.open(list, list.pending_proposal);
        } else if (!visible && this.opened) {
          this.opened = false;
          this.store.reset();
          this.spot.clear();
        }
      });
    });
  }

  protected close(): void {
    this.visible.set(false);
  }

  protected useProposed(rate: string): void {
    this.store.setRate(Number(rate));
  }

  protected async useSpot(list: FxpPriceList): Promise<void> {
    const latest = await this.spot.fetch(list.base_currency, list.target_currency, list.fx_source);
    if (latest) {
      this.store.setRate(Number(latest.rate));
    }
  }

  protected async apply(): Promise<void> {
    const outcome = await this.store.apply();
    const result = this.store.result();
    if (outcome.ok && result) {
      this.applied.emit(result);
    }
  }

  protected pair(list: FxpPriceList): string {
    return `${list.base_currency}/${list.target_currency}`;
  }

  protected rate(value: string): string {
    return rateText(value);
  }

  protected percent(value: string | null): string {
    return percentText(value);
  }

  protected signedPercent(value: string | null): string {
    return signedPercentText(value);
  }

  protected sign(value: string | null): 'up' | 'down' | 'flat' {
    return signOf(value);
  }

  protected money(value: string | null, list: FxpPriceList): string {
    return moneyText(value, list.target_currency);
  }

  protected plain(value: string | null): string {
    return plainDecimal(value, 2);
  }

  protected actionColor(row: FxpRepriceRow): string {
    return repriceActionColor(row.action);
  }

  protected text(outcome: Parameters<typeof errorText>[0]): string {
    return errorText(outcome, (key, params) => this.i18n.translate(key, params));
  }
}
