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
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceNavComponent } from './ai-governance-nav.component';
import {
  DataSensitivityClass,
  FeatureCode,
  LlmProvider,
  RegionCode,
  RoutingRule,
  RoutingRuleInput,
} from './ai-governance.models';
import {
  featureKey,
  firstError,
  providerKey,
  regionKey,
  sensitivityKey,
} from './ai-governance.utils';

interface RuleForm {
  data_sensitivity_class: DataSensitivityClass;
  feature_module: FeatureCode | null;
  primary_provider: LlmProvider;
  fallback_provider: LlmProvider | null;
  model_name: string;
  endpoint_url: string;
  region_code: RegionCode;
  is_sovereign_local: boolean;
  zero_data_retention: boolean;
  fallback_model_name: string;
  fallback_endpoint_url: string;
  fallback_region_code: RegionCode | null;
  fallback_zero_data_retention: boolean;
  api_key: string;
  max_tokens_per_request: number;
  temperature_cap: number;
  is_active: boolean;
}

const LOCAL: LlmProvider[] = ['ollama', 'vllm'];

function emptyForm(): RuleForm {
  return {
    data_sensitivity_class: 'internal',
    feature_module: null,
    primary_provider: 'ollama',
    fallback_provider: null,
    model_name: '',
    endpoint_url: '',
    region_code: 'CH',
    is_sovereign_local: true,
    zero_data_retention: true,
    fallback_model_name: '',
    fallback_endpoint_url: '',
    fallback_region_code: null,
    fallback_zero_data_retention: false,
    api_key: '',
    max_tokens_per_request: 4096,
    temperature_cap: 1,
    is_active: true,
  };
}

/**
 * Sovereign LLM router matrix: the provider, model, endpoint and region of every data sensitivity class (and feature), the fallback, the sovereignty
 * badge and the connection test. The API refuses a rule that would send confidential data outside a sovereign deployment.
 */
@Component({
  selector: 'app-ai-governance-routing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'AI_GOV.ROUTING_TITLE' | translate"
      [subtitle]="'AI_GOV.ROUTING_HINT' | translate"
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
            {{ 'AI_GOV.ADD_RULE' | translate }}
          </button>
          <nz-table #rules [nzData]="rows()" [nzShowPagination]="false" nzSize="small">
            <thead>
              <tr>
                <th>{{ 'AI_GOV.COL_CLASS' | translate }}</th>
                <th>{{ 'AI_GOV.COL_FEATURE' | translate }}</th>
                <th>{{ 'AI_GOV.COL_PRIMARY' | translate }}</th>
                <th>{{ 'AI_GOV.COL_FALLBACK' | translate }}</th>
                <th>{{ 'AI_GOV.COL_MODEL' | translate }}</th>
                <th>{{ 'AI_GOV.COL_REGION' | translate }}</th>
                <th>{{ 'AI_GOV.COL_SOVEREIGNTY' | translate }}</th>
                <th>{{ 'AI_GOV.COL_STATE' | translate }}</th>
                <th>{{ 'AI_GOV.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (rule of rules.data; track rule.id) {
                <tr [attr.data-testid]="'rule-' + rule.id">
                  <td>{{ sensitivityKey(rule.data_sensitivity_class) | translate }}</td>
                  <td>
                    {{
                      rule.feature_module
                        ? (featureKey(rule.feature_module) | translate)
                        : ('AI_GOV.ALL_FEATURES' | translate)
                    }}
                  </td>
                  <td>{{ providerKey(rule.primary_provider) | translate }}</td>
                  <td>
                    {{
                      rule.fallback_provider
                        ? (providerKey(rule.fallback_provider) | translate)
                        : ('AI_GOV.NONE' | translate)
                    }}
                  </td>
                  <td>{{ rule.model_name }}</td>
                  <td>{{ regionKey(rule.region_code) | translate }}</td>
                  <td>
                    <nz-tag
                      [nzColor]="rule.is_sovereign ? 'green' : 'orange'"
                      [attr.data-testid]="'sovereignty-' + rule.id"
                      >{{
                        (rule.is_sovereign ? 'AI_GOV.SOVEREIGN' : 'AI_GOV.NOT_SOVEREIGN')
                          | translate
                      }}</nz-tag
                    >
                  </td>
                  <td>
                    <nz-tag [nzColor]="rule.is_active ? 'success' : 'default'">{{
                      (rule.is_active ? 'AI_GOV.ACTIVE' : 'AI_GOV.INACTIVE') | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      [attr.data-testid]="'test-' + rule.id"
                      (click)="test(rule)"
                    >
                      {{ 'AI_GOV.TEST_CONNECTION' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      [attr.data-testid]="'edit-' + rule.id"
                      (click)="open(rule)"
                    >
                      {{ 'AI_GOV.EDIT' | translate }}
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'AI_GOV.CONFIRM_DELETE' | translate"
                      (nzOnConfirm)="remove(rule)"
                      [attr.data-testid]="'delete-' + rule.id"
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
      [nzTitle]="(editingId() ? 'AI_GOV.EDIT_RULE' : 'AI_GOV.ADD_RULE') | translate"
      [nzFooter]="footer"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="form" data-testid="rule-form">
          <span class="field-label">{{ 'AI_GOV.COL_CLASS' | translate }}</span>
          <nz-select data-testid="f-class" [(ngModel)]="form.data_sensitivity_class">
            @for (value of sensitivities; track value) {
              <nz-option
                [nzValue]="value"
                [nzLabel]="sensitivityKey(value) | translate"
              ></nz-option>
            }
          </nz-select>
          <span class="field-label">{{ 'AI_GOV.COL_FEATURE' | translate }}</span>
          <nz-select
            data-testid="f-feature"
            nzAllowClear
            [(ngModel)]="form.feature_module"
            [nzPlaceHolder]="'AI_GOV.ALL_FEATURES' | translate"
          >
            @for (value of features; track value) {
              <nz-option [nzValue]="value" [nzLabel]="featureKey(value) | translate"></nz-option>
            }
          </nz-select>
          <span class="field-label">{{ 'AI_GOV.PRIMARY_PROVIDER' | translate }}</span>
          <nz-select
            data-testid="f-primary"
            [(ngModel)]="form.primary_provider"
            (ngModelChange)="onPrimaryChange($event)"
          >
            @for (value of providers; track value) {
              <nz-option [nzValue]="value" [nzLabel]="providerKey(value) | translate"></nz-option>
            }
          </nz-select>
          <span class="field-label">{{ 'AI_GOV.MODEL' | translate }}</span>
          <input nz-input data-testid="f-model" [(ngModel)]="form.model_name" />
          <span class="field-label">{{ 'AI_GOV.ENDPOINT' | translate }}</span>
          <input nz-input data-testid="f-endpoint" [(ngModel)]="form.endpoint_url" />
          <span class="field-label">{{ 'AI_GOV.REGION' | translate }}</span>
          <nz-select data-testid="f-region" [(ngModel)]="form.region_code">
            @for (value of regions; track value) {
              <nz-option [nzValue]="value" [nzLabel]="regionKey(value) | translate"></nz-option>
            }
          </nz-select>
          <span class="field-label">{{ 'AI_GOV.LOCAL_INFRA' | translate }}</span>
          <nz-switch data-testid="f-local" [(ngModel)]="form.is_sovereign_local"></nz-switch>
          <span class="field-label">{{ 'AI_GOV.ZDR' | translate }}</span>
          <nz-switch data-testid="f-zdr" [(ngModel)]="form.zero_data_retention"></nz-switch>
          <span class="field-label">{{ 'AI_GOV.FALLBACK_PROVIDER' | translate }}</span>
          <nz-select
            data-testid="f-fallback"
            nzAllowClear
            [(ngModel)]="form.fallback_provider"
            [nzPlaceHolder]="'AI_GOV.NONE' | translate"
          >
            @for (value of providers; track value) {
              <nz-option [nzValue]="value" [nzLabel]="providerKey(value) | translate"></nz-option>
            }
          </nz-select>
          @if (form.fallback_provider) {
            <span class="field-label"
              >{{ 'AI_GOV.MODEL' | translate }} ({{ 'AI_GOV.COL_FALLBACK' | translate }})</span
            >
            <input nz-input data-testid="f-fallback-model" [(ngModel)]="form.fallback_model_name" />
            <span class="field-label"
              >{{ 'AI_GOV.ENDPOINT' | translate }} ({{ 'AI_GOV.COL_FALLBACK' | translate }})</span
            >
            <input
              nz-input
              data-testid="f-fallback-endpoint"
              [(ngModel)]="form.fallback_endpoint_url"
            />
            <span class="field-label"
              >{{ 'AI_GOV.ZDR' | translate }} ({{ 'AI_GOV.COL_FALLBACK' | translate }})</span
            >
            <nz-switch
              data-testid="f-fallback-zdr"
              [(ngModel)]="form.fallback_zero_data_retention"
            ></nz-switch>
          }
          <span class="field-label">{{ 'AI_GOV.API_KEY' | translate }}</span>
          <input
            nz-input
            type="password"
            autocomplete="off"
            data-testid="f-key"
            [(ngModel)]="form.api_key"
          />
          <small>{{ 'AI_GOV.API_KEY_HINT' | translate }}</small>
          <span class="field-label">{{ 'AI_GOV.MAX_TOKENS' | translate }}</span>
          <nz-input-number
            data-testid="f-max-tokens"
            [nzMin]="16"
            [(ngModel)]="form.max_tokens_per_request"
          ></nz-input-number>
          <span class="field-label">{{ 'AI_GOV.TEMPERATURE_CAP' | translate }}</span>
          <nz-input-number
            data-testid="f-temperature"
            [nzMin]="0"
            [nzMax]="2"
            [nzStep]="0.1"
            [(ngModel)]="form.temperature_cap"
          ></nz-input-number>
          <span class="field-label">{{ 'AI_GOV.ACTIVE' | translate }}</span>
          <nz-switch data-testid="f-active" [(ngModel)]="form.is_active"></nz-switch>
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
    small {
      grid-column: 2;
      color: var(--ant-color-text-secondary, #595959);
    }
    nz-alert {
      grid-column: 1 / -1;
    }
    td button {
      margin-right: 4px;
    }
  `,
})
export class AiGovernanceRoutingComponent implements OnInit {
  private readonly api = inject(AiGovernanceApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly sensitivities: DataSensitivityClass[] = [
    'public',
    'internal',
    'confidential',
    'restricted_hr_health_legal',
  ];
  protected readonly features: FeatureCode[] = [
    'ocr',
    'copilot',
    'email_drafting',
    'rag',
    'accounting_assistant',
  ];
  protected readonly providers: LlmProvider[] = [
    'ollama',
    'vllm',
    'azure_openai_ch_north',
    'vertex_ai_eu',
    'anthropic_eu',
    'openai_zdr',
  ];
  protected readonly regions: RegionCode[] = ['CH', 'EU', 'US'];
  protected readonly sensitivityKey = sensitivityKey;
  protected readonly featureKey = featureKey;
  protected readonly providerKey = providerKey;
  protected readonly regionKey = regionKey;

  protected readonly rows = signal<RoutingRule[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly visible = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly editingId = signal<string | null>(null);
  protected form: RuleForm = emptyForm();

  ngOnInit(): void {
    this.load();
  }

  protected open(rule: RoutingRule | null): void {
    this.editingId.set(rule?.id ?? null);
    this.formError.set(null);
    this.form = rule
      ? {
          ...emptyForm(),
          data_sensitivity_class: rule.data_sensitivity_class,
          feature_module: rule.feature_module,
          primary_provider: rule.primary_provider,
          fallback_provider: rule.fallback_provider,
          model_name: rule.model_name,
          endpoint_url: rule.endpoint_url ?? '',
          region_code: rule.region_code,
          is_sovereign_local: rule.is_sovereign_local,
          zero_data_retention: rule.zero_data_retention,
          fallback_model_name: rule.fallback_model_name ?? '',
          fallback_endpoint_url: rule.fallback_endpoint_url ?? '',
          fallback_region_code: rule.fallback_region_code,
          fallback_zero_data_retention: rule.fallback_zero_data_retention,
          max_tokens_per_request: rule.max_tokens_per_request,
          temperature_cap: rule.temperature_cap,
          is_active: rule.is_active,
        }
      : emptyForm();
    this.visible.set(true);
  }

  /** A local provider runs on infrastructure of the company; a cloud provider never does. */
  protected onPrimaryChange(provider: LlmProvider): void {
    this.form.is_sovereign_local = LOCAL.includes(provider);
  }

  protected save(): void {
    this.saving.set(true);
    this.formError.set(null);
    const id = this.editingId();
    const body = this.payload();
    const request = id ? this.api.updateRoutingRule(id, body) : this.api.createRoutingRule(body);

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

  protected remove(rule: RoutingRule): void {
    this.api
      .deleteRoutingRule(rule.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.success(this.i18n.translate('AI_GOV.DELETED'));
          this.load();
        },
        error: () => this.message.error(this.i18n.translate('AI_GOV.ERROR_GENERIC')),
      });
  }

  protected test(rule: RoutingRule): void {
    this.api
      .testRoutingRule(rule.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          const failed = response.data.results.find((probe) => !probe.ok);

          if (failed) {
            this.message.error(
              this.i18n.translate('AI_GOV.TEST_FAILED', { error: failed.error ?? '' }),
            );
          } else {
            this.message.success(
              this.i18n.translate('AI_GOV.TEST_OK', {
                ms: response.data.results[0]?.latency_ms ?? 0,
              }),
            );
          }
        },
        error: () => this.message.error(this.i18n.translate('AI_GOV.ERROR_GENERIC')),
      });
  }

  private load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api
      .routingRules()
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

  private payload(): RoutingRuleInput {
    const f = this.form;

    return {
      data_sensitivity_class: f.data_sensitivity_class,
      feature_module: f.feature_module,
      primary_provider: f.primary_provider,
      fallback_provider: f.fallback_provider,
      model_name: f.model_name,
      endpoint_url: f.endpoint_url || null,
      region_code: f.region_code,
      is_sovereign_local: f.is_sovereign_local,
      zero_data_retention: f.zero_data_retention,
      fallback_model_name: f.fallback_provider ? f.fallback_model_name || null : null,
      fallback_endpoint_url: f.fallback_provider ? f.fallback_endpoint_url || null : null,
      fallback_zero_data_retention: f.fallback_provider ? f.fallback_zero_data_retention : false,
      api_key: f.api_key || null,
      max_tokens_per_request: f.max_tokens_per_request,
      temperature_cap: f.temperature_cap,
      is_active: f.is_active,
    };
  }
}
