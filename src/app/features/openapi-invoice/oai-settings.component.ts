import { DatePipe } from '@angular/common';
import { Component, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OAI_CONFIGURABLE_COUNTRIES,
  OAI_ENVIRONMENTS,
  OaiConfigurableCountry,
  OaiEnvironment,
  OaiSettingsPayload,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OaiSettingsStore } from './oai-settings.store';
import { OaiOutcome, OPENAPI_INVOICE_MODULE } from './openapi-invoice.util';

interface SettingsForm {
  is_enabled: boolean;
  environment: OaiEnvironment;
  api_token: string;
  timeout_seconds: number;
  auto_sync_invoices: boolean;
  enabled_countries: OaiConfigurableCountry[];
}

const BLANK_FORM: SettingsForm = {
  is_enabled: false,
  environment: 'sandbox',
  api_token: '',
  timeout_seconds: 30,
  auto_sync_invoices: true,
  enabled_countries: ['IT'],
};

/** Connection to OpenAPI.com Invoice: environment switch, bearer token, enabled countries, webhook endpoint and secret, diagnostics. */
@Component({
  selector: 'app-oai-settings',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [OaiSettingsStore],
  styleUrl: './openapi-invoice.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OPENAPI_INVOICE_SETTINGS' | translate"
      [subtitle]="'openapiInvoice.hint.settings' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <section class="panel">
        <h3>{{ 'openapiInvoice.section.connection' | translate }}</h3>
        <div class="grid">
          <label class="field switch" for="oai-enabled">
            <span>{{ 'openapiInvoice.field.enabled' | translate }}</span>
            <nz-switch
              nzId="oai-enabled"
              [ngModel]="form().is_enabled"
              (ngModelChange)="patch({ is_enabled: $event })"
              [nzDisabled]="!canWrite"
            ></nz-switch>
          </label>
          <label class="field" for="oai-environment">
            <span>{{ 'openapiInvoice.field.environment' | translate }}</span>
            <nz-select
              nzId="oai-environment"
              [ngModel]="form().environment"
              (ngModelChange)="patch({ environment: $event })"
              [nzDisabled]="!canWrite"
            >
              @for (environment of environments; track environment) {
                <nz-option
                  [nzValue]="environment"
                  [nzLabel]="'openapiInvoice.environment.' + environment | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field wide" for="oai-token">
            <span>{{ 'openapiInvoice.field.apiToken' | translate }}</span>
            <input
              nz-input
              id="oai-token"
              type="password"
              autocomplete="off"
              [placeholder]="
                (store.settings()?.has_api_token
                  ? 'openapiInvoice.placeholder.secretStored'
                  : 'openapiInvoice.placeholder.apiToken'
                ) | translate
              "
              [ngModel]="form().api_token"
              (ngModelChange)="patch({ api_token: $event })"
              [disabled]="!canWrite"
            />
          </label>
          <label class="field" for="oai-countries">
            <span>{{ 'openapiInvoice.field.countries' | translate }}</span>
            <nz-select
              nzId="oai-countries"
              nzMode="multiple"
              [ngModel]="form().enabled_countries"
              (ngModelChange)="patch({ enabled_countries: $event })"
              [nzDisabled]="!canWrite"
            >
              @for (country of countries; track country) {
                <nz-option
                  [nzValue]="country"
                  [nzLabel]="'openapiInvoice.country.' + country | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="oai-timeout">
            <span>{{ 'openapiInvoice.field.timeout' | translate }}</span>
            <nz-input-number
              nzId="oai-timeout"
              [nzMin]="5"
              [nzMax]="120"
              [ngModel]="form().timeout_seconds"
              (ngModelChange)="patch({ timeout_seconds: $event })"
              [nzDisabled]="!canWrite"
            ></nz-input-number>
          </label>
          <label class="field switch" for="oai-autosync">
            <span>{{ 'openapiInvoice.field.autoSync' | translate }}</span>
            <nz-switch
              nzId="oai-autosync"
              [ngModel]="form().auto_sync_invoices"
              (ngModelChange)="patch({ auto_sync_invoices: $event })"
              [nzDisabled]="!canWrite"
            ></nz-switch>
          </label>
        </div>
        @if (form().environment === 'production') {
          <nz-alert
            nzType="warning"
            nzShowIcon
            data-test="production-warning"
            [nzMessage]="'openapiInvoice.hint.production' | translate"
          ></nz-alert>
        } @else {
          <nz-alert
            nzType="info"
            nzShowIcon
            [nzMessage]="'openapiInvoice.hint.sandbox' | translate"
          ></nz-alert>
        }
        <div class="actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-test="save"
            [nzLoading]="store.saving()"
            [disabled]="!canWrite"
            (click)="save()"
          >
            {{ 'openapiInvoice.action.save' | translate }}
          </button>
        </div>
      </section>

      <section class="panel">
        <h3>{{ 'openapiInvoice.section.diagnostics' | translate }}</h3>
        <div class="connection">
          @if (store.settings(); as settings) {
            <nz-tag
              [nzColor]="
                settings.connection_status === 'connected'
                  ? 'green'
                  : settings.connection_status === 'failed'
                    ? 'red'
                    : 'default'
              "
            >
              {{ 'openapiInvoice.connection.' + settings.connection_status | translate }}
            </nz-tag>
            @if (settings.last_connection_tested_at) {
              <span class="hint">{{ settings.last_connection_tested_at | date: 'medium' }}</span>
            }
            @if (settings.last_connection_latency_ms !== null) {
              <span class="hint">{{ settings.last_connection_latency_ms }} ms</span>
            }
          }
          <button
            nz-button
            type="button"
            data-test="test-connection"
            [nzLoading]="store.testing()"
            [disabled]="!canWrite"
            (click)="test()"
          >
            {{ 'openapiInvoice.action.testConnection' | translate }}
          </button>
        </div>
        @if (store.connection(); as connection) {
          <ul class="stack" data-test="connection-checks">
            @for (check of connection.checks; track check.country) {
              <li>
                <nz-tag [nzColor]="check.ok ? 'green' : 'red'">{{ check.country }}</nz-tag>
                @if (check.ok) {
                  {{ 'openapiInvoice.diagnostics.ok' | translate }} · {{ check.latency_ms }} ms ·
                  {{ check.configurations }}
                  {{ 'openapiInvoice.diagnostics.configurations' | translate }}
                } @else {
                  {{ 'openapiInvoice.error.' + (check.code ?? 'unknown') | translate }}
                  @if (check.message) {
                    <span class="hint">({{ check.message }})</span>
                  }
                }
              </li>
            }
          </ul>
        }
      </section>

      <section class="panel">
        <h3>{{ 'openapiInvoice.section.webhook' | translate }}</h3>
        <p class="hint">{{ 'openapiInvoice.hint.webhook' | translate }}</p>
        <div class="grid">
          <label class="field wide" for="oai-webhook-url">
            <span>{{ 'openapiInvoice.field.webhookUrl' | translate }}</span>
            <input
              nz-input
              id="oai-webhook-url"
              readonly
              [value]="store.settings()?.webhook_url ?? ''"
            />
          </label>
        </div>
        @if (revealedSecret(); as secret) {
          <nz-alert
            class="feedback"
            nzType="warning"
            nzShowIcon
            data-test="secret-once"
            [nzMessage]="'openapiInvoice.hint.secretOnce' | translate"
            [nzDescription]="secret"
          ></nz-alert>
        }
        <div class="actions">
          <button
            nz-button
            type="button"
            data-test="rotate-secret"
            nz-popconfirm
            [nzPopconfirmTitle]="'openapiInvoice.confirm.rotateSecret' | translate"
            [disabled]="!canWrite"
            (nzOnConfirm)="rotate()"
          >
            {{ 'openapiInvoice.action.rotateSecret' | translate }}
          </button>
        </div>
      </section>
    </nz-spin>
  `,
})
export class OaiSettingsComponent implements OnInit {
  protected readonly store = inject(OaiSettingsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(OPENAPI_INVOICE_MODULE);
  protected readonly environments = OAI_ENVIRONMENTS;
  protected readonly countries = OAI_CONFIGURABLE_COUNTRIES;
  protected readonly form = signal<SettingsForm>({ ...BLANK_FORM });
  protected readonly revealedSecret = signal<string | null>(null);

  constructor() {
    effect(() => {
      const settings = this.store.settings();
      if (settings) {
        this.form.set({
          is_enabled: settings.is_enabled,
          environment: settings.environment,
          api_token: '',
          timeout_seconds: settings.timeout_seconds,
          auto_sync_invoices: settings.auto_sync_invoices,
          enabled_countries: settings.enabled_countries,
        });
        this.revealedSecret.set(settings.webhook_secret);
      }
    });
  }

  ngOnInit(): void {
    void this.store.load();
  }

  protected patch(change: Partial<SettingsForm>): void {
    this.form.update((current) => ({ ...current, ...change }));
  }

  protected async save(): Promise<void> {
    const form = this.form();
    const payload: OaiSettingsPayload = {
      is_enabled: form.is_enabled,
      environment: form.environment,
      timeout_seconds: form.timeout_seconds,
      auto_sync_invoices: form.auto_sync_invoices,
      enabled_countries: form.enabled_countries,
    };
    if (form.api_token.trim() !== '') {
      payload.api_token = form.api_token.trim();
    }
    this.report(await this.store.save(payload), 'openapiInvoice.toast.saved');
  }

  protected async test(): Promise<void> {
    this.report(await this.store.testConnection(), 'openapiInvoice.toast.connectionTested');
  }

  protected async rotate(): Promise<void> {
    this.report(await this.store.rotateSecret(), 'openapiInvoice.toast.secretRotated');
  }

  private report(outcome: OaiOutcome, successKey: string): void {
    if (outcome.ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'openapiInvoice.error.unknown'));
    }
  }
}
