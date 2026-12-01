import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core';
import {
  DASHBOARD_SORTS,
  DashboardSort,
  RATING_TIER_FILTERS,
  RatingTierFilter,
} from '@domain/supplier-portal/vendor-rating.models';
import { DateFormatPipe, DecimalFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { translateWith } from '../shared/sp-i18n';
import { TIER_COLORS, TIER_HEX, tierKey, tierMeaningKey } from '../shared/sp-labels';
import { VendorRatingStore } from './vendor-rating.store';

const PAGE_SIZE = 25;

/** Rating dashboard: the distribution of the suppliers over the tiers and the table of their latest rating. */
@Component({
  selector: 'app-rating-dashboard-page',
  imports: [
    DateFormatPipe,
    DecimalFormatPipe,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [VendorRatingStore],
  template: `
    <app-page-header [title]="'VENDOR_RATING.PAGE.TITLE' | translate" [subtitle]="'VENDOR_RATING.PAGE.SUBTITLE' | translate">
      <span header-actions class="actions">
        <a nz-button routerLink="/supplier-portal/vendor-rating/profile">{{ 'VENDOR_RATING.PROFILE.TITLE' | translate }}</a>
        <button
          nz-button
          nzType="primary"
          type="button"
          nz-popconfirm
          [nzPopconfirmTitle]="'VENDOR_RATING.ACTION.RECALCULATE_ALL_CONFIRM' | translate"
          (nzOnConfirm)="recalculateAll()"
          [disabled]="store.saving()"
          data-testid="recalculate-all"
        >
          {{ 'VENDOR_RATING.ACTION.RECALCULATE_ALL' | translate }}
        </button>
      </span>
    </app-page-header>

    <app-sp-problem-alert [problem]="store.error()" prefix="VENDOR_RATING.ERROR." [upperCase]="true" />

    <section class="distribution" [attr.aria-label]="'VENDOR_RATING.DASHBOARD.DISTRIBUTION' | translate" data-testid="distribution">
      @for (tier of tiers; track tier) {
        <button
          type="button"
          class="tier-card"
          [class.selected]="form.controls.tier.value === tier"
          [style.border-color]="hex[tier]"
          nz-tooltip
          [nzTooltipTitle]="meaningKey(tier) | translate"
          (click)="selectTier(tier)"
          [attr.data-testid]="'tier-card-' + tier"
        >
          <span class="count">{{ store.distribution()[tier] }}</span>
          <nz-tag [nzColor]="colors[tier]">{{ tierName(tier) | translate }}</nz-tag>
        </button>
      }
    </section>

    <form class="filters" [formGroup]="form" (ngSubmit)="apply()">
      <div>
        <label for="rating-search">{{ 'VENDOR_RATING.FILTER.SEARCH' | translate }}</label>
        <input nz-input id="rating-search" formControlName="search" />
      </div>
      <div>
        <label for="rating-tier">{{ 'VENDOR_RATING.FILTER.TIER' | translate }}</label>
        <nz-select nzId="rating-tier" formControlName="tier" nzAllowClear [nzPlaceHolder]="'VENDOR_RATING.FILTER.ALL_TIERS' | translate">
          @for (tier of tierFilters; track tier) {
            <nz-option [nzValue]="tier" [nzLabel]="tierName(tier) | translate" />
          }
        </nz-select>
      </div>
      <div>
        <label for="rating-min">{{ 'VENDOR_RATING.FILTER.MIN_SCORE' | translate }}</label>
        <nz-input-number nzId="rating-min" formControlName="minScore" [nzMin]="0" [nzMax]="100" />
      </div>
      <div>
        <label for="rating-max">{{ 'VENDOR_RATING.FILTER.MAX_SCORE' | translate }}</label>
        <nz-input-number nzId="rating-max" formControlName="maxScore" [nzMin]="0" [nzMax]="100" />
      </div>
      <div>
        <label for="rating-sort">{{ 'VENDOR_RATING.FILTER.SORT_BY' | translate }}</label>
        <nz-select nzId="rating-sort" formControlName="sort">
          @for (sort of sorts; track sort) {
            <nz-option [nzValue]="sort" [nzLabel]="sortKey(sort) | translate" />
          }
        </nz-select>
      </div>
      <button nz-button nzType="primary" type="submit">{{ 'COMMON.SEARCH' | translate }}</button>
    </form>

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.rows()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.rowsMeta().total"
      [nzPageIndex]="store.rowsMeta().currentPage"
      [nzPageSize]="store.rowsMeta().perPage"
      (nzPageIndexChange)="load($event)"
    >
      <thead>
        <tr>
          <th>{{ 'VENDOR_RATING.COLUMN.CODE' | translate }}</th>
          <th>{{ 'VENDOR_RATING.COLUMN.SUPPLIER' | translate }}</th>
          <th>{{ 'VENDOR_RATING.COLUMN.TIER' | translate }}</th>
          <th>{{ 'VENDOR_RATING.COLUMN.SCORE' | translate }}</th>
          <th>{{ 'VENDOR_RATING.COLUMN.DELTA' | translate }}</th>
          <th>{{ 'VENDOR_RATING.COLUMN.BLOCKING' | translate }}</th>
          <th>{{ 'VENDOR_RATING.COLUMN.UPDATED' | translate }}</th>
          <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.supplierId) {
          <tr data-testid="rating-row">
            <td>{{ row.supplierCode }}</td>
            <td>{{ row.supplierName }}</td>
            <td>
              <nz-tag [nzColor]="colors[row.tier ?? 'UNRATED']" data-testid="tier-tag">{{ tierName(row.tier ?? 'UNRATED') | translate }}</nz-tag>
            </td>
            <td class="score-cell">
              @if (row.totalScore !== null) {
                <nz-progress [nzPercent]="row.totalScore" nzSize="small" [nzStrokeColor]="hex[row.tier ?? 'UNRATED']" [nzFormat]="scoreFormat" />
              }
            </td>
            <td>
              @if (row.scoreDelta !== null) {
                <span [class.up]="row.scoreDelta > 0" [class.down]="row.scoreDelta < 0">
                  {{ row.scoreDelta > 0 ? '+' : '' }}{{ row.scoreDelta | appDecimal: 2 }}
                </span>
              }
            </td>
            <td>
              @if (row.blockingIssues > 0) {
                <nz-tag nzColor="red">{{ row.blockingIssues }}</nz-tag>
              }
            </td>
            <td>{{ row.computedAt | appDate: 'shortDate' }}</td>
            <td>
              <a nz-button nzSize="small" [routerLink]="['/supplier-portal/vendor-rating', row.supplierId]">
                {{ 'VENDOR_RATING.ACTION.VIEW_SCORECARD' | translate }}
              </a>
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="8" class="empty">{{ 'VENDOR_RATING.DASHBOARD.EMPTY' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: `
    .actions {
      display: inline-flex;
      gap: 8px;
    }
    .distribution {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .tier-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 120px;
      padding: 8px 12px;
      cursor: pointer;
      background: var(--ant-color-bg-container, #fff);
      border: 2px solid;
      border-radius: 8px;
    }
    .tier-card.selected {
      box-shadow: 0 0 0 2px var(--ant-color-primary-bg, #e6f4ff);
    }
    .count {
      font-size: 24px;
      font-weight: 600;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }
    .filters label {
      display: block;
      margin-bottom: 4px;
    }
    .score-cell {
      min-width: 160px;
    }
    .up {
      color: var(--ant-color-success, #389e0d);
    }
    .down {
      color: var(--ant-color-error, #cf1322);
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class RatingDashboardPageComponent implements OnInit {
  protected readonly store = inject(VendorRatingStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tiers = RATING_TIER_FILTERS;
  protected readonly tierFilters = RATING_TIER_FILTERS;
  protected readonly sorts = DASHBOARD_SORTS;
  protected readonly colors = TIER_COLORS;
  protected readonly hex = TIER_HEX;
  protected readonly tierName = tierKey;
  protected readonly meaningKey = tierMeaningKey;
  protected readonly scoreFormat = (percent: number): string => percent.toFixed(2);

  readonly form = this.fb.group({
    search: [''],
    tier: this.fb.control<RatingTierFilter | null>(null),
    minScore: this.fb.control<number | null>(null),
    maxScore: this.fb.control<number | null>(null),
    sort: this.fb.control<DashboardSort>('score'),
  });

  ngOnInit(): void {
    this.load(1);
  }

  protected sortKey(sort: DashboardSort): string {
    return `VENDOR_RATING.SORT.${sort.toUpperCase()}`;
  }

  apply(): void {
    this.load(1);
  }

  selectTier(tier: RatingTierFilter): void {
    const same = this.form.controls.tier.value === tier;
    this.form.controls.tier.setValue(same ? null : tier);
    this.load(1);
  }

  load(page: number): void {
    const value = this.form.getRawValue();
    this.store.loadDashboard({
      search: value.search.trim(),
      tier: value.tier,
      minScore: value.minScore,
      maxScore: value.maxScore,
      sort: value.sort,
      direction: value.sort === 'name' ? 'asc' : 'desc',
      page,
      perPage: PAGE_SIZE,
    });
  }

  recalculateAll(): void {
    this.store
      .recalculateAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((queued) => {
        if (queued !== null) {
          this.message.success(translateWith(this.i18n, 'VENDOR_RATING.ACTION.RECALCULATE_QUEUED', { count: queued }));
        }
      });
  }
}
