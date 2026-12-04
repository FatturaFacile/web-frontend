import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceNavComponent } from './ai-governance-nav.component';
import { BreakdownRow, FinOpsSummary } from './ai-governance.models';
import { budgetStateKey, featureKey, levelKey, progressStatus } from './ai-governance.utils';

/**
 * Overview and FinOps dashboard: tokens, estimated cost, personal data redacted, sovereign versus cloud traffic, pending reviews, the budgets with their
 * thresholds and the consumption by feature, department, user and model.
 */
@Component({
  selector: 'app-ai-governance-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    PageHeaderComponent,
    TranslatePipe,
    AiGovernanceNavComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzProgressModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'AI_GOV.TITLE' | translate"
      [subtitle]="'AI_GOV.SUBTITLE' | translate"
    ></app-page-header>
    <app-ai-governance-nav></app-ai-governance-nav>

    <nz-spin [nzSpinning]="loading()">
      @if (failed()) {
        <nz-alert
          nzType="error"
          data-testid="load-error"
          [nzMessage]="'AI_GOV.LOAD_ERROR' | translate"
        ></nz-alert>
      } @else if (summary(); as s) {
        <div class="toolbar">
          <span>{{ 'AI_GOV.PERIOD' | translate }}: {{ s.billing_period }}</span>
          <button nz-button data-testid="refresh" (click)="load()">
            {{ 'AI_GOV.REFRESH' | translate }}
          </button>
        </div>

        <div class="kpis" data-testid="kpis">
          <nz-card
            ><nz-statistic
              data-testid="kpi-tokens"
              [nzTitle]="'AI_GOV.KPI_TOKENS' | translate"
              [nzValue]="(s.totals.tokens | number) ?? ''"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              data-testid="kpi-cost"
              [nzTitle]="'AI_GOV.KPI_COST' | translate"
              [nzValue]="(s.totals.cost | number: '1.2-2') ?? ''"
              [nzSuffix]="s.currency"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              data-testid="kpi-pii"
              [nzTitle]="'AI_GOV.KPI_PII' | translate"
              [nzValue]="(s.pii_entities_redacted | number) ?? ''"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              data-testid="kpi-sovereign"
              [nzTitle]="'AI_GOV.KPI_SOVEREIGN' | translate"
              [nzValue]="(s.traffic.sovereign_percent | number: '1.0-1') ?? ''"
              nzSuffix="%"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              data-testid="kpi-cloud"
              [nzTitle]="'AI_GOV.KPI_CLOUD' | translate"
              [nzValue]="(s.traffic.cloud_percent | number: '1.0-1') ?? ''"
              nzSuffix="%"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              data-testid="kpi-hitl"
              [nzTitle]="'AI_GOV.KPI_HITL' | translate"
              [nzValue]="(s.pending_hitl | number) ?? ''"
            ></nz-statistic
          ></nz-card>
          <nz-card
            ><nz-statistic
              data-testid="kpi-blocked"
              [nzTitle]="'AI_GOV.KPI_BLOCKED' | translate"
              [nzValue]="(s.blocked_requests | number) ?? ''"
            ></nz-statistic
          ></nz-card>
        </div>

        <nz-card [nzTitle]="'AI_GOV.BUDGET_PROGRESS' | translate" data-testid="budgets">
          @for (budget of s.budgets; track budget.id) {
            <div class="budget" [attr.data-testid]="'budget-' + budget.id">
              <div>
                <nz-tag>{{ levelKey(budget.level) | translate }}</nz-tag>
                @if (budget.feature_code !== 'all') {
                  <nz-tag>{{ featureKey(budget.feature_code) | translate }}</nz-tag>
                }
                <nz-tag
                  [nzColor]="
                    budget.usage.state === 'exceeded'
                      ? 'error'
                      : budget.usage.state === 'warning'
                        ? 'warning'
                        : 'success'
                  "
                  >{{ budgetStateKey(budget.usage.state) | translate }}</nz-tag
                >
              </div>
              <nz-progress
                [nzPercent]="clamp(budget.usage.percent)"
                [nzStatus]="status(budget.usage.percent, budget.alert_threshold_percent)"
              ></nz-progress>
            </div>
          } @empty {
            <nz-empty
              data-testid="no-budgets"
              [nzNotFoundContent]="'AI_GOV.NO_BUDGETS' | translate"
            ></nz-empty>
          }
        </nz-card>

        <div class="breakdowns">
          <nz-card [nzTitle]="'AI_GOV.BY_FEATURE' | translate" data-testid="by-feature">
            <nz-table #byFeature [nzData]="s.by_feature" [nzShowPagination]="false" nzSize="small">
              <thead>
                <tr>
                  <th>{{ 'AI_GOV.COL_NAME' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_TOKENS' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_COST' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_REQUESTS' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of byFeature.data; track row.key) {
                  <tr>
                    <td>
                      {{
                        row.key
                          ? (featureKey(row.key) | translate)
                          : ('AI_GOV.UNASSIGNED' | translate)
                      }}
                    </td>
                    <td>{{ row.tokens | number }}</td>
                    <td>{{ row.cost | number: '1.2-2' }}</td>
                    <td>{{ row.requests }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
          <nz-card [nzTitle]="'AI_GOV.BY_DEPARTMENT' | translate" data-testid="by-department">
            <nz-table
              #byDepartment
              [nzData]="s.by_department"
              [nzShowPagination]="false"
              nzSize="small"
            >
              <thead>
                <tr>
                  <th>{{ 'AI_GOV.COL_NAME' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_TOKENS' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_COST' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_REQUESTS' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of byDepartment.data; track row.key) {
                  <tr>
                    <td>{{ row.key ?? ('AI_GOV.UNASSIGNED' | translate) }}</td>
                    <td>{{ row.tokens | number }}</td>
                    <td>{{ row.cost | number: '1.2-2' }}</td>
                    <td>{{ row.requests }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
          <nz-card [nzTitle]="'AI_GOV.BY_USER' | translate" data-testid="by-user">
            <nz-table #byUser [nzData]="s.by_user" [nzShowPagination]="false" nzSize="small">
              <thead>
                <tr>
                  <th>{{ 'AI_GOV.COL_NAME' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_TOKENS' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_COST' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_REQUESTS' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of byUser.data; track row.key) {
                  <tr>
                    <td>{{ userLabel(row) }}</td>
                    <td>{{ row.tokens | number }}</td>
                    <td>{{ row.cost | number: '1.2-2' }}</td>
                    <td>{{ row.requests }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
          <nz-card [nzTitle]="'AI_GOV.BY_MODEL' | translate" data-testid="by-model">
            <nz-table #byModel [nzData]="s.by_model" [nzShowPagination]="false" nzSize="small">
              <thead>
                <tr>
                  <th>{{ 'AI_GOV.COL_NAME' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_TOKENS' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_COST' | translate }}</th>
                  <th>{{ 'AI_GOV.COL_REQUESTS' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of byModel.data; track row.key) {
                  <tr>
                    <td>{{ row.key ?? ('AI_GOV.UNASSIGNED' | translate) }}</td>
                    <td>{{ row.tokens | number }}</td>
                    <td>{{ row.cost | number: '1.2-2' }}</td>
                    <td>{{ row.requests }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
        </div>
      }
    </nz-spin>
  `,
  styles: `
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .breakdowns {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
      gap: 16px;
      margin-top: 16px;
    }
    .budget {
      margin-bottom: 12px;
    }
  `,
})
export class AiGovernanceOverviewComponent implements OnInit {
  private readonly api = inject(AiGovernanceApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly summary = signal<FinOpsSummary | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);

  protected readonly featureKey = featureKey;
  protected readonly levelKey = levelKey;
  protected readonly budgetStateKey = budgetStateKey;

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api
      .summary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.summary.set(response.data);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  protected clamp(percent: number): number {
    return Math.min(100, Math.round(percent));
  }

  protected status(
    percent: number,
    threshold: number,
  ): 'success' | 'exception' | 'active' | 'normal' {
    return progressStatus(percent, threshold);
  }

  protected userLabel(row: BreakdownRow): string {
    return row.user_name ?? row.key ?? '';
  }
}
