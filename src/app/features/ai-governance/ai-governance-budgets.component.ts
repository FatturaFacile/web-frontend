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
import { FormsModule } from '@angular/forms';
import { TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceNavComponent } from './ai-governance-nav.component';
import { Budget, BudgetFeatureCode, BudgetInput } from './ai-governance.models';
import {
  budgetStateKey,
  featureKey,
  firstError,
  levelKey,
  progressStatus,
} from './ai-governance.utils';

interface BudgetForm {
  feature_code: BudgetFeatureCode;
  user_id: string;
  department_id: string;
  currency: 'CHF' | 'EUR';
  monthly_token_limit: number | null;
  monthly_cost_limit: number | null;
  alert_threshold_percent: number;
  hard_cap_enabled: boolean;
}

const emptyForm = (): BudgetForm => ({
  feature_code: 'all',
  user_id: '',
  department_id: '',
  currency: 'CHF',
  monthly_token_limit: null,
  monthly_cost_limit: null,
  alert_threshold_percent: 80,
  hard_cap_enabled: true,
});

/**
 * Token budgets and alerts: monthly token and cost caps of the company, a department, a user or a feature, with the consumption of the month, the
 * alert threshold and the hard cap.
 */
@Component({
  selector: 'app-ai-governance-budgets',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    AiGovernanceNavComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'AI_GOV.BUDGETS_TITLE' | translate"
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
      } @else {
        <nz-card>
          <button nz-button nzType="primary" data-testid="add" (click)="open(null)">
            {{ 'AI_GOV.ADD_BUDGET' | translate }}
          </button>
          <nz-table #budgets [nzData]="rows()" [nzShowPagination]="false" nzSize="small">
            <thead>
              <tr>
                <th>{{ 'AI_GOV.COL_SCOPE' | translate }}</th>
                <th>{{ 'AI_GOV.COL_TOKEN_LIMIT' | translate }}</th>
                <th>{{ 'AI_GOV.COL_COST_LIMIT' | translate }}</th>
                <th>{{ 'AI_GOV.COL_USAGE' | translate }}</th>
                <th>{{ 'AI_GOV.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (budget of budgets.data; track budget.id) {
                <tr [attr.data-testid]="'budget-' + budget.id">
                  <td>
                    <nz-tag>{{ levelKey(budget.level) | translate }}</nz-tag>
                    @if (budget.feature_code !== 'all') {
                      <nz-tag>{{ featureKey(budget.feature_code) | translate }}</nz-tag>
                    }
                    @if (!budget.hard_cap_enabled) {
                      <nz-tag nzColor="default"
                        >{{ 'AI_GOV.HARD_CAP' | translate }}: {{ 'AI_GOV.NO' | translate }}</nz-tag
                      >
                    }
                  </td>
                  <td>
                    {{
                      budget.monthly_token_limit === null
                        ? ('AI_GOV.UNLIMITED' | translate)
                        : (budget.monthly_token_limit | number)
                    }}
                  </td>
                  <td>
                    {{
                      budget.monthly_cost_limit === null
                        ? ('AI_GOV.UNLIMITED' | translate)
                        : (budget.monthly_cost_limit | number: '1.2-2') + ' ' + budget.currency
                    }}
                  </td>
                  <td style="min-width: 220px">
                    <nz-progress
                      [nzPercent]="clamp(budget.usage.percent)"
                      [nzStatus]="status(budget)"
                      nzSize="small"
                    ></nz-progress>
                    <small [attr.data-testid]="'state-' + budget.id">{{
                      budgetStateKey(budget.usage.state) | translate
                    }}</small>
                  </td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      [attr.data-testid]="'edit-' + budget.id"
                      (click)="open(budget)"
                    >
                      {{ 'AI_GOV.EDIT' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'AI_GOV.CONFIRM_DELETE' | translate"
                      (nzOnConfirm)="remove(budget)"
                      [attr.data-testid]="'delete-' + budget.id"
                    >
                      {{ 'AI_GOV.DELETE' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>
      }
    </nz-spin>

    <nz-modal
      [(nzVisible)]="visible"
      [nzTitle]="(editingId() ? 'AI_GOV.EDIT_BUDGET' : 'AI_GOV.ADD_BUDGET') | translate"
      [nzFooter]="footer"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="form" data-testid="budget-form">
          <span class="field-label">{{ 'AI_GOV.FEATURE' | translate }}</span>
          <nz-select data-testid="f-feature" [(ngModel)]="form.feature_code">
            @for (value of features; track value) {
              <nz-option [nzValue]="value" [nzLabel]="featureKey(value) | translate"></nz-option>
            }
          </nz-select>
          <span class="field-label">{{ 'AI_GOV.USER_ID' | translate }}</span>
          <input nz-input data-testid="f-user" [(ngModel)]="form.user_id" />
          <span class="field-label">{{ 'AI_GOV.DEPARTMENT_ID' | translate }}</span>
          <input nz-input data-testid="f-department" [(ngModel)]="form.department_id" />
          <span class="field-label">{{ 'AI_GOV.CURRENCY' | translate }}</span>
          <nz-select data-testid="f-currency" [(ngModel)]="form.currency">
            <nz-option nzValue="CHF" nzLabel="CHF"></nz-option>
            <nz-option nzValue="EUR" nzLabel="EUR"></nz-option>
          </nz-select>
          <span class="field-label">{{ 'AI_GOV.TOKEN_LIMIT' | translate }}</span>
          <nz-input-number
            data-testid="f-tokens"
            [nzMin]="0"
            [(ngModel)]="form.monthly_token_limit"
          ></nz-input-number>
          <span class="field-label">{{ 'AI_GOV.COST_LIMIT' | translate }}</span>
          <nz-input-number
            data-testid="f-cost"
            [nzMin]="0"
            [nzStep]="1"
            [(ngModel)]="form.monthly_cost_limit"
          ></nz-input-number>
          <span class="field-label">{{ 'AI_GOV.ALERT_THRESHOLD' | translate }}</span>
          <nz-input-number
            data-testid="f-threshold"
            [nzMin]="1"
            [nzMax]="100"
            [(ngModel)]="form.alert_threshold_percent"
          ></nz-input-number>
          <span class="field-label">{{ 'AI_GOV.HARD_CAP' | translate }}</span>
          <nz-switch data-testid="f-hard-cap" [(ngModel)]="form.hard_cap_enabled"></nz-switch>
          @if (formError()) {
            <nz-alert
              nzType="error"
              data-testid="form-error"
              [nzMessage]="formError() ?? ''"
            ></nz-alert>
          }
        </div>
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button nz-button (click)="visible.set(false)">{{ 'AI_GOV.CANCEL' | translate }}</button>
      <button nz-button nzType="primary" data-testid="save" [nzLoading]="saving()" (click)="save()">
        {{ 'AI_GOV.SAVE' | translate }}
      </button>
    </ng-template>
  `,
  styles: `
    .form {
      display: grid;
      grid-template-columns: 220px 1fr;
      gap: 10px 12px;
      align-items: center;
    }
    nz-alert {
      grid-column: 1 / -1;
    }
    td button {
      margin-right: 4px;
    }
  `,
})
export class AiGovernanceBudgetsComponent implements OnInit {
  private readonly api = inject(AiGovernanceApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly features: BudgetFeatureCode[] = [
    'all',
    'ocr',
    'copilot',
    'email_drafting',
    'rag',
    'accounting_assistant',
  ];
  protected readonly featureKey = featureKey;
  protected readonly levelKey = levelKey;
  protected readonly budgetStateKey = budgetStateKey;

  protected readonly rows = signal<Budget[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly visible = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly editingId = signal<string | null>(null);
  protected form: BudgetForm = emptyForm();

  ngOnInit(): void {
    this.load();
  }

  protected open(budget: Budget | null): void {
    this.editingId.set(budget?.id ?? null);
    this.formError.set(null);
    this.form = budget
      ? {
          feature_code: budget.feature_code,
          user_id: budget.user_id ?? '',
          department_id: budget.department_id ?? '',
          currency: budget.currency,
          monthly_token_limit: budget.monthly_token_limit,
          monthly_cost_limit:
            budget.monthly_cost_limit === null ? null : Number(budget.monthly_cost_limit),
          alert_threshold_percent: budget.alert_threshold_percent,
          hard_cap_enabled: budget.hard_cap_enabled,
        }
      : emptyForm();
    this.visible.set(true);
  }

  protected save(): void {
    const f = this.form;

    if (f.monthly_token_limit === null && f.monthly_cost_limit === null) {
      this.formError.set(this.i18n.translate('AI_GOV.A_LIMIT_IS_REQUIRED'));

      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    const body: BudgetInput = {
      feature_code: f.feature_code,
      user_id: f.user_id || null,
      department_id: f.department_id || null,
      currency: f.currency,
      monthly_token_limit: f.monthly_token_limit,
      monthly_cost_limit: f.monthly_cost_limit,
      alert_threshold_percent: f.alert_threshold_percent,
      hard_cap_enabled: f.hard_cap_enabled,
    };
    const id = this.editingId();
    const request = id ? this.api.updateBudget(id, body) : this.api.createBudget(body);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.visible.set(false);
        this.message.success(this.i18n.translate('AI_GOV.SAVED'));
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(firstError(error) ?? this.i18n.translate('AI_GOV.ERROR_GENERIC'));
      },
    });
  }

  protected remove(budget: Budget): void {
    this.api
      .deleteBudget(budget.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.success(this.i18n.translate('AI_GOV.DELETED'));
          this.load();
        },
        error: () => this.message.error(this.i18n.translate('AI_GOV.ERROR_GENERIC')),
      });
  }

  protected clamp(percent: number): number {
    return Math.min(100, Math.round(percent));
  }

  protected status(budget: Budget): 'success' | 'exception' | 'active' | 'normal' {
    return progressStatus(budget.usage.percent, budget.alert_threshold_percent);
  }

  private load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api
      .budgets()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.rows.set(response.data);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }
}
