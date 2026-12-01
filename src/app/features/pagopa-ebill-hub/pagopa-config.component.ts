import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PAGOPA_AUX_DIGITS,
  PAGOPA_PROVIDERS,
  PAGOPA_SPLIT_KINDS,
  PAGOPA_TRANSPORTS,
  PagoPaConfig,
  PagoPaConfigPayload,
  PagoPaSplitKind,
  PermissionsService,
  PeSplit,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PeFeedbackComponent } from './pagopa-ebill-shared.components';
import { PagoPaConfigStore, PagoPaLookupStore } from './pagopa-ebill.stores';
import {
  feedbackOf,
  PAGOPA_EBILL_MODULE,
  PeFeedback,
  splitRuleProblems,
} from './pagopa-ebill.util';

/** One row of the split rules editor. */
function ruleGroupOf(fb: NonNullableFormBuilder, rule?: PeSplit) {
  return fb.group({
    iban: [rule?.iban ?? '', Validators.required],
    label: [rule?.label ?? ''],
    kind: [(rule?.kind ?? 'secondary') as PagoPaSplitKind],
    percentage: [rule?.percentage ?? 0],
  });
}

/** Creditor institution configuration: fiscal code, station, AuxDigit and codes of the IUV, CBILL, endpoints, App IO and the split rules. */
@Component({
  selector: 'app-pagopa-config',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    PeFeedbackComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PagoPaConfigStore],
  styleUrl: './pagopa-ebill.scss',
  template: `
    <app-page-header
      [title]="'PAGOPA.CONFIG.title' | translate"
      [subtitle]="'PAGOPA.CONFIG.subtitle' | translate"
    ></app-page-header>
    <a nz-button nzType="link" routerLink="/fiscal/pagopa-ebill">{{ 'PAGOPA.BUTTON.backToCockpit' | translate }}</a>

    <app-pe-feedback [feedback]="feedback()" scope="PAGOPA"></app-pe-feedback>

    <nz-spin [nzSpinning]="store.loading() || store.working()">
      <div class="toolbar">
        @if (canWrite) {
          <button nz-button nzType="primary" data-test="new-config" (click)="startNew()">{{ 'PAGOPA.CONFIG.new' | translate }}</button>
        }
      </div>

      <nz-table #table [nzData]="store.items()" [nzShowPagination]="false" nzSize="small" data-test="config-table">
        <thead>
          <tr>
            <th>{{ 'PAGOPA.FIELD.creditor' | translate }}</th>
            <th>{{ 'PAGOPA.FIELD.creditorFiscalCode' | translate }}</th>
            <th>{{ 'PAGOPA.FIELD.auxDigit' | translate }}</th>
            <th>{{ 'PAGOPA.FIELD.cbill' | translate }}</th>
            <th>{{ 'PAGOPA.FIELD.transport' | translate }}</th>
            <th>{{ 'PAGOPA.FIELD.status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (config of table.data; track config.id) {
            <tr data-test="config-row">
              <td>{{ config.creditor_name }}</td>
              <td class="mono">{{ config.creditor_fiscal_code }}</td>
              <td>{{ 'PAGOPA.V.AUX_DIGIT.' + config.aux_digit | translate }}</td>
              <td>{{ config.cbill_code }}</td>
              <td>{{ 'PAGOPA.V.TRANSPORT.' + config.transport | translate }}</td>
              <td>
                <nz-tag [nzColor]="config.is_active ? 'green' : 'default'">
                  {{ (config.is_active ? 'PAGOPA.CONFIG.active' : 'PAGOPA.CONFIG.inactive') | translate }}
                </nz-tag>
              </td>
              <td>
                <div class="row-actions">
                  <button nz-button nzSize="small" data-test="test-config" (click)="test(config)">{{ 'PAGOPA.BUTTON.testConnection' | translate }}</button>
                  @if (canWrite) {
                    <button nz-button nzSize="small" data-test="edit-config" (click)="edit(config)">{{ 'PAGOPA.BUTTON.edit' | translate }}</button>
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      nz-popconfirm
                      data-test="delete-config"
                      [nzPopconfirmTitle]="'PAGOPA.CONFIG.confirmDelete' | translate"
                      (nzOnConfirm)="remove(config)"
                    >
                      {{ 'PAGOPA.BUTTON.delete' | translate }}
                    </button>
                  }
                </div>
                @if (store.test(); as probe) {
                  @if (probe.id === config.id) {
                    <div class="hint" data-test="test-result">
                      {{ (probe.result.ok ? 'PAGOPA.CONFIG.testOk' : 'PAGOPA.CONFIG.testFailed') | translate }} — {{ probe.result.message }}
                      @if (probe.result.latency_ms !== null) {
                        ({{ probe.result.latency_ms }} ms)
                      }
                    </div>
                  }
                }
              </td>
            </tr>
          } @empty {
            <tr><td colspan="7"><nz-empty [nzNotFoundContent]="'PAGOPA.CONFIG.empty' | translate"></nz-empty></td></tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    @if (editing()) {
      <nz-card class="section-title" [nzTitle]="(editingId() ? 'PAGOPA.CONFIG.edit' : 'PAGOPA.CONFIG.new') | translate" data-test="config-form">
        <form [formGroup]="form" (ngSubmit)="save()">
          <div class="grid-2">
            <div class="field">
              <label for="pc-company">{{ 'PAGOPA.FIELD.company' | translate }}</label>
              <nz-select id="pc-company" formControlName="company_id">
                @for (company of companies(); track company.id) {
                  <nz-option [nzValue]="company.id" [nzLabel]="company.legal_name"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="pc-name">{{ 'PAGOPA.FIELD.creditorName' | translate }}</label>
              <input nz-input id="pc-name" formControlName="creditor_name" />
            </div>
            <div class="field">
              <label for="pc-cf">{{ 'PAGOPA.FIELD.creditorFiscalCode' | translate }}</label>
              <input nz-input id="pc-cf" formControlName="creditor_fiscal_code" maxlength="11" />
              <span class="hint">{{ 'PAGOPA.CONFIG.hintFiscalCode' | translate }}</span>
            </div>
            <div class="field">
              <label for="pc-station">{{ 'PAGOPA.FIELD.stationId' | translate }}</label>
              <input nz-input id="pc-station" formControlName="station_id" />
            </div>
            <div class="field">
              <label for="pc-intermediary">{{ 'PAGOPA.FIELD.intermediaryId' | translate }}</label>
              <input nz-input id="pc-intermediary" formControlName="intermediary_id" />
            </div>
            <div class="field">
              <label for="pc-aux">{{ 'PAGOPA.FIELD.auxDigit' | translate }}</label>
              <nz-select id="pc-aux" formControlName="aux_digit">
                @for (digit of auxDigits; track digit) {
                  <nz-option [nzValue]="digit" [nzLabel]="'PAGOPA.V.AUX_DIGIT.' + digit | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="pc-app">{{ 'PAGOPA.FIELD.applicationCode' | translate }}</label>
              <input nz-input id="pc-app" formControlName="application_code" maxlength="2" />
              <span class="hint">{{ 'PAGOPA.CONFIG.hintTwoDigits' | translate }}</span>
            </div>
            <div class="field">
              <label for="pc-seg">{{ 'PAGOPA.FIELD.segregationCode' | translate }}</label>
              <input nz-input id="pc-seg" formControlName="segregation_code" maxlength="2" />
            </div>
            <div class="field">
              <label for="pc-cbill">{{ 'PAGOPA.FIELD.cbill' | translate }}</label>
              <input nz-input id="pc-cbill" formControlName="cbill_code" maxlength="5" />
            </div>
            <div class="field">
              <label for="pc-transport">{{ 'PAGOPA.FIELD.transport' | translate }}</label>
              <nz-select id="pc-transport" formControlName="transport">
                @for (transport of transports; track transport) {
                  <nz-option [nzValue]="transport" [nzLabel]="'PAGOPA.V.TRANSPORT.' + transport | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="pc-provider">{{ 'PAGOPA.FIELD.provider' | translate }}</label>
              <nz-select id="pc-provider" formControlName="provider">
                @for (provider of providers; track provider) {
                  <nz-option [nzValue]="provider" [nzLabel]="'PAGOPA.CONFIG.provider.' + provider | translate"></nz-option>
                }
              </nz-select>
            </div>
          </div>

          <h4>{{ 'PAGOPA.CONFIG.endpoints' | translate }}</h4>
          <div class="grid-2">
            <div class="field">
              <label for="pc-gpd">{{ 'PAGOPA.FIELD.gpdUrl' | translate }}</label>
              <input nz-input id="pc-gpd" type="url" formControlName="gpd_base_url" />
            </div>
            <div class="field">
              <label for="pc-aca">{{ 'PAGOPA.FIELD.acaUrl' | translate }}</label>
              <input nz-input id="pc-aca" type="url" formControlName="aca_base_url" />
            </div>
            <div class="field">
              <label for="pc-fdr">{{ 'PAGOPA.FIELD.fdrUrl' | translate }}</label>
              <input nz-input id="pc-fdr" type="url" formControlName="fdr_base_url" />
            </div>
          </div>

          <h4>{{ 'PAGOPA.CONFIG.credentials' | translate }}</h4>
          <p class="hint" data-test="secret-hint">{{ 'PAGOPA.CONFIG.secretHint' | translate }}</p>
          <div class="grid-2">
            <div class="field">
              <label for="pc-key">{{ 'PAGOPA.FIELD.apiKey' | translate }}</label>
              <input nz-input id="pc-key" type="password" autocomplete="new-password" formControlName="api_key" [placeholder]="(editingConfig()?.has_credentials ? 'PAGOPA.CONFIG.stored' : '') | translate" />
            </div>
            <div class="field">
              <label for="pc-webhook">{{ 'PAGOPA.FIELD.webhookSecret' | translate }}</label>
              <input nz-input id="pc-webhook" type="password" autocomplete="new-password" formControlName="webhook_secret" />
              @if (editingConfig()?.webhook_path; as path) {
                <span class="hint mono">{{ path }}</span>
              }
            </div>
            <div class="field">
              <label for="pc-cert">{{ 'PAGOPA.FIELD.mtlsCertificate' | translate }}</label>
              <textarea nz-input id="pc-cert" rows="4" class="mono" formControlName="mtls_certificate_pem"></textarea>
            </div>
            <div class="field">
              <label for="pc-pkey">{{ 'PAGOPA.FIELD.mtlsKey' | translate }}</label>
              <textarea nz-input id="pc-pkey" rows="4" class="mono" autocomplete="off" formControlName="mtls_private_key_pem"></textarea>
            </div>
          </div>

          <h4>{{ 'PAGOPA.CONFIG.appIo' | translate }}</h4>
          <div class="grid-2">
            <div class="field">
              <label for="pc-appio-id">{{ 'PAGOPA.FIELD.appIoServiceId' | translate }}</label>
              <input nz-input id="pc-appio-id" formControlName="app_io_service_id" />
            </div>
            <div class="field">
              <label for="pc-appio-key">{{ 'PAGOPA.FIELD.appIoKey' | translate }}</label>
              <input nz-input id="pc-appio-key" type="password" autocomplete="new-password" formControlName="app_io_api_key" [placeholder]="(editingConfig()?.has_app_io_key ? 'PAGOPA.CONFIG.stored' : '') | translate" />
            </div>
          </div>

          <h4>{{ 'PAGOPA.CONFIG.splits' | translate }}</h4>
          <div class="grid-2">
            <div class="field">
              <label for="pc-iban">{{ 'PAGOPA.FIELD.defaultIban' | translate }}</label>
              <input nz-input id="pc-iban" formControlName="default_iban" />
            </div>
            <div class="field">
              <label for="pc-iban2">{{ 'PAGOPA.FIELD.secondaryIban' | translate }}</label>
              <input nz-input id="pc-iban2" formControlName="secondary_iban" />
            </div>
          </div>
          <div formArrayName="split_rules" data-test="split-rules">
            @for (rule of rules.controls; track rule; let index = $index) {
              <div class="split-row" [formGroupName]="index" data-test="split-row">
                <div class="field">
                  <label [for]="'pc-split-iban-' + index">{{ 'PAGOPA.FIELD.iban' | translate }}</label>
                  <input nz-input [id]="'pc-split-iban-' + index" formControlName="iban" />
                </div>
                <div class="field">
                  <label [for]="'pc-split-label-' + index">{{ 'PAGOPA.FIELD.label' | translate }}</label>
                  <input nz-input [id]="'pc-split-label-' + index" formControlName="label" />
                </div>
                <div class="field">
                  <label [for]="'pc-split-kind-' + index">{{ 'PAGOPA.FIELD.splitKind' | translate }}</label>
                  <nz-select [nzId]="'pc-split-kind-' + index" formControlName="kind">
                    @for (kind of splitKinds; track kind) {
                      <nz-option [nzValue]="kind" [nzLabel]="'PAGOPA.V.SPLIT_KIND.' + kind | translate"></nz-option>
                    }
                  </nz-select>
                </div>
                <div class="field">
                  <label [for]="'pc-split-pct-' + index">{{ 'PAGOPA.FIELD.percentage' | translate }}</label>
                  <nz-input-number [nzId]="'pc-split-pct-' + index" formControlName="percentage" [nzMin]="0" [nzMax]="100" [nzStep]="0.5"></nz-input-number>
                </div>
                <button nz-button nzDanger type="button" data-test="remove-split" [attr.aria-label]="'PAGOPA.BUTTON.removeSplit' | translate" (click)="removeRule(index)">×</button>
              </div>
            }
          </div>
          <button nz-button type="button" data-test="add-split" [disabled]="rules.length >= 5" (click)="addRule()">{{ 'PAGOPA.BUTTON.addSplit' | translate }}</button>
          @if (problems().length > 0) {
            <ul class="problem-list" data-test="split-problems">
              @for (problem of problems(); track problem) {
                <li>{{ problem | translate }}</li>
              }
            </ul>
          }

          <div class="field">
            <span id="pc-active-label">{{ 'PAGOPA.CONFIG.active' | translate }}</span>
            <nz-switch aria-labelledby="pc-active-label" formControlName="is_active"></nz-switch>
          </div>

          <div class="row-actions">
            <button nz-button nzType="primary" data-test="save-config" [disabled]="form.invalid || problems().length > 0 || store.working()" type="submit">
              {{ 'PAGOPA.BUTTON.save' | translate }}
            </button>
            <button nz-button type="button" (click)="editing.set(false)">{{ 'PAGOPA.BUTTON.cancel' | translate }}</button>
          </div>
        </form>
      </nz-card>
    }
  `,
})
export class PagoPaConfigComponent implements OnInit {
  protected readonly store = inject(PagoPaConfigStore);
  private readonly lookup = inject(PagoPaLookupStore);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly canWrite = inject(PermissionsService).canWrite(PAGOPA_EBILL_MODULE);

  protected readonly auxDigits = PAGOPA_AUX_DIGITS;
  protected readonly transports = PAGOPA_TRANSPORTS;
  protected readonly providers = PAGOPA_PROVIDERS;
  protected readonly splitKinds = PAGOPA_SPLIT_KINDS;

  protected readonly feedback = signal<PeFeedback | null>(null);
  protected readonly editing = signal(false);
  protected readonly editingConfig = signal<PagoPaConfig | null>(null);
  protected readonly editingId = computed(() => this.editingConfig()?.id ?? null);
  protected readonly companies = computed(() => this.lookup.dictionary()?.companies ?? []);
  protected readonly ruleValues = signal<PeSplit[]>([]);
  protected readonly problems = computed(() => splitRuleProblems(this.ruleValues()));

  protected readonly form = this.fb.group({
    company_id: ['', Validators.required],
    creditor_name: ['', [Validators.required, Validators.maxLength(160)]],
    creditor_fiscal_code: ['', [Validators.required, Validators.pattern(/^\d{11}$/)]],
    station_id: ['', Validators.required],
    intermediary_id: ['', Validators.required],
    application_code: ['02', [Validators.required, Validators.pattern(/^\d{2}$/)]],
    aux_digit: ['3' as (typeof PAGOPA_AUX_DIGITS)[number], Validators.required],
    segregation_code: ['', Validators.pattern(/^(\d{2})?$/)],
    cbill_code: [''],
    transport: ['rest' as (typeof PAGOPA_TRANSPORTS)[number], Validators.required],
    provider: ['sandbox' as (typeof PAGOPA_PROVIDERS)[number], Validators.required],
    gpd_base_url: [''],
    aca_base_url: [''],
    fdr_base_url: [''],
    api_key: [''],
    webhook_secret: [''],
    mtls_certificate_pem: [''],
    mtls_private_key_pem: [''],
    app_io_service_id: [''],
    app_io_api_key: [''],
    default_iban: [''],
    secondary_iban: [''],
    split_rules: this.fb.array<ReturnType<typeof ruleGroupOf>>([]),
    is_active: [true],
  });

  protected get rules() {
    return this.form.controls.split_rules;
  }

  constructor() {
    this.form.controls.split_rules.valueChanges.subscribe(() => this.syncRules());
  }

  async ngOnInit(): Promise<void> {
    await Promise.all([this.store.load(), this.lookup.load()]);
  }

  private syncRules(): void {
    this.ruleValues.set(
      this.form.controls.split_rules.getRawValue().map((rule) => ({
        iban: rule.iban,
        label: rule.label,
        kind: rule.kind,
        percentage: rule.percentage,
      })),
    );
  }

  protected addRule(rule?: PeSplit): void {
    this.form.controls.split_rules.push(ruleGroupOf(this.fb, rule));
  }

  protected removeRule(index: number): void {
    this.form.controls.split_rules.removeAt(index);
  }

  protected startNew(): void {
    this.editingConfig.set(null);
    this.form.reset();
    this.form.controls.split_rules.clear();
    this.editing.set(true);
  }

  protected edit(config: PagoPaConfig): void {
    this.editingConfig.set(config);
    this.form.reset({
      company_id: config.company_id,
      creditor_name: config.creditor_name,
      creditor_fiscal_code: config.creditor_fiscal_code,
      station_id: config.station_id,
      intermediary_id: config.intermediary_id,
      application_code: config.application_code,
      aux_digit: config.aux_digit,
      segregation_code: config.segregation_code ?? '',
      cbill_code: config.cbill_code ?? '',
      transport: config.transport,
      provider: config.provider,
      gpd_base_url: config.gpd_base_url ?? '',
      aca_base_url: config.aca_base_url ?? '',
      fdr_base_url: config.fdr_base_url ?? '',
      app_io_service_id: config.app_io_service_id ?? '',
      default_iban: config.default_iban ?? '',
      secondary_iban: config.secondary_iban ?? '',
      is_active: config.is_active,
    });
    this.form.controls.split_rules.clear();
    for (const rule of config.split_rules) {
      this.addRule(rule);
    }
    this.editing.set(true);
  }

  /** The payload of the form: empty optional values become null and an empty secret is left out so the stored one stays. */
  protected payload(): PagoPaConfigPayload {
    const value = this.form.getRawValue();
    const text = (input: string): string | null => (input.trim() === '' ? null : input.trim());
    const secret = (input: string): string | undefined => (input.trim() === '' ? undefined : input);

    return {
      company_id: value.company_id,
      creditor_name: value.creditor_name,
      creditor_fiscal_code: value.creditor_fiscal_code,
      station_id: value.station_id,
      intermediary_id: value.intermediary_id,
      application_code: value.application_code,
      aux_digit: value.aux_digit,
      segregation_code: text(value.segregation_code),
      cbill_code: text(value.cbill_code),
      transport: value.transport,
      provider: value.provider,
      gpd_base_url: text(value.gpd_base_url),
      aca_base_url: text(value.aca_base_url),
      fdr_base_url: text(value.fdr_base_url),
      app_io_service_id: text(value.app_io_service_id),
      default_iban: text(value.default_iban),
      secondary_iban: text(value.secondary_iban),
      split_rules: value.split_rules.map((rule) => ({
        iban: rule.iban.replace(/\s+/g, '').toUpperCase(),
        label: rule.label,
        kind: rule.kind,
        percentage: rule.percentage,
      })),
      is_active: value.is_active,
      api_key: secret(value.api_key),
      webhook_secret: secret(value.webhook_secret),
      mtls_certificate_pem: secret(value.mtls_certificate_pem),
      mtls_private_key_pem: secret(value.mtls_private_key_pem),
      app_io_api_key: secret(value.app_io_api_key),
    };
  }

  protected async save(): Promise<void> {
    if (this.form.invalid || this.problems().length > 0) {
      return;
    }
    const outcome = await this.store.save(this.payload(), this.editingId());
    this.feedback.set(feedbackOf(outcome, 'PAGOPA.FEEDBACK.configSaved'));
    if (outcome.ok) {
      this.editing.set(false);
    }
  }

  protected async remove(config: PagoPaConfig): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.remove(config.id), 'PAGOPA.FEEDBACK.configDeleted'));
  }

  protected async test(config: PagoPaConfig): Promise<void> {
    const outcome = await this.store.testConnection(config.id);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }
}
