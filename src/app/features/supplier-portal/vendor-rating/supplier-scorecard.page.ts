import { Component, computed, DestroyRef, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { DateFormatPipe, DecimalFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { translateWith } from '../shared/sp-i18n';
import { blockReasonKey, TIER_COLORS, TIER_HEX, tierKey, tierMeaningKey, triggerKey } from '../shared/sp-labels';
import { TrendChartComponent } from '../shared/trend-chart.component';
import { KpiBreakdownComponent } from './kpi-breakdown.component';
import { VendorRatingStore } from './vendor-rating.store';

/** Scorecard of one supplier: overall score gauge, KPI breakdown, blocking compliance issues, trend and rating history. */
@Component({
  selector: 'app-supplier-scorecard-page',
  imports: [
    DateFormatPipe,
    DecimalFormatPipe,
    KpiBreakdownComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzProgressModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    RouterLink,
    TranslatePipe,
    TrendChartComponent,
  ],
  providers: [VendorRatingStore],
  template: `
    <app-page-header [title]="title()" [subtitle]="'VENDOR_RATING.SCORECARD.TITLE' | translate">
      <span header-actions class="actions">
        <a nz-button routerLink="/supplier-portal/vendor-rating">{{ 'COMMON.BACK' | translate }}</a>
        <button nz-button nzType="primary" type="button" [disabled]="store.saving()" (click)="recalculate()" data-testid="recalculate">
          {{ 'VENDOR_RATING.ACTION.RECALCULATE' | translate }}
        </button>
      </span>
    </app-page-header>

    <app-sp-problem-alert [problem]="store.error()" prefix="VENDOR_RATING.ERROR." [upperCase]="true" />

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.scorecard(); as card) {
        @if (card.current; as current) {
          <nz-card class="gap">
            <div class="overview">
              <nz-progress
                nzType="circle"
                [nzPercent]="current.totalScore ?? 0"
                [nzStrokeColor]="hex[current.tier ?? 'UNRATED']"
                [nzFormat]="scoreFormat"
                [nzWidth]="140"
                data-testid="score-gauge"
              />
              <div class="facts">
                <nz-tag [nzColor]="colors[current.tier ?? 'UNRATED']" data-testid="tier-tag">{{ tierName(current.tier) | translate }}</nz-tag>
                <p>{{ tierMeaning(current.tier) | translate }}</p>
                @if (current.scoreDelta !== null) {
                  <p [class.up]="current.scoreDelta > 0" [class.down]="current.scoreDelta < 0" data-testid="delta">
                    {{ 'VENDOR_RATING.COLUMN.DELTA' | translate }}: {{ current.scoreDelta > 0 ? '+' : '' }}{{ current.scoreDelta | appDecimal: 2 }}
                    @if (current.previousTier) {
                      ({{ 'VENDOR_RATING.COLUMN.PREVIOUS_TIER' | translate }}: {{ tierName(current.previousTier) | translate }})
                    }
                  </p>
                }
                <p class="muted">{{ periodText(current.periodFrom, current.periodTo) }}</p>
                <p class="muted">
                  {{ 'VENDOR_RATING.COLUMN.UPDATED' | translate }}: {{ current.computedAt | appDate: 'dateTime' }}
                  <nz-tag>{{ triggerName(current.trigger) | translate }}</nz-tag>
                </p>
              </div>
            </div>
          </nz-card>

          @if (current.blockingReasons.length > 0) {
            <nz-alert
              class="gap"
              nzType="error"
              nzShowIcon
              [nzMessage]="'VENDOR_RATING.SCORECARD.BLOCKING' | translate"
              [nzDescription]="blocks"
              data-testid="blocking-reasons"
            />
            <ng-template #blocks>
              <ul class="issues">
                @for (reason of current.blockingReasons; track reason.requirementId) {
                  <li>{{ reason.code }}: {{ reasonKey(reason.reason) | translate }}</li>
                }
              </ul>
            </ng-template>
          }

          <nz-card class="gap" [nzTitle]="'VENDOR_RATING.SCORECARD.BREAKDOWN' | translate">
            <app-kpi-breakdown [kpis]="current.kpis" />
          </nz-card>
        } @else {
          <nz-alert class="gap" nzType="info" nzShowIcon [nzMessage]="'VENDOR_RATING.SCORECARD.NOT_RATED' | translate" data-testid="not-rated" />
        }

        <nz-card class="gap" [nzTitle]="'VENDOR_RATING.TREND.TITLE' | translate">
          @if (card.trend.length > 0) {
            <app-sp-trend-chart [points]="card.trend" [thresholds]="card.profile?.thresholds ?? null" [label]="'VENDOR_RATING.TREND.TITLE' | translate" />
          } @else {
            <p class="muted" data-testid="trend-empty">{{ 'VENDOR_RATING.TREND.EMPTY' | translate }}</p>
          }
        </nz-card>
      }

      <nz-card [nzTitle]="'VENDOR_RATING.HISTORY.TITLE' | translate">
        <nz-table #table nzSize="small" [nzData]="store.history()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'VENDOR_RATING.COLUMN.PERIOD_END' | translate }}</th>
              <th>{{ 'VENDOR_RATING.COLUMN.TRIGGER' | translate }}</th>
              <th>{{ 'VENDOR_RATING.COLUMN.SCORE' | translate }}</th>
              <th>{{ 'VENDOR_RATING.COLUMN.TIER' | translate }}</th>
              <th>{{ 'VENDOR_RATING.COLUMN.DELTA' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (snapshot of table.data; track snapshot.id) {
              <tr data-testid="history-row">
                <td>{{ snapshot.periodTo | appDate: 'shortDate' }}</td>
                <td>{{ triggerName(snapshot.trigger) | translate }}</td>
                <td>{{ snapshot.totalScore | appDecimal: 2 }}</td>
                <td>
                  <nz-tag [nzColor]="colors[snapshot.tier ?? 'UNRATED']">{{ tierName(snapshot.tier) | translate }}</nz-tag>
                </td>
                <td>{{ snapshot.scoreDelta | appDecimal: 2 }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5" class="empty">{{ 'VENDOR_RATING.TREND.EMPTY' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    </nz-spin>
  `,
  styles: `
    .actions {
      display: inline-flex;
      gap: 8px;
    }
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .overview {
      display: flex;
      flex-wrap: wrap;
      gap: 32px;
      align-items: center;
    }
    .facts p {
      margin: 4px 0;
    }
    .muted {
      color: var(--ant-color-text-secondary, #595959);
    }
    .up {
      color: var(--ant-color-success, #389e0d);
    }
    .down {
      color: var(--ant-color-error, #cf1322);
    }
    .issues {
      margin: 0;
      padding-inline-start: 18px;
    }
    .empty {
      text-align: center;
    }
  `,
})
export class SupplierScorecardPageComponent {
  protected readonly store = inject(VendorRatingStore);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly colors = TIER_COLORS;
  protected readonly hex = TIER_HEX;
  protected readonly tierName = tierKey;
  protected readonly tierMeaning = tierMeaningKey;
  protected readonly triggerName = triggerKey;
  protected readonly reasonKey = blockReasonKey;
  protected readonly scoreFormat = (percent: number): string => percent.toFixed(2);

  readonly supplierId = computed(() => this.params().get('supplierId') ?? '');
  readonly title = computed(() => {
    const supplier = this.store.scorecard()?.supplier;
    return supplier ? `${supplier.code} ${supplier.name}`.trim() : this.i18n.translate('VENDOR_RATING.SCORECARD.TITLE');
  });

  constructor() {
    effect(() => {
      const id = this.supplierId();
      if (id) {
        untracked(() => this.reload(id));
      }
    });
  }

  protected periodText(from: string | null, to: string | null): string {
    return translateWith(this.i18n, 'VENDOR_RATING.SCORECARD.PERIOD', { from: from ?? '', to: to ?? '' });
  }

  recalculate(): void {
    const id = this.supplierId();
    this.store
      .recalculate(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.message.success(this.i18n.translate('VENDOR_RATING.ACTION.RECALCULATED'));
          this.reload(id);
        }
      });
  }

  private reload(id: string): void {
    this.store.loadScorecard(id);
    this.store.loadHistory(id, { perPage: 24 });
  }
}
