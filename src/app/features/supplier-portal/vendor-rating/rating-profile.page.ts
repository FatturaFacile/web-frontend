import { Component, computed, DestroyRef, effect, inject, OnInit, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core';
import {
  DEFAULT_RATING_PROFILE,
  KPI_KEYS,
  KpiKey,
  ProfileIssue,
  profileIssues,
  RatingProfileValues,
  weightTotal,
} from '@domain/supplier-portal/vendor-rating.models';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { startWith } from 'rxjs';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { translateWith } from '../shared/sp-i18n';
import { kpiNameKey } from '../shared/sp-labels';
import { VendorRatingStore } from './vendor-rating.store';

/** Tenant configuration of the rating: KPI weights (they must add up to 100), class thresholds and the rolling window. */
@Component({
  selector: 'app-rating-profile-page',
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputNumberModule,
    NzSpinModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [VendorRatingStore],
  template: `
    <app-page-header [title]="'VENDOR_RATING.PROFILE.TITLE' | translate" [subtitle]="'VENDOR_RATING.PROFILE.INTRO' | translate">
      <a header-actions nz-button routerLink="/supplier-portal/vendor-rating">{{ 'COMMON.BACK' | translate }}</a>
    </app-page-header>

    @if (forbidden()) {
      <nz-alert class="gap" nzType="warning" nzShowIcon [nzMessage]="'VENDOR_RATING.PROFILE.READ_ONLY' | translate" data-testid="read-only" />
    }
    <app-sp-problem-alert [problem]="forbidden() ? null : store.error()" prefix="VENDOR_RATING.ERROR." [upperCase]="true" />

    <nz-spin [nzSpinning]="store.loading()">
      <form [formGroup]="form" (ngSubmit)="save()" data-testid="profile-form">
        <nz-card class="gap" [nzTitle]="'VENDOR_RATING.PROFILE.WEIGHTS' | translate">
          <div class="grid" formGroupName="weights">
            @for (key of kpiKeys; track key) {
              <div>
                <label [for]="'weight-' + key">{{ kpiName(key) | translate }}</label>
                <nz-input-number [nzId]="'weight-' + key" [formControlName]="key" [nzMin]="0" [nzMax]="100" [nzStep]="1" />
              </div>
            }
          </div>
          <p class="total" [class.invalid]="total() !== 100" data-testid="weight-total">{{ totalText() }}</p>
        </nz-card>

        <nz-card class="gap" [nzTitle]="'VENDOR_RATING.PROFILE.THRESHOLDS' | translate">
          <div class="grid" formGroupName="thresholds">
            <div>
              <label for="threshold-a">{{ 'VENDOR_RATING.PROFILE.THRESHOLD_A' | translate }}</label>
              <nz-input-number nzId="threshold-a" formControlName="a" [nzMin]="0" [nzMax]="100" />
            </div>
            <div>
              <label for="threshold-b">{{ 'VENDOR_RATING.PROFILE.THRESHOLD_B' | translate }}</label>
              <nz-input-number nzId="threshold-b" formControlName="b" [nzMin]="0" [nzMax]="100" />
            </div>
            <div>
              <label for="threshold-c">{{ 'VENDOR_RATING.PROFILE.THRESHOLD_C' | translate }}</label>
              <nz-input-number nzId="threshold-c" formControlName="c" [nzMin]="0" [nzMax]="100" />
            </div>
          </div>
          <p class="muted">{{ 'VENDOR_RATING.PROFILE.THRESHOLD_BLOCKED_HINT' | translate }}</p>
        </nz-card>

        <nz-card class="gap" [nzTitle]="'VENDOR_RATING.PROFILE.WINDOW' | translate">
          <nz-input-number nzId="window-months" formControlName="windowMonths" [nzMin]="1" [nzMax]="60" [nzStep]="1" />
          <p class="muted">{{ 'VENDOR_RATING.PROFILE.WINDOW_HINT' | translate }}</p>
        </nz-card>

        @if (issues().length > 0) {
          <ul class="issues" data-testid="issues">
            @for (issue of issues(); track issue) {
              <li>{{ issueKey(issue) | translate }}</li>
            }
          </ul>
        }

        <div class="buttons">
          <button nz-button nzType="primary" type="submit" [disabled]="issues().length > 0 || store.saving()" data-testid="save-profile">
            {{ 'VENDOR_RATING.ACTION.SAVE' | translate }}
          </button>
          <button nz-button type="button" (click)="resetDefaults()" data-testid="reset-defaults">
            {{ 'VENDOR_RATING.ACTION.RESET_DEFAULTS' | translate }}
          </button>
        </div>
      </form>
    </nz-spin>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
    }
    label {
      display: block;
      margin-bottom: 4px;
    }
    .total {
      margin: 12px 0 0;
      font-weight: 600;
    }
    .total.invalid,
    .issues {
      color: var(--ant-color-error, #cf1322);
    }
    .muted {
      margin: 8px 0 0;
      color: var(--ant-color-text-secondary, #595959);
    }
    .buttons {
      display: flex;
      gap: 8px;
    }
  `,
})
export class RatingProfilePageComponent implements OnInit {
  protected readonly store = inject(VendorRatingStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly kpiKeys = KPI_KEYS;
  protected readonly kpiName = kpiNameKey;

  readonly form = this.fb.group({
    weights: this.fb.group({
      delivery: this.fb.control<number | null>(DEFAULT_RATING_PROFILE.weights.delivery),
      quality: this.fb.control<number | null>(DEFAULT_RATING_PROFILE.weights.quality),
      price: this.fb.control<number | null>(DEFAULT_RATING_PROFILE.weights.price),
      compliance: this.fb.control<number | null>(DEFAULT_RATING_PROFILE.weights.compliance),
    }),
    thresholds: this.fb.group({
      a: this.fb.control<number | null>(DEFAULT_RATING_PROFILE.thresholds.a),
      b: this.fb.control<number | null>(DEFAULT_RATING_PROFILE.thresholds.b),
      c: this.fb.control<number | null>(DEFAULT_RATING_PROFILE.thresholds.c),
    }),
    windowMonths: this.fb.control<number | null>(DEFAULT_RATING_PROFILE.windowMonths),
  });

  private readonly raw = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), { requireSync: true });

  /** What the form holds, with an emptied field read as NaN so the rules reject it. */
  readonly values = computed<RatingProfileValues>(() => {
    const value = this.form.getRawValue();
    this.raw();
    const number = (entry: number | null): number => entry ?? Number.NaN;
    return {
      weights: {
        delivery: number(value.weights.delivery),
        quality: number(value.weights.quality),
        price: number(value.weights.price),
        compliance: number(value.weights.compliance),
      },
      thresholds: { a: number(value.thresholds.a), b: number(value.thresholds.b), c: number(value.thresholds.c) },
      windowMonths: number(value.windowMonths),
    };
  });
  readonly total = computed(() => weightTotal(this.values().weights));
  readonly issues = computed<ProfileIssue[]>(() => profileIssues(this.values()));
  readonly forbidden = computed(() => this.store.error()?.status === 403);
  readonly totalText = computed(() => translateWith(this.i18n, 'VENDOR_RATING.PROFILE.WEIGHT_TOTAL', { total: String(this.total()) }));

  constructor() {
    effect(() => {
      const profile = this.store.profile();
      if (profile) {
        untracked(() => this.fill(profile));
      }
    });
  }

  ngOnInit(): void {
    this.store.loadProfile();
  }

  protected issueKey(issue: ProfileIssue): string {
    return `VENDOR_RATING.VALIDATION.${issue}`;
  }

  resetDefaults(): void {
    this.fill(DEFAULT_RATING_PROFILE);
  }

  save(): void {
    if (this.issues().length > 0) {
      return;
    }
    this.store
      .saveProfile(this.values())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.message.success(this.i18n.translate('VENDOR_RATING.ACTION.SAVED'));
        }
      });
  }

  private fill(values: RatingProfileValues): void {
    const weights: Record<KpiKey, number> = values.weights;
    this.form.reset({ weights, thresholds: values.thresholds, windowMonths: values.windowMonths });
  }
}
