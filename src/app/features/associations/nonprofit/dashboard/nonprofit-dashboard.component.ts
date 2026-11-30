import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  FundBalanceRow,
  FundBalances,
  NonProfitApiService,
  NonProfitDashboard,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';

/** Share of `part` over `whole` as a whole percentage between 0 and 100 (0 when the whole is zero). */
export function percentOf(part: string | number, whole: string | number): number {
  const total = Number(whole);
  if (!Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((Number(part) / total) * 100)));
}

/** Overview of a non-profit body for a year: members, dues, funds and deductible donations. */
@Component({
  selector: 'app-nonprofit-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    NzAlertModule,
    NzCardModule,
    NzGridModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSpinModule,
    NzStatisticModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'NONPROFIT.DASH.TITLE' | translate"
      [subtitle]="'NONPROFIT.DASH.SUBTITLE' | translate"
    />

    <div class="year-bar">
      <label for="nonprofit-year">{{ 'NONPROFIT.DASH.YEAR' | translate }}</label>
      <nz-input-number
        id="nonprofit-year"
        [nzMin]="2000"
        [nzMax]="2100"
        [ngModel]="year()"
        (ngModelChange)="changeYear($event)"
      />
    </div>

    @if (error()) {
      <nz-alert nzType="error" [nzMessage]="'NONPROFIT.DASH.LOAD_ERROR' | translate" nzShowIcon />
    }

    <nz-spin [nzSpinning]="loading()">
      @if (dashboard(); as d) {
        <div nz-row [nzGutter]="[16, 16]">
          <div nz-col [nzXs]="24" [nzSm]="12" [nzLg]="6">
            <nz-card>
              <nz-statistic
                [nzValue]="d.members.active"
                [nzTitle]="'NONPROFIT.DASH.ACTIVE_MEMBERS' | translate"
              />
            </nz-card>
          </div>
          <div nz-col [nzXs]="24" [nzSm]="12" [nzLg]="6">
            <nz-card>
              <nz-statistic
                [nzValue]="d.members.voting"
                [nzTitle]="'NONPROFIT.DASH.VOTING_MEMBERS' | translate"
              />
            </nz-card>
          </div>
          <div nz-col [nzXs]="24" [nzSm]="12" [nzLg]="6">
            <nz-card>
              <nz-statistic
                [nzValue]="d.donations.count"
                [nzTitle]="'NONPROFIT.DASH.DONATIONS_COUNT' | translate"
              />
            </nz-card>
          </div>
          <div nz-col [nzXs]="24" [nzSm]="12" [nzLg]="6">
            <nz-card>
              <nz-statistic
                [nzValue]="d.donations.deductible | money: d.currency"
                [nzTitle]="'NONPROFIT.DASH.DEDUCTIBLE_DONATIONS' | translate"
              />
              @if (hasNonDeductible()) {
                <nz-tag nzColor="warning"
                  >{{ 'NONPROFIT.DASH.NON_DEDUCTIBLE' | translate }}:
                  {{ d.donations.non_deductible | money: d.currency }}</nz-tag
                >
              }
            </nz-card>
          </div>

          <div nz-col [nzXs]="24" [nzLg]="12">
            <nz-card [nzTitle]="'NONPROFIT.DASH.DUES' | translate">
              <div class="dues-line">
                <nz-statistic
                  [nzValue]="d.dues.collected | money: d.currency"
                  [nzTitle]="'NONPROFIT.DASH.COLLECTED' | translate"
                />
                <nz-statistic
                  [nzValue]="d.dues.billed | money: d.currency"
                  [nzTitle]="'NONPROFIT.DASH.BILLED' | translate"
                />
              </div>
              <nz-progress [nzPercent]="collectionRate()" nzStatus="active" />
            </nz-card>
          </div>
          <div nz-col [nzXs]="24" [nzLg]="12">
            <nz-card [nzTitle]="'NONPROFIT.DASH.FUNDS' | translate">
              <div class="dues-line">
                <nz-statistic
                  [nzValue]="d.funds.restricted | money: d.currency"
                  [nzTitle]="'NONPROFIT.DASH.RESTRICTED' | translate"
                />
                <nz-statistic
                  [nzValue]="d.funds.unrestricted | money: d.currency"
                  [nzTitle]="'NONPROFIT.DASH.UNRESTRICTED' | translate"
                />
              </div>
              <nz-progress
                [nzPercent]="restrictedShare()"
                nzStatus="normal"
                [nzFormat]="shareFormat"
              />
            </nz-card>
          </div>
        </div>

        <nz-card class="funds-card" [nzTitle]="'NONPROFIT.DASH.FUND_BREAKDOWN' | translate">
          <div nz-row [nzGutter]="[16, 16]">
            @for (fund of funds(); track fund.id ?? 'free') {
              <div nz-col [nzXs]="24" [nzMd]="12" [nzXl]="8">
                <nz-card nzSize="small" [nzTitle]="fundTitle(fund)">
                  <nz-statistic
                    [nzValue]="fund.balance | money: d.currency"
                    [nzTitle]="'NONPROFIT.DASH.BALANCE' | translate"
                  />
                  <nz-tag>{{ 'RES.V.' + fund.fund_type | translate }}</nz-tag>
                  @if (fund.target_amount !== null) {
                    <nz-progress [nzPercent]="percent(fund)" nzSize="small" />
                    <small
                      >{{ 'NONPROFIT.DASH.TARGET' | translate }}:
                      {{ fund.target_amount | money: d.currency }}</small
                    >
                  }
                </nz-card>
              </div>
            }
          </div>
        </nz-card>
      }
    </nz-spin>
  `,
  styles: `
    :host {
      display: block;
    }

    .year-bar {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-bottom: var(--space-4);
    }

    .dues-line {
      display: flex;
      justify-content: space-between;
      gap: var(--space-4);
      margin-bottom: var(--space-3);
    }

    .funds-card {
      margin-top: var(--space-4);
    }
  `,
})
export class NonProfitDashboardComponent {
  private readonly api = inject(NonProfitApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(TranslateService);

  protected readonly year = signal(new Date().getFullYear());
  protected readonly dashboard = signal<NonProfitDashboard | null>(null);
  protected readonly balances = signal<FundBalances | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal(false);

  protected readonly funds = computed<FundBalanceRow[]>(() => this.balances()?.funds ?? []);
  protected readonly collectionRate = computed(() => {
    const d = this.dashboard();
    return d ? percentOf(d.dues.collected, d.dues.billed) : 0;
  });
  protected readonly restrictedShare = computed(() => {
    const d = this.dashboard();
    return d ? percentOf(d.funds.restricted, d.funds.total) : 0;
  });
  protected readonly hasNonDeductible = computed(
    () => Number(this.dashboard()?.donations.non_deductible ?? 0) > 0,
  );

  protected readonly shareFormat = (percent: number): string => `${percent}%`;

  constructor() {
    this.load();
  }

  protected changeYear(value: number | null): void {
    if (value === null || value < 2000) {
      return;
    }
    this.year.set(value);
    this.load();
  }

  protected percent(fund: FundBalanceRow): number {
    return fund.progress_percent === null
      ? 0
      : Math.max(0, Math.min(100, Math.round(fund.progress_percent)));
  }

  /** The unrestricted fund has no name of its own: its code is the translation key of the label. */
  protected fundTitle(fund: FundBalanceRow): string {
    return fund.name ?? this.i18n.instant(`NONPROFIT.FUND.${fund.code}`);
  }

  private load(): void {
    this.loading.set(true);
    this.error.set(false);

    this.api
      .dashboard(this.year())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.dashboard.set(response.data),
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });

    this.api
      .fundBalances(this.year())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.balances.set(response.data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
