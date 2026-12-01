import { Component, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierLabels } from '../../core/supplier-labels';
import { SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { RatingKpi, tierColor } from '../../domain/rating.model';
import { RatingStore } from '../../state/rating-billing.stores';
import { severityColor } from '../../ui/colors';
import { SupplierStateComponent } from '../../ui/supplier-ui.components';

/**
 * `/supplier-area/rating`: how the buyer rates the supplier (ISO 9001 vendor rating): tier, score and its change, the four
 * KPIs with the counts behind them, compliance blocks and what to improve. Only the own rating is ever shown.
 */
@Component({
  selector: 'app-supplier-rating-page',
  imports: [NzAlertModule, NzProgressModule, NzTagModule, SupplierTranslatePipe, SupplierStateComponent],
  providers: [RatingStore],
  template: `
    <h1>{{ 'VENDOR_RATING.PORTAL.TITLE' | st }}</h1>
    <p class="muted">{{ 'VENDOR_RATING.PORTAL.INTRO' | st }}</p>

    <app-supplier-state [loading]="store.loading()" [error]="store.error()" (retry)="store.load()">
      @if (store.rating(); as rating) {
        @if (!rating.rated) {
          <nz-alert nzType="info" nzShowIcon [nzMessage]="'VENDOR_RATING.PORTAL.NOT_RATED' | st" />
        } @else {
          <section class="overview" aria-live="polite">
            @if (rating.tier; as tier) {
              <nz-tag class="tier" [nzColor]="tierColor(tier)">
                {{ 'VENDOR_RATING.TIER.' + tier + '.NAME' | st }}
              </nz-tag>
              <span>{{ 'VENDOR_RATING.TIER.' + tier + '.MEANING' | st }}</span>
            }
            <div class="score">
              <span class="score-value">{{ fmt.score(rating.totalScore) }}</span>
              <span class="muted">/ 100</span>
              @if (rating.scoreDelta !== null) {
                <span [class.up]="rating.scoreDelta > 0" [class.down]="rating.scoreDelta < 0">
                  {{ rating.scoreDelta > 0 ? '+' : '' }}{{ fmt.score(rating.scoreDelta) }}
                </span>
              }
              @if (rating.previousTier; as previous) {
                <span class="muted">
                  {{ 'VENDOR_RATING.COLUMN.PREVIOUS_TIER' | st }}: {{ 'VENDOR_RATING.TIER.' + previous + '.NAME' | st }}
                </span>
              }
            </div>
            @if (rating.periodFrom && rating.periodTo) {
              <p class="muted">
                {{
                  'VENDOR_RATING.SCORECARD.PERIOD'
                    | st: { from: fmt.date(rating.periodFrom), to: fmt.date(rating.periodTo) }
                }}
              </p>
            }
            @if (rating.computedAt) {
              <p class="muted">{{ 'VENDOR_RATING.COLUMN.UPDATED' | st }}: {{ fmt.dateTime(rating.computedAt) }}</p>
            }
          </section>
        }

        @if (rating.blockingReasons.length > 0) {
          <nz-alert
            class="gap"
            nzType="error"
            nzShowIcon
            role="alert"
            [nzMessage]="'VENDOR_RATING.SCORECARD.BLOCKING' | st"
            [nzDescription]="blocks"
          />
          <ng-template #blocks>
            <ul>
              @for (block of rating.blockingReasons; track block.requirementId) {
                <li>
                  {{ labels.documentNameOf(block.code) }} -
                  {{ 'SUPPLIER_QUALIFICATION.REASON.' + block.reason | st }}
                </li>
              }
            </ul>
          </ng-template>
        }

        @if (rating.kpis.length > 0) {
          <h2>{{ 'VENDOR_RATING.SCORECARD.BREAKDOWN' | st }}</h2>
          <div class="kpis">
            @for (kpi of rating.kpis; track kpi.key) {
              <article class="kpi" [attr.data-kpi]="kpi.key">
                <h3>{{ 'VENDOR_RATING.KPI.' + kpi.key.toUpperCase() + '.NAME' | st }}</h3>
                <p class="muted">{{ 'VENDOR_RATING.KPI.' + kpi.key.toUpperCase() + '.DESCRIPTION' | st }}</p>
                @if (kpi.dataAvailable && kpi.value !== null) {
                  <nz-progress [nzPercent]="kpi.value" nzSize="small" />
                  <dl>
                    <div>
                      <dt>{{ 'VENDOR_RATING.KPI.VALUE' | st }}</dt>
                      <dd>{{ fmt.score(kpi.value) }}</dd>
                    </div>
                    <div>
                      <dt>{{ 'VENDOR_RATING.KPI.WEIGHT' | st }}</dt>
                      <dd>{{ fmt.number(kpi.weight, 2) }} %</dd>
                    </div>
                    <div>
                      <dt>{{ 'VENDOR_RATING.KPI.EFFECTIVE_WEIGHT' | st }}</dt>
                      <dd>{{ fmt.number(kpi.effectiveWeight, 2) }} %</dd>
                    </div>
                  </dl>
                  @for (entry of sampleOf(kpi); track entry.key) {
                    <div class="sample">
                      <span>{{ 'VENDOR_RATING.SAMPLE.' + entry.key | st }}</span>
                      <strong>{{ fmt.number(entry.value, 2) }}</strong>
                    </div>
                  }
                } @else {
                  <p class="muted">{{ 'VENDOR_RATING.KPI.NO_DATA' | st }}</p>
                }
                <p class="muted">{{ 'VENDOR_RATING.KPI.' + kpi.key.toUpperCase() + '.TOOLTIP' | st }}</p>
              </article>
            }
          </div>
        }

        @if (rating.hints.length > 0) {
          <h2>{{ 'VENDOR_RATING.PORTAL.HINTS_TITLE' | st }}</h2>
          <ul class="hints">
            @for (hint of rating.hints; track hint.code + ':' + $index) {
              <li>
                <nz-tag [nzColor]="severityColor(hint.severity)">
                  {{ 'VENDOR_RATING.SEVERITY.' + hint.severity.toUpperCase() | st }}
                </nz-tag>
                {{ labels.hintText(hint) }}
              </li>
            }
          </ul>
        }

        @if (rating.thresholds; as thresholds) {
          <h2>{{ 'VENDOR_RATING.PORTAL.THRESHOLDS_TITLE' | st }}</h2>
          <ul class="thresholds">
            <li>{{ 'VENDOR_RATING.TIER.A.NAME' | st }}: &ge; {{ fmt.number(thresholds.a, 2) }}</li>
            <li>{{ 'VENDOR_RATING.TIER.B.NAME' | st }}: &ge; {{ fmt.number(thresholds.b, 2) }}</li>
            <li>{{ 'VENDOR_RATING.TIER.C.NAME' | st }}: &ge; {{ fmt.number(thresholds.c, 2) }}</li>
          </ul>
        }
      }
    </app-supplier-state>
  `,
  styles: `
    h1 {
      margin-bottom: 8px;
      font-size: 22px;
    }
    .muted {
      color: #595959;
      font-size: 13px;
    }
    .overview {
      display: grid;
      gap: 8px;
      padding: 16px;
      background: #fff;
      border-radius: 8px;
    }
    .tier {
      justify-self: start;
      font-size: 18px;
      padding: 4px 12px;
    }
    .score-value {
      font-size: 32px;
      font-weight: 700;
    }
    .up {
      color: #389e0d;
    }
    .down {
      color: #cf1322;
    }
    .gap {
      margin-top: 16px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
    }
    .kpi {
      padding: 16px;
      background: #fff;
      border-radius: 8px;
    }
    .kpi h3 {
      margin: 0;
      font-size: 16px;
    }
    .kpi dl {
      display: flex;
      gap: 16px;
      margin: 8px 0;
    }
    .kpi dt {
      color: #595959;
      font-size: 12px;
    }
    .kpi dd {
      margin: 0;
      font-weight: 600;
    }
    .sample {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
    }
    .hints,
    .thresholds {
      margin: 0;
      padding-left: 20px;
      display: grid;
      gap: 6px;
    }
  `,
})
export class SupplierRatingPageComponent implements OnInit {
  protected readonly store = inject(RatingStore);
  protected readonly fmt = inject(SupplierFormat);
  protected readonly labels = inject(SupplierLabels);
  protected readonly tierColor = tierColor;
  protected readonly severityColor = severityColor;

  ngOnInit(): void {
    void this.store.load();
  }

  /** The counts behind a KPI, named by the dictionary (`VENDOR_RATING.SAMPLE.<KEY>`). */
  protected sampleOf(kpi: RatingKpi): { key: string; value: number }[] {
    return Object.entries(kpi.sample).map(([key, value]) => ({ key: key.toUpperCase(), value }));
  }
}
