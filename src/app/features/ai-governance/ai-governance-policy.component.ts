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
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceNavComponent } from './ai-governance-nav.component';
import { AiPolicy, PiiEntityType, PolicyRegion, RedactionMode } from './ai-governance.models';
import { firstError, lines, modeKey, piiKey } from './ai-governance.utils';

interface DetectorForm {
  type: PiiEntityType;
  enabled: boolean;
  patterns: string;
}

const DETECTORS: PiiEntityType[] = [
  'IBAN',
  'AVS',
  'UID',
  'CF',
  'PIVA',
  'EMAIL',
  'PHONE',
  'CARD',
  'DOB',
  'IP',
  'ADDR',
  'PER',
  'ORG',
];
const MODES: RedactionMode[] = ['strict', 'balanced', 'audit_only'];
const REGIONS: PolicyRegion[] = ['CH', 'EU', 'GLOBAL'];

/**
 * PII redaction and nLPD / GDPR policy: the redaction mode, which detectors run (with the custom patterns of the company), the vault lifetime, zero data
 * retention, the allowed regions and the mandatory human review of accounting, tax and HR results.
 */
@Component({
  selector: 'app-ai-governance-policy',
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
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
  ],
  template: `
    <app-page-header
      [title]="'AI_GOV.POLICY_TITLE' | translate"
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
      } @else if (loaded()) {
        <nz-card>
          <div class="row">
            <nz-switch data-testid="ai-enabled" [(ngModel)]="aiEnabled"></nz-switch>
            <span>{{ 'AI_GOV.AI_ENABLED' | translate }}</span>
          </div>
          <div class="row">
            <nz-switch data-testid="zdr" [(ngModel)]="zdrEnforced"></nz-switch>
            <span>{{ 'AI_GOV.ZDR_ENFORCED' | translate }}</span>
          </div>
        </nz-card>

        <nz-card [nzTitle]="'AI_GOV.REDACTION_MODE' | translate">
          <nz-radio-group data-testid="mode" [(ngModel)]="mode">
            @for (option of modes; track option) {
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-radio [nzValue]="option" [attr.data-testid]="'mode-' + option">{{
                modeKey(option) | translate
              }}</label>
            }
          </nz-radio-group>
          <p class="hint" data-testid="mode-hint">{{ modeKey(mode()) + '_HINT' | translate }}</p>
          <div class="row">
            <span class="field-label">{{ 'AI_GOV.VAULT_TTL' | translate }}</span>
            <nz-input-number
              id="vault-ttl"
              data-testid="vault-ttl"
              [nzMin]="30"
              [nzMax]="3600"
              [(ngModel)]="vaultTtl"
            ></nz-input-number>
          </div>
          <p class="hint">{{ 'AI_GOV.VAULT_TTL_HINT' | translate }}</p>
          <div class="row">
            <span class="field-label">{{ 'AI_GOV.ALLOWED_REGIONS' | translate }}</span>
            <nz-select
              data-testid="regions"
              nzMode="multiple"
              style="min-width: 280px"
              [(ngModel)]="regions"
            >
              @for (region of allRegions; track region) {
                <nz-option
                  [nzValue]="region"
                  [nzLabel]="'AI_GOV.REGION_' + region | translate"
                ></nz-option>
              }
            </nz-select>
          </div>
        </nz-card>

        <nz-card [nzTitle]="'AI_GOV.HITL_SECTION' | translate">
          <div class="row">
            <nz-switch data-testid="hitl-accounting" [(ngModel)]="hitlAccounting"></nz-switch
            ><span>{{ 'AI_GOV.HITL_ACCOUNTING' | translate }}</span>
          </div>
          <div class="row">
            <nz-switch data-testid="hitl-tax" [(ngModel)]="hitlTax"></nz-switch
            ><span>{{ 'AI_GOV.HITL_TAX' | translate }}</span>
          </div>
          <div class="row">
            <nz-switch data-testid="hitl-hr" [(ngModel)]="hitlHr"></nz-switch
            ><span>{{ 'AI_GOV.HITL_HR' | translate }}</span>
          </div>
        </nz-card>

        <nz-card [nzTitle]="'AI_GOV.DETECTORS' | translate">
          <p class="hint">{{ 'AI_GOV.DETECTORS_HINT' | translate }}</p>
          @for (detector of detectors(); track detector.type) {
            <div class="detector" [attr.data-testid]="'detector-' + detector.type">
              <div class="row">
                <nz-switch
                  [(ngModel)]="detector.enabled"
                  [attr.data-testid]="'detector-switch-' + detector.type"
                ></nz-switch>
                <span>{{ piiKey(detector.type) | translate }}</span>
              </div>
              <textarea
                nz-input
                rows="2"
                [placeholder]="'AI_GOV.CUSTOM_PATTERNS' | translate"
                [(ngModel)]="detector.patterns"
                [attr.data-testid]="'detector-patterns-' + detector.type"
              ></textarea>
            </div>
          }
        </nz-card>

        @if (error(); as message) {
          <nz-alert nzType="error" data-testid="save-error" [nzMessage]="message"></nz-alert>
        }
        <button
          nz-button
          nzType="primary"
          data-testid="save"
          [nzLoading]="saving()"
          (click)="save()"
        >
          {{ 'AI_GOV.SAVE' | translate }}
        </button>
      }
    </nz-spin>
  `,
  styles: `
    nz-card {
      margin-bottom: 16px;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #595959);
      margin: 8px 0 12px;
    }
    .detector {
      margin-bottom: 12px;
    }
    textarea {
      font-family: monospace;
    }
  `,
})
export class AiGovernancePolicyComponent implements OnInit {
  private readonly api = inject(AiGovernanceApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly modes = MODES;
  protected readonly allRegions = REGIONS;
  protected readonly modeKey = modeKey;
  protected readonly piiKey = piiKey;

  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly loaded = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly aiEnabled = signal(true);
  protected readonly zdrEnforced = signal(false);
  protected readonly mode = signal<RedactionMode>('strict');
  protected readonly vaultTtl = signal(300);
  protected readonly regions = signal<PolicyRegion[]>(['CH', 'EU']);
  protected readonly hitlAccounting = signal(true);
  protected readonly hitlTax = signal(true);
  protected readonly hitlHr = signal(true);
  protected readonly detectors = signal<DetectorForm[]>([]);

  ngOnInit(): void {
    this.loading.set(true);
    this.api
      .policy()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.apply(response.data);
          this.loaded.set(true);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  protected save(): void {
    this.saving.set(true);
    this.error.set(null);
    this.api
      .updatePolicy({
        is_ai_enabled: this.aiEnabled(),
        default_redaction_mode: this.mode(),
        vault_ttl_seconds: this.vaultTtl(),
        zero_data_retention_enforced: this.zdrEnforced(),
        allowed_regions: this.regions(),
        require_hitl_for_accounting: this.hitlAccounting(),
        require_hitl_for_tax: this.hitlTax(),
        require_hitl_for_hr: this.hitlHr(),
        pii_entity_rules: Object.fromEntries(
          this.detectors().map((d) => [
            d.type,
            { enabled: d.enabled, patterns: lines(d.patterns) },
          ]),
        ),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.apply(response.data);
          this.saving.set(false);
          this.message.success(this.t('AI_GOV.SAVED'));
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(firstError(error) ?? this.t('AI_GOV.ERROR_GENERIC'));
        },
      });
  }

  private apply(policy: AiPolicy): void {
    this.aiEnabled.set(policy.is_ai_enabled);
    this.zdrEnforced.set(policy.zero_data_retention_enforced);
    this.mode.set(policy.default_redaction_mode);
    this.vaultTtl.set(policy.vault_ttl_seconds);
    this.regions.set(policy.allowed_regions);
    this.hitlAccounting.set(policy.require_hitl_for_accounting);
    this.hitlTax.set(policy.require_hitl_for_tax);
    this.hitlHr.set(policy.require_hitl_for_hr);
    this.detectors.set(
      DETECTORS.map((type) => ({
        type,
        enabled: policy.pii_entity_rules?.[type]?.enabled ?? true,
        patterns: (policy.pii_entity_rules?.[type]?.patterns ?? []).join('\n'),
      })),
    );
  }

  private t(key: string): string {
    return this.i18n.translate(key);
  }
}
