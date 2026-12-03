import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceNavComponent } from './ai-governance-nav.component';
import {
  ActionCategory,
  DataSensitivityClass,
  FeatureCode,
  RedactionMode,
  RedactionPreview,
} from './ai-governance.models';
import {
  actionKey,
  featureKey,
  modeKey,
  piiKey,
  providerKey,
  regionKey,
  sensitivityKey,
} from './ai-governance.utils';

const SAMPLE =
  'Fattura Rossi Costruzioni Srl, P.IVA IT01234567897. Gentile Sig. Mario Rossi (mario.rossi@example.ch, +41 79 123 45 67): ' +
  'IBAN CH93 0076 2011 6238 5295 7, AVS 756.9217.0769.85, CF RSSMRA85T10A562S, UID CHE-116.281.710 MWST.';

/**
 * DPO sandbox: pastes a sample text and shows, side by side, the original and the redacted prompt, the personal data found with their placeholders and
 * the route the sovereign router would choose. No model is called and nothing is stored.
 */
@Component({
  selector: 'app-ai-governance-sandbox',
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
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'AI_GOV.SANDBOX_TITLE' | translate"
      [subtitle]="'AI_GOV.SANDBOX_HINT' | translate"
    ></app-page-header>
    <app-ai-governance-nav></app-ai-governance-nav>

    <nz-card>
      <label for="sample">{{ 'AI_GOV.SAMPLE_TEXT' | translate }}</label>
      <textarea id="sample" nz-input rows="6" data-testid="text" [(ngModel)]="text"></textarea>
      <div class="options">
        <nz-select
          data-testid="sensitivity"
          [(ngModel)]="sensitivity"
          [nzPlaceHolder]="'AI_GOV.SENSITIVITY' | translate"
        >
          @for (value of sensitivities; track value) {
            <nz-option [nzValue]="value" [nzLabel]="sensitivityKey(value) | translate"></nz-option>
          }
        </nz-select>
        <nz-select
          data-testid="feature"
          [(ngModel)]="feature"
          [nzPlaceHolder]="'AI_GOV.FEATURE' | translate"
        >
          @for (value of features; track value) {
            <nz-option [nzValue]="value" [nzLabel]="featureKey(value) | translate"></nz-option>
          }
        </nz-select>
        <nz-select
          data-testid="action"
          [(ngModel)]="action"
          [nzPlaceHolder]="'AI_GOV.ACTION_CATEGORY' | translate"
          nzAllowClear
        >
          @for (value of actions; track value) {
            <nz-option [nzValue]="value" [nzLabel]="actionKey(value) | translate"></nz-option>
          }
        </nz-select>
        <nz-select
          data-testid="mode"
          [(ngModel)]="mode"
          [nzPlaceHolder]="'AI_GOV.REDACTION_MODE' | translate"
          nzAllowClear
        >
          @for (value of modes; track value) {
            <nz-option [nzValue]="value" [nzLabel]="modeKey(value) | translate"></nz-option>
          }
        </nz-select>
        <button
          nz-button
          nzType="primary"
          data-testid="run"
          [nzLoading]="running()"
          [disabled]="text().trim() === ''"
          (click)="run()"
        >
          {{ 'AI_GOV.RUN' | translate }}
        </button>
      </div>
    </nz-card>

    @if (error()) {
      <nz-alert
        nzType="error"
        data-testid="error"
        [nzMessage]="'AI_GOV.ERROR_GENERIC' | translate"
      ></nz-alert>
    }

    @if (preview(); as result) {
      <div class="columns">
        <nz-card [nzTitle]="'AI_GOV.ORIGINAL' | translate">
          <pre data-testid="original">{{ result.original }}</pre>
        </nz-card>
        <nz-card [nzTitle]="'AI_GOV.REDACTED' | translate">
          <pre data-testid="redacted">{{ result.redacted }}</pre>
        </nz-card>
      </div>

      <nz-card [nzTitle]="'AI_GOV.DETECTED_ENTITIES' | translate" data-testid="entities">
        @if (result.entities.length === 0) {
          <p data-testid="no-entities">{{ 'AI_GOV.NO_ENTITIES' | translate }}</p>
        } @else {
          <div class="tags">
            @for (count of counts(result); track count[0]) {
              <nz-tag nzColor="blue">{{ piiKey(count[0]) | translate }}: {{ count[1] }}</nz-tag>
            }
          </div>
          <nz-table #entities [nzData]="result.entities" [nzShowPagination]="false" nzSize="small">
            <thead>
              <tr>
                <th>{{ 'AI_GOV.TOKEN' | translate }}</th>
                <th>{{ 'AI_GOV.DETECTED_ENTITIES' | translate }}</th>
                <th>{{ 'AI_GOV.OCCURRENCES' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (entity of entities.data; track entity.token) {
                <tr [attr.data-testid]="'entity-' + entity.token">
                  <td>
                    <code>{{ entity.token }}</code>
                  </td>
                  <td>{{ piiKey(entity.type) | translate }}</td>
                  <td>{{ entity.occurrences }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </nz-card>

      <nz-card [nzTitle]="'AI_GOV.ROUTE' | translate" data-testid="route">
        @if (result.routing.allowed && result.routing.route; as route) {
          <nz-tag nzColor="success" data-testid="route-allowed">{{
            'AI_GOV.ROUTE_ALLOWED' | translate
          }}</nz-tag>
          <nz-tag
            [nzColor]="route.is_sovereign ? 'green' : 'orange'"
            data-testid="route-sovereignty"
            >{{
              (route.is_sovereign ? 'AI_GOV.SOVEREIGN' : 'AI_GOV.NOT_SOVEREIGN') | translate
            }}</nz-tag
          >
          <p>
            {{ 'AI_GOV.PROVIDER' | translate }}: {{ providerKey(route.provider) | translate }} ·
            {{ 'AI_GOV.MODEL' | translate }}: {{ route.model }} · {{ 'AI_GOV.REGION' | translate }}:
            {{ regionKey(route.region_code) | translate }}
          </p>
        } @else {
          <nz-alert
            nzType="error"
            nzShowIcon
            data-testid="route-blocked"
            [nzMessage]="'AI_GOV.ROUTE_BLOCKED' | translate"
          ></nz-alert>
        }
        @if (result.requires_hitl) {
          <nz-alert
            nzType="warning"
            nzShowIcon
            data-testid="hitl-required"
            [nzMessage]="'AI_GOV.HITL_WOULD_REQUIRE' | translate"
          ></nz-alert>
        }
      </nz-card>
    }
  `,
  styles: `
    nz-card {
      margin-bottom: 16px;
    }
    textarea {
      width: 100%;
      font-family: monospace;
    }
    .options {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 12px;
    }
    .options nz-select {
      min-width: 220px;
    }
    .columns {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
    }
    pre {
      white-space: pre-wrap;
      word-break: break-word;
      margin: 0;
    }
    .tags {
      margin-bottom: 12px;
    }
  `,
})
export class AiGovernanceSandboxComponent {
  private readonly api = inject(AiGovernanceApiService);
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
  protected readonly actions: ActionCategory[] = ['none', 'accounting', 'tax', 'hr'];
  protected readonly modes: RedactionMode[] = ['strict', 'balanced', 'audit_only'];
  protected readonly sensitivityKey = sensitivityKey;
  protected readonly featureKey = featureKey;
  protected readonly actionKey = actionKey;
  protected readonly modeKey = modeKey;
  protected readonly piiKey = piiKey;
  protected readonly providerKey = providerKey;
  protected readonly regionKey = regionKey;

  protected readonly text = signal(SAMPLE);
  protected readonly sensitivity = signal<DataSensitivityClass>('internal');
  protected readonly feature = signal<FeatureCode>('copilot');
  protected readonly action = signal<ActionCategory | null>(null);
  protected readonly mode = signal<RedactionMode | null>(null);
  protected readonly running = signal(false);
  protected readonly error = signal(false);
  protected readonly preview = signal<RedactionPreview | null>(null);

  protected run(): void {
    this.running.set(true);
    this.error.set(false);
    this.api
      .testRedaction({
        text: this.text(),
        data_sensitivity_class: this.sensitivity(),
        feature_code: this.feature(),
        action_category: this.action(),
        redaction_mode: this.mode(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.preview.set(response.data);
          this.running.set(false);
        },
        error: () => {
          this.error.set(true);
          this.running.set(false);
        },
      });
  }

  protected counts(result: RedactionPreview): [string, number][] {
    return Object.entries(result.counts);
  }
}
