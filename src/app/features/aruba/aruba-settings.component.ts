import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ArubaApiService,
  ArubaConfiguration,
  ArubaConfigurationInput,
  ArubaEnvironment,
  ArubaMulticedente,
  I18nService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { reportHttpError } from '../hr/shared/hr-http.util';
import { arubaGaugeColor, arubaQuotaPercent, arubaSpacePercent } from './aruba.util';

/**
 * Aruba connection of the company: demo or production environment, credentials, the reference recipient code, the tier with the hourly quota gauge,
 * the callback URLs to register on Aruba and the linked companies (multicedenti).
 */
@Component({
  selector: 'app-aruba-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzRadioModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styles: [
    `
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
        gap: var(--space-3);
      }
      .field label {
        display: block;
        font-weight: 600;
        margin-bottom: var(--space-1);
      }
      .hint {
        color: var(--text-secondary);
        display: block;
        margin-top: var(--space-1);
      }
      .actions {
        display: flex;
        gap: var(--space-2);
        margin-top: var(--space-3);
        flex-wrap: wrap;
      }
      .url-row {
        display: flex;
        gap: var(--space-2);
        align-items: center;
        margin-bottom: var(--space-2);
      }
      .url-row code {
        flex: 1;
        overflow-wrap: anywhere;
      }
      nz-card {
        margin-bottom: var(--space-3);
      }
    `,
  ],
  template: `
    <app-page-header
      [title]="'ARUBA.SETTINGS.title' | translate"
      [subtitle]="'ARUBA.SETTINGS.subtitle' | translate"
    />

    @if (config(); as cfg) {
      @if (cfg.last_error) {
        <nz-alert
          nzType="error"
          nzShowIcon
          [nzMessage]="'ARUBA.SETTINGS.lastError' | translate"
          [nzDescription]="cfg.last_error"
          data-test="aruba-last-error"
        />
      }

      <nz-card [nzTitle]="'ARUBA.SETTINGS.connection' | translate">
        <div class="grid">
          <div class="field">
            <label for="aruba-environment">{{ 'ARUBA.SETTINGS.environment' | translate }}</label>
            <nz-radio-group
              id="aruba-environment"
              [ngModel]="form().environment"
              (ngModelChange)="patch({ environment: $event })"
              data-test="aruba-environment"
            >
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-radio-button nzValue="demo">{{
                'ARUBA.ENVIRONMENT.demo' | translate
              }}</label>
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-radio-button nzValue="production">{{
                'ARUBA.ENVIRONMENT.production' | translate
              }}</label>
            </nz-radio-group>
            @if (form().environment === 'production') {
              <span class="hint">{{ 'ARUBA.SETTINGS.productionHint' | translate }}</span>
            }
          </div>
          <div class="field">
            <label for="aruba-username">{{ 'ARUBA.SETTINGS.username' | translate }}</label>
            <input
              id="aruba-username"
              nz-input
              autocomplete="off"
              [ngModel]="form().username ?? ''"
              (ngModelChange)="patch({ username: $event })"
              [placeholder]="cfg.username_hint || ''"
            />
          </div>
          <div class="field">
            <label for="aruba-password">{{ 'ARUBA.SETTINGS.password' | translate }}</label>
            <input
              id="aruba-password"
              nz-input
              type="password"
              autocomplete="new-password"
              [ngModel]="form().password ?? ''"
              (ngModelChange)="patch({ password: $event })"
              [placeholder]="
                (cfg.has_credentials ? 'ARUBA.SETTINGS.passwordKeep' : 'ARUBA.SETTINGS.password')
                  | translate
              "
            />
          </div>
          <div class="field">
            <label for="aruba-recipient">{{ 'ARUBA.SETTINGS.recipientCode' | translate }}</label>
            <input
              id="aruba-recipient"
              nz-input
              maxlength="7"
              [ngModel]="form().codice_destinatario ?? ''"
              (ngModelChange)="patch({ codice_destinatario: $event })"
            />
            <span class="hint" data-test="aruba-recipient-reference">
              {{
                'ARUBA.SETTINGS.recipientHint' | translate: { code: cfg.reference_recipient_code }
              }}
            </span>
          </div>
          <div class="field">
            <label for="aruba-vat">{{ 'ARUBA.SETTINGS.senderVat' | translate }}</label>
            <input
              id="aruba-vat"
              nz-input
              [ngModel]="form().sender_vat_code ?? ''"
              (ngModelChange)="patch({ sender_vat_code: $event })"
            />
            <span class="hint">{{ 'ARUBA.SETTINGS.senderVatHint' | translate }}</span>
          </div>
          <div class="field">
            <label for="aruba-tier">{{ 'ARUBA.SETTINGS.tier' | translate }}</label>
            <nz-select
              id="aruba-tier"
              style="width: 100%"
              [ngModel]="form().tier ?? 0"
              (ngModelChange)="patch({ tier: $event })"
            >
              @for (tier of tiers(); track tier.value) {
                <nz-option
                  [nzValue]="tier.value"
                  [nzLabel]="
                    'ARUBA.SETTINGS.tierOption'
                      | translate: { tier: tier.value, hourly: tier.hourly }
                  "
                />
              }
            </nz-select>
          </div>
        </div>
        <div class="grid">
          <div class="field">
            <nz-switch
              [ngModel]="form().auto_sign ?? true"
              (ngModelChange)="patch({ auto_sign: $event })"
            />
            <span> {{ 'ARUBA.SETTINGS.autoSign' | translate }}</span>
            <span class="hint">{{ 'ARUBA.SETTINGS.autoSignHint' | translate }}</span>
          </div>
          <div class="field">
            <nz-switch
              [ngModel]="form().enabled ?? true"
              (ngModelChange)="patch({ enabled: $event })"
            />
            <span> {{ 'ARUBA.SETTINGS.enabled' | translate }}</span>
          </div>
          <div class="field">
            <nz-switch
              [ngModel]="form().activate_channel ?? false"
              (ngModelChange)="patch({ activate_channel: $event })"
            />
            <span> {{ 'ARUBA.SETTINGS.activateChannel' | translate }}</span>
            <span class="hint">{{ 'ARUBA.SETTINGS.activateChannelHint' | translate }}</span>
          </div>
        </div>
        <div class="actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            [nzLoading]="saving()"
            (click)="save()"
            data-test="aruba-save"
          >
            {{ 'ARUBA.ACTION.save' | translate }}
          </button>
          <button
            nz-button
            type="button"
            [nzLoading]="testing()"
            [disabled]="!cfg.id"
            (click)="testConnection()"
            data-test="aruba-test-connection"
          >
            {{ 'ARUBA.SETTINGS.testConnection' | translate }}
          </button>
        </div>
      </nz-card>

      @if (cfg.id) {
        <nz-card [nzTitle]="'ARUBA.SETTINGS.account' | translate">
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 2 }">
            <nz-descriptions-item [nzTitle]="'ARUBA.SETTINGS.token' | translate">
              <nz-tag [nzColor]="cfg.token_valid ? 'success' : 'default'">
                {{
                  (cfg.token_valid ? 'ARUBA.SETTINGS.tokenValid' : 'ARUBA.SETTINGS.tokenExpired')
                    | translate
                }}
              </nz-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'ARUBA.SETTINGS.account' | translate">
              {{ cfg.user_info?.userDescription || '-' }}
              @if (cfg.user_info?.vatCode) {
                <small>({{ cfg.user_info?.countryCode }}{{ cfg.user_info?.vatCode }})</small>
              }
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'ARUBA.SETTINGS.lastSignin' | translate">
              {{ cfg.last_signin_at ? (cfg.last_signin_at | date: 'medium') : '-' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'ARUBA.SETTINGS.lastSyncOut' | translate">
              {{ cfg.last_sync_out_at ? (cfg.last_sync_out_at | date: 'medium') : '-' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'ARUBA.SETTINGS.lastSyncIn' | translate">
              {{ cfg.last_sync_in_at ? (cfg.last_sync_in_at | date: 'medium') : '-' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'ARUBA.SETTINGS.annualLimit' | translate">{{
              cfg.annual_limit ?? '-'
            }}</nz-descriptions-item>
          </nz-descriptions>

          <div class="grid" style="margin-top: var(--space-3)">
            <div data-test="aruba-quota">
              <strong>{{ 'ARUBA.SETTINGS.hourlyQuota' | translate }}</strong>
              <nz-progress [nzPercent]="quotaPercent()" [nzStrokeColor]="quotaColor()" />
              <span class="hint">
                {{
                  'ARUBA.SETTINGS.quotaUsed'
                    | translate
                      : { used: cfg.hourly_quota?.used ?? 0, limit: cfg.hourly_quota?.limit ?? 0 }
                }}
                @if ((cfg.hourly_quota?.resets_in_seconds ?? 0) > 0) {
                  · {{ 'ARUBA.SETTINGS.quotaResets' | translate: { minutes: resetMinutes() } }}
                }
              </span>
            </div>
            <div data-test="aruba-space">
              <strong>{{ 'ARUBA.SETTINGS.space' | translate }}</strong>
              <nz-progress [nzPercent]="spacePercent()" [nzStrokeColor]="spaceColor()" />
              <span class="hint">
                {{
                  'ARUBA.SETTINGS.spaceUsed'
                    | translate: { used: cfg.used_space_kb ?? 0, max: cfg.max_space_kb ?? 0 }
                }}
              </span>
            </div>
          </div>
        </nz-card>

        <nz-card [nzTitle]="'ARUBA.SETTINGS.webhooks' | translate">
          <p>{{ 'ARUBA.SETTINGS.webhooksIntro' | translate }}</p>
          @for (entry of webhookUrls(); track entry.name) {
            <div class="url-row">
              <strong style="min-width: 190px">{{
                'ARUBA.WEBHOOK.' + entry.name | translate
              }}</strong>
              <code [attr.data-test]="'aruba-webhook-' + entry.name">{{ entry.url }}</code>
              <button nz-button nzSize="small" type="button" (click)="copy(entry.url)">
                {{ 'ARUBA.ACTION.copy' | translate }}
              </button>
            </div>
          }
          <div class="url-row">
            <strong style="min-width: 190px">{{ 'ARUBA.SETTINGS.webhookKey' | translate }}</strong>
            <code data-test="aruba-webhook-key">{{
              keyVisible() ? cfg.webhook_secret : '••••••••••••••••'
            }}</code>
            <button nz-button nzSize="small" type="button" (click)="keyVisible.set(!keyVisible())">
              {{ (keyVisible() ? 'ARUBA.ACTION.hide' : 'ARUBA.ACTION.show') | translate }}
            </button>
            <button
              nz-button
              nzSize="small"
              type="button"
              [disabled]="!cfg.webhook_secret"
              (click)="copy(cfg.webhook_secret ?? '')"
            >
              {{ 'ARUBA.ACTION.copy' | translate }}
            </button>
            <button
              nz-button
              nzSize="small"
              nzDanger
              type="button"
              nz-popconfirm
              [nzPopconfirmTitle]="'ARUBA.SETTINGS.rotateConfirm' | translate"
              (nzOnConfirm)="rotate()"
              data-test="aruba-rotate"
            >
              {{ 'ARUBA.SETTINGS.rotate' | translate }}
            </button>
          </div>
          <span class="hint">{{ 'ARUBA.SETTINGS.webhookKeyHint' | translate }}</span>
        </nz-card>

        <nz-card [nzTitle]="'ARUBA.SETTINGS.multicedenti' | translate">
          <div class="actions" style="margin-top: 0; margin-bottom: var(--space-3)">
            <button
              nz-button
              type="button"
              [nzLoading]="syncingCompanies()"
              (click)="syncCompanies()"
              data-test="aruba-sync-companies"
            >
              {{ 'ARUBA.SETTINGS.syncCompanies' | translate }}
            </button>
            <button nz-button type="button" (click)="requestReport()">
              {{ 'ARUBA.SETTINGS.companiesReport' | translate }}
            </button>
          </div>
          <nz-table #table nzSize="small" [nzData]="companies()" [nzFrontPagination]="false">
            <thead>
              <tr>
                <th>{{ 'ARUBA.COLUMN.company' | translate }}</th>
                <th>{{ 'ARUBA.COLUMN.vat' | translate }}</th>
                <th>{{ 'ARUBA.COLUMN.status' | translate }}</th>
                <th>{{ 'ARUBA.COLUMN.usage' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (company of table.data; track company.id) {
                <tr>
                  <td>{{ company.description || company.aruba_id }}</td>
                  <td>{{ company.country_code }}{{ company.vat_code }}</td>
                  <td>{{ company.status || '-' }}</td>
                  <td>{{ company.used_space_kb ?? '-' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (companies().length === 0) {
            <nz-empty [nzNotFoundContent]="'ARUBA.SETTINGS.noCompanies' | translate" />
          }
        </nz-card>
      }
    }
  `,
})
export class ArubaSettingsComponent implements OnInit {
  private readonly api = inject(ArubaApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly config = signal<ArubaConfiguration | null>(null);
  protected readonly form = signal<ArubaConfigurationInput>({ environment: 'demo' });
  protected readonly companies = signal<ArubaMulticedente[]>([]);
  protected readonly saving = signal(false);
  protected readonly testing = signal(false);
  protected readonly syncingCompanies = signal(false);
  protected readonly keyVisible = signal(false);

  protected readonly tiers = computed(() =>
    Object.entries(this.config()?.tiers ?? {}).map(([value, limits]) => ({
      value: Number(value),
      hourly: limits.hourly,
    })),
  );
  protected readonly webhookUrls = computed(() =>
    Object.entries(this.config()?.webhook_urls ?? {}).map(([name, url]) => ({ name, url })),
  );
  protected readonly quotaPercent = computed(() => {
    const quota = this.config()?.hourly_quota;

    return quota ? arubaQuotaPercent(quota.used, quota.limit) : 0;
  });
  protected readonly quotaColor = computed(() => arubaGaugeColor(this.quotaPercent()));
  protected readonly spacePercent = computed(() =>
    arubaSpacePercent(this.config()?.used_space_kb, this.config()?.max_space_kb),
  );
  protected readonly spaceColor = computed(() => arubaGaugeColor(this.spacePercent()));
  protected readonly resetMinutes = computed(() =>
    Math.ceil((this.config()?.hourly_quota?.resets_in_seconds ?? 0) / 60),
  );

  ngOnInit(): void {
    this.load();
  }

  protected patch(change: Partial<ArubaConfigurationInput>): void {
    this.form.update((current) => ({ ...current, ...change }));
  }

  protected save(): void {
    this.saving.set(true);
    this.api.saveConfiguration(this.form()).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.apply(response.data);
        this.message.success(this.i18n.translate('ARUBA.MSG.saved'));
        this.loadCompanies();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        reportHttpError(error, this.message, this.i18n);
      },
    });
  }

  protected testConnection(): void {
    this.testing.set(true);
    this.api.testConnection().subscribe({
      next: (response) => {
        this.testing.set(false);
        this.config.set(response.data.configuration);

        if (response.data.ok) {
          this.message.success(this.i18n.translate('ARUBA.MSG.connectionOk'));
        } else {
          this.message.error(
            response.data.error ?? this.i18n.translate('ARUBA.MSG.connectionFailed'),
          );
        }
      },
      error: (error: unknown) => {
        this.testing.set(false);
        reportHttpError(error, this.message, this.i18n);
      },
    });
  }

  protected rotate(): void {
    this.api.rotateWebhookSecret().subscribe({
      next: (response) => {
        this.config.set(response.data);
        this.keyVisible.set(true);
        this.message.warning(this.i18n.translate('ARUBA.MSG.keyRotated'));
      },
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  protected copy(value: string): void {
    void navigator.clipboard.writeText(value).then(
      () => this.message.success(this.i18n.translate('ARUBA.MSG.copied')),
      () => this.message.error(this.i18n.translate('ARUBA.MSG.copyFailed')),
    );
  }

  protected syncCompanies(): void {
    this.syncingCompanies.set(true);
    this.api.syncMulticedenti().subscribe({
      next: () => {
        this.syncingCompanies.set(false);
        this.message.success(this.i18n.translate('ARUBA.MSG.companiesSynced'));
        this.loadCompanies();
      },
      error: (error: unknown) => {
        this.syncingCompanies.set(false);
        reportHttpError(error, this.message, this.i18n);
      },
    });
  }

  protected requestReport(): void {
    this.api.multicedentiReport().subscribe({
      next: (response) => {
        const key = response.data.ready ? 'ARUBA.MSG.reportReady' : 'ARUBA.MSG.reportPending';
        this.message.info(this.i18n.translate(key, { seconds: response.data.retry_after }));
        this.loadCompanies();
      },
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  private load(): void {
    this.api.getConfiguration().subscribe({
      next: (response) => {
        this.apply(response.data);
        this.loadCompanies();
      },
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  private loadCompanies(): void {
    if (!this.config()?.id) {
      return;
    }

    this.api.listMulticedenti().subscribe({
      next: (response) => this.companies.set(response.data),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  /** The password and the user name are never sent back by the API: the form leaves them empty and a blank value keeps the stored one. */
  private apply(config: ArubaConfiguration): void {
    this.config.set(config);
    this.form.set({
      environment: config.environment as ArubaEnvironment,
      codice_destinatario: config.codice_destinatario,
      sender_vat_code: config.sender_vat_code ?? '',
      sender_country_code: config.sender_country_code ?? 'IT',
      auto_sign: config.auto_sign ?? true,
      enabled: config.enabled ?? true,
      tier: config.tier ?? 0,
    });
  }
}
