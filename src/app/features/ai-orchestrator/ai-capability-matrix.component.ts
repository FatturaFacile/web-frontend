import { ChangeDetectionStrategy, Component, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  AiCapability,
  AiConnectivityPayload,
  AiPolicyPayload,
  AiProviderCatalogEntry,
  AiResidencyMode,
  AiRoutingPolicy,
} from '@core';
import { TranslatePipe } from '@shared';
import { AiTestOutcome } from './ai-orchestrator.store';
import {
  connectivityErrorKey,
  connectivityPayload,
  draftFromPolicy,
  DraftIssue,
  draftIssues,
  newDraft,
  PII_PREVIEW_ENTITIES,
  PolicyDraft,
  providerOptions,
  toPayload,
  withProvider,
} from './ai-orchestrator.util';

export type RouteTarget = 'primary' | 'fallback';

/**
 * The task capability router: one card per capability with the primary and the fallback route (provider, model, endpoint, masked API
 * key), the PII guardrail switch with a preview of the masked entities, and a connection test with the live latency. Providers the
 * residency mode refuses are disabled (strict mode: local servers only); the API stays the authority and refuses the same on save.
 */
@Component({
  selector: 'app-ai-capability-matrix',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <h3 class="section">{{ 'AI_ORCH.UI.matrix.title' | translate }}</h3>
    <div class="cards">
      @for (capability of capabilities(); track capability) {
        <nz-card
          class="capability"
          [attr.data-test]="'capability-' + capability"
          [nzTitle]="'AI_ORCH.V.capability.' + capability | translate"
          [nzExtra]="statusTag"
        >
          <ng-template #statusTag>
            @if (policyFor(capability); as stored) {
              <nz-tag [nzColor]="stored.is_active ? 'green' : 'default'">
                {{
                  (stored.is_active ? 'AI_ORCH.UI.matrix.active' : 'AI_ORCH.UI.matrix.inactive')
                    | translate
                }}
              </nz-tag>
            } @else {
              <nz-tag>{{ 'AI_ORCH.UI.matrix.notConfigured' | translate }}</nz-tag>
            }
          </ng-template>

          <p class="hint">{{ 'AI_ORCH.UI.capability.help.' + capability | translate }}</p>

          @for (target of targets; track target) {
            <fieldset class="route">
              <legend>{{ 'AI_ORCH.UI.route.' + target | translate }}</legend>

              <span class="field-label">{{ 'AI_ORCH.UI.field.provider' | translate }}</span>
              <nz-select
                class="full"
                [attr.data-test]="target + '-provider-' + capability"
                [ngModel]="providerValue(capability, target)"
                (ngModelChange)="onProvider(capability, target, $event)"
              >
                @if (target === 'fallback') {
                  <nz-option
                    nzValue=""
                    [nzLabel]="'AI_ORCH.UI.route.noFallback' | translate"
                  ></nz-option>
                }
                @for (option of options(capability); track option.entry.provider) {
                  <nz-option
                    [nzValue]="option.entry.provider"
                    [nzDisabled]="!option.allowed"
                    [nzLabel]="'AI_ORCH.V.provider.' + option.entry.provider | translate"
                  ></nz-option>
                }
              </nz-select>

              @if (providerValue(capability, target) !== '') {
                <span class="field-label">{{ 'AI_ORCH.UI.field.model' | translate }}</span>
                <input
                  nz-input
                  autocomplete="off"
                  [attr.list]="'models-' + capability + '-' + target"
                  [attr.data-test]="target + '-model-' + capability"
                  [ngModel]="modelValue(capability, target)"
                  (ngModelChange)="setField(capability, target, 'model', $event)"
                />
                <datalist [id]="'models-' + capability + '-' + target">
                  @for (preset of presets(capability, target); track preset) {
                    <option [value]="preset"></option>
                  }
                </datalist>

                <span class="field-label">{{ 'AI_ORCH.UI.field.endpoint' | translate }}</span>
                <input
                  nz-input
                  autocomplete="off"
                  [attr.data-test]="target + '-endpoint-' + capability"
                  [placeholder]="defaultEndpoint(capability, target)"
                  [ngModel]="endpointValue(capability, target)"
                  (ngModelChange)="setField(capability, target, 'endpoint', $event)"
                />

                @if (requiresKey(capability, target)) {
                  <span class="field-label">{{ 'AI_ORCH.UI.field.apiKey' | translate }}</span>
                  <input
                    nz-input
                    type="password"
                    autocomplete="new-password"
                    [attr.data-test]="target + '-key-' + capability"
                    [placeholder]="'AI_ORCH.UI.field.apiKeyPlaceholder' | translate"
                    [ngModel]="keyValue(capability, target)"
                    (ngModelChange)="setField(capability, target, 'key', $event)"
                  />
                  @if (storedKey(capability, target); as key) {
                    <div class="stored" [attr.data-test]="target + '-key-stored-' + capability">
                      {{ 'AI_ORCH.UI.field.apiKeyStored' | translate: { last4: key.last4 ?? '' } }}
                      <label
                        nz-checkbox
                        [attr.for]="target + '-remove-key-' + capability"
                        [nzId]="target + '-remove-key-' + capability"
                        [ngModel]="removeKey(capability, target)"
                        (ngModelChange)="setRemoveKey(capability, target, $event)"
                      >
                        {{ 'AI_ORCH.UI.field.removeKey' | translate }}
                      </label>
                    </div>
                  }
                }

                <div class="test">
                  <button
                    nz-button
                    [attr.data-test]="target + '-test-' + capability"
                    [nzLoading]="testing() === capability"
                    [disabled]="testing() !== null"
                    (click)="test(capability, target)"
                  >
                    {{ 'AI_ORCH.UI.test.button' | translate }}
                  </button>
                </div>
              }
            </fieldset>
          }

          @if (outcomeOf(capability); as outcome) {
            <div [attr.data-test]="'test-result-' + capability">
              @if (outcome.kind === 'result') {
                @if (outcome.result.ok) {
                  <nz-alert
                    nzType="success"
                    nzShowIcon
                    [nzMessage]="
                      'AI_ORCH.UI.test.ok'
                        | translate
                          : { latency: outcome.result.latency_ms, model: outcome.result.model }
                    "
                  ></nz-alert>
                } @else {
                  <nz-alert
                    nzType="error"
                    nzShowIcon
                    [nzMessage]="
                      'AI_ORCH.UI.test.failed' | translate: { latency: outcome.result.latency_ms }
                    "
                    [nzDescription]="errorKey(outcome.result) | translate"
                  ></nz-alert>
                }
              } @else {
                <nz-alert
                  nzType="error"
                  nzShowIcon
                  [nzMessage]="'AI_ORCH.UI.test.refused' | translate"
                  [nzDescription]="outcome.text ?? ''"
                ></nz-alert>
              }
            </div>
          }

          <div class="privacy">
            <label class="switch">
              <nz-switch
                [attr.data-test]="'pii-' + capability"
                [ngModel]="draft(capability).enable_pii_scrubbing_before_cloud_call"
                (ngModelChange)="
                  patch(capability, { enable_pii_scrubbing_before_cloud_call: $event })
                "
              ></nz-switch>
              <span>{{ 'AI_ORCH.UI.pii.toggle' | translate }}</span>
            </label>
            <p class="hint">{{ 'AI_ORCH.UI.pii.help' | translate }}</p>
            <div class="preview" [attr.data-test]="'pii-preview-' + capability">
              @if (draft(capability).enable_pii_scrubbing_before_cloud_call) {
                @for (entity of piiEntities; track entity.acronym) {
                  <nz-tag nzColor="geekblue" [title]="entity.placeholder"
                    >{{ entity.acronym }} → {{ entity.placeholder }}</nz-tag
                  >
                }
              } @else {
                <nz-tag nzColor="red">{{ 'AI_ORCH.UI.pii.off' | translate }}</nz-tag>
              }
            </div>
          </div>

          <label class="switch">
            <nz-switch
              [attr.data-test]="'active-' + capability"
              [ngModel]="draft(capability).is_active"
              (ngModelChange)="patch(capability, { is_active: $event })"
            ></nz-switch>
            <span>{{ 'AI_ORCH.UI.field.active' | translate }}</span>
          </label>

          @if (issuesOf(capability); as issues) {
            @if (issues.length > 0) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [attr.data-test]="'issues-' + capability"
                [nzMessage]="'AI_ORCH.UI.issue.title' | translate"
                [nzDescription]="issueList"
              ></nz-alert>
              <ng-template #issueList>
                <ul class="issues">
                  @for (issue of issues; track issue) {
                    <li>{{ 'AI_ORCH.UI.issue.' + issue | translate }}</li>
                  }
                </ul>
              </ng-template>
            }
          }

          <div class="actions">
            <button
              nz-button
              nzType="primary"
              [attr.data-test]="'save-' + capability"
              [disabled]="issuesOf(capability).length > 0 || saving() !== null"
              [nzLoading]="saving() === capability"
              (click)="save(capability)"
            >
              {{ 'AI_ORCH.UI.action.save' | translate }}
            </button>
          </div>
        </nz-card>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 16px;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
      gap: 16px;
    }
    .route {
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 6px;
      margin: 0 0 12px;
      padding: 8px 12px 12px;
    }
    .route legend {
      font-weight: 600;
      padding: 0 6px;
      width: auto;
    }
    .route .field-label {
      display: block;
      margin: 8px 0 4px;
    }
    .full {
      width: 100%;
    }
    .hint {
      margin: 0 0 8px;
      opacity: 0.7;
    }
    .stored {
      margin-top: 6px;
      opacity: 0.8;
    }
    .test,
    .actions {
      margin-top: 12px;
    }
    .switch {
      align-items: center;
      display: flex;
      gap: 8px;
      margin: 8px 0;
    }
    .preview {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-bottom: 8px;
    }
    .section {
      margin: 0 0 12px;
    }
    .issues {
      margin: 0;
      padding-left: 18px;
    }
  `,
})
export class AiCapabilityMatrixComponent {
  readonly capabilities = input.required<readonly AiCapability[]>();
  readonly policies = input<readonly AiRoutingPolicy[]>([]);
  readonly catalog = input<readonly AiProviderCatalogEntry[]>([]);
  readonly mode = input<AiResidencyMode>('CloudAllowed');
  readonly saving = input<AiCapability | 'residency' | 'budget' | null>(null);
  readonly testing = input<AiCapability | null>(null);
  readonly tests = input<Partial<Record<AiCapability, AiTestOutcome>>>({});

  readonly policySave = output<{ capability: AiCapability; payload: AiPolicyPayload }>();
  readonly connectivityTest = output<AiConnectivityPayload>();

  protected readonly targets: readonly RouteTarget[] = ['primary', 'fallback'];
  protected readonly piiEntities = PII_PREVIEW_ENTITIES;

  /** The edited values of every capability; they restart from the saved policy whenever the policies change. */
  protected readonly drafts = linkedSignal<Partial<Record<AiCapability, PolicyDraft>>>(() => {
    const drafts: Partial<Record<AiCapability, PolicyDraft>> = {};

    for (const capability of this.capabilities()) {
      const stored = this.policyFor(capability);
      drafts[capability] = stored === undefined ? newDraft(capability) : draftFromPolicy(stored);
    }

    return drafts;
  });

  protected policyFor(capability: AiCapability): AiRoutingPolicy | undefined {
    return this.policies().find((policy) => policy.task_capability === capability);
  }

  protected draft(capability: AiCapability): PolicyDraft {
    return this.drafts()[capability] ?? newDraft(capability);
  }

  protected patch(capability: AiCapability, changes: Partial<PolicyDraft>): void {
    this.drafts.update((drafts) => ({
      ...drafts,
      [capability]: { ...this.draft(capability), ...changes },
    }));
  }

  protected options(capability: AiCapability) {
    return providerOptions(this.catalog(), this.mode(), capability);
  }

  protected providerValue(capability: AiCapability, target: RouteTarget): string {
    const draft = this.draft(capability);

    return target === 'primary' ? draft.primary_provider : draft.fallback_provider;
  }

  protected modelValue(capability: AiCapability, target: RouteTarget): string {
    const draft = this.draft(capability);

    return target === 'primary' ? draft.model_identifier : draft.fallback_model_identifier;
  }

  protected endpointValue(capability: AiCapability, target: RouteTarget): string {
    const draft = this.draft(capability);

    return target === 'primary' ? draft.endpoint_base_url : draft.fallback_endpoint_base_url;
  }

  protected keyValue(capability: AiCapability, target: RouteTarget): string {
    const draft = this.draft(capability);

    return target === 'primary' ? draft.api_key : draft.fallback_api_key;
  }

  protected removeKey(capability: AiCapability, target: RouteTarget): boolean {
    const draft = this.draft(capability);

    return target === 'primary' ? draft.remove_api_key : draft.remove_fallback_api_key;
  }

  protected setRemoveKey(capability: AiCapability, target: RouteTarget, value: boolean): void {
    this.patch(
      capability,
      target === 'primary' ? { remove_api_key: value } : { remove_fallback_api_key: value },
    );
  }

  protected setField(
    capability: AiCapability,
    target: RouteTarget,
    field: 'model' | 'endpoint' | 'key',
    value: string,
  ): void {
    const primary = target === 'primary';

    switch (field) {
      case 'model':
        this.patch(
          capability,
          primary ? { model_identifier: value } : { fallback_model_identifier: value },
        );
        break;
      case 'endpoint':
        this.patch(
          capability,
          primary ? { endpoint_base_url: value } : { fallback_endpoint_base_url: value },
        );
        break;
      case 'key':
        this.patch(capability, primary ? { api_key: value } : { fallback_api_key: value });
        break;
    }
  }

  protected onProvider(capability: AiCapability, target: RouteTarget, provider: string): void {
    this.drafts.update((drafts) => ({
      ...drafts,
      [capability]: withProvider(
        this.draft(capability),
        target,
        provider as PolicyDraft['fallback_provider'],
        this.catalog(),
      ),
    }));
  }

  protected entryOf(
    capability: AiCapability,
    target: RouteTarget,
  ): AiProviderCatalogEntry | undefined {
    return this.catalog().find(
      (entry) => entry.provider === this.providerValue(capability, target),
    );
  }

  protected presets(capability: AiCapability, target: RouteTarget): readonly string[] {
    return this.entryOf(capability, target)?.model_presets ?? [];
  }

  protected defaultEndpoint(capability: AiCapability, target: RouteTarget): string {
    return this.entryOf(capability, target)?.default_base_url ?? '';
  }

  protected requiresKey(capability: AiCapability, target: RouteTarget): boolean {
    const entry = this.entryOf(capability, target);

    return entry !== undefined && entry.requires_api_key;
  }

  /** The key stored for the route when the provider is still the saved one (the API never returns the key itself). */
  protected storedKey(
    capability: AiCapability,
    target: RouteTarget,
  ): { last4: string | null } | null {
    const stored = this.policyFor(capability);

    if (stored === undefined) {
      return null;
    }

    if (target === 'primary') {
      return stored.has_api_key &&
        stored.primary_provider === this.providerValue(capability, target)
        ? { last4: stored.api_key_last4 }
        : null;
    }

    return stored.has_fallback_api_key &&
      stored.fallback_provider === this.providerValue(capability, target)
      ? { last4: null }
      : null;
  }

  protected issuesOf(capability: AiCapability): DraftIssue[] {
    return draftIssues(
      this.draft(capability),
      this.policyFor(capability),
      this.mode(),
      this.catalog(),
    );
  }

  protected outcomeOf(capability: AiCapability): AiTestOutcome | undefined {
    return this.tests()[capability];
  }

  protected readonly errorKey = connectivityErrorKey;

  protected save(capability: AiCapability): void {
    this.policySave.emit({ capability, payload: toPayload(this.draft(capability), this.mode()) });
  }

  protected test(capability: AiCapability, target: RouteTarget): void {
    this.connectivityTest.emit(connectivityPayload(capability, this.draft(capability), target));
  }
}
