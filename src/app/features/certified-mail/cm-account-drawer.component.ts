import { Component, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  CertifiedMailAccount,
  CertifiedMailAccountPayload,
  CertifiedMailConnectionResult,
  CertifiedMailPreset,
  CertifiedMailProviderType,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { CertifiedMailConfigStore } from './certified-mail-config.store';
import {
  CM_COMPLIANCE_FLAGS,
  CM_ENCRYPTIONS,
  CM_PROVIDER_TYPES,
  CM_ROLES,
  isSwissProvider,
} from './certified-mail.util';

const EMPTY_DRAFT: CertifiedMailAccountPayload = {
  name: '',
  provider_type: 'pec_it',
  preset: null,
  jurisdiction: 'IT',
  address: '',
  imap_host: null,
  imap_port: 993,
  imap_encryption: 'ssl',
  smtp_host: null,
  smtp_port: 465,
  smtp_encryption: 'ssl',
  username: null,
  password: null,
  api_base_url: null,
  api_key: null,
  organization_certificate: null,
  compliance_flags: { zertes: false, oel_lp: false, schkg: false, lp: false },
  polling_interval_minutes: 15,
  default_assignee_user_id: null,
  default_assignee_role: null,
  auto_archive: false,
  is_active: true,
};

/** Mailbox setup drawer: Italian PEC (IMAP/S + SMTP/S presets) or Swiss IncaMail / PrivaSphere, with a connection test. */
@Component({
  selector: 'app-cm-account-drawer',
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
  ],
  styleUrl: './certified-mail.scss',
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzWidth]="620"
      [nzTitle]="
        (account() ? 'certifiedMail.accounts.edit' : 'certifiedMail.accounts.new') | translate
      "
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
        <div data-testid="cmx-account-form">
          <div class="cmx-form-grid">
            <div class="cmx-field">
              <label for="cmx-acc-provider">{{
                'certifiedMail.accounts.provider' | translate
              }}</label>
              <nz-select
                nzId="cmx-acc-provider"
                [ngModel]="draft().provider_type"
                (ngModelChange)="setProvider($event)"
                data-testid="cmx-acc-provider"
              >
                @for (provider of providers; track provider) {
                  <nz-option
                    [nzValue]="provider"
                    [nzLabel]="'certifiedMail.providerType.' + provider | translate"
                  />
                }
              </nz-select>
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-preset">{{ 'certifiedMail.accounts.preset' | translate }}</label>
              <nz-select
                nzId="cmx-acc-preset"
                nzAllowClear
                [ngModel]="draft().preset"
                (ngModelChange)="applyPreset($event)"
                data-testid="cmx-acc-preset"
              >
                @for (preset of presetsForProvider(); track preset.code) {
                  <nz-option [nzValue]="preset.code" [nzLabel]="preset.label" />
                }
              </nz-select>
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-name">{{ 'certifiedMail.accounts.name' | translate }}</label>
              <input
                nz-input
                id="cmx-acc-name"
                [ngModel]="draft().name"
                (ngModelChange)="patch({ name: $event })"
                data-testid="cmx-acc-name"
              />
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-address">{{
                'certifiedMail.accounts.address' | translate
              }}</label>
              <input
                nz-input
                id="cmx-acc-address"
                type="email"
                [ngModel]="draft().address"
                (ngModelChange)="patch({ address: $event })"
                data-testid="cmx-acc-address"
              />
            </div>
          </div>

          @if (swiss()) {
            <h4>{{ 'certifiedMail.accounts.section.platform' | translate }}</h4>
            <div class="cmx-form-grid">
              <div class="cmx-field cmx-field-wide">
                <label for="cmx-acc-api">{{
                  'certifiedMail.accounts.apiBaseUrl' | translate
                }}</label>
                <input
                  nz-input
                  id="cmx-acc-api"
                  type="url"
                  [ngModel]="draft().api_base_url ?? ''"
                  (ngModelChange)="patch({ api_base_url: $event || null })"
                  data-testid="cmx-acc-api"
                />
              </div>
              <div class="cmx-field">
                <label for="cmx-acc-key">{{ 'certifiedMail.accounts.apiKey' | translate }}</label>
                <input
                  nz-input
                  id="cmx-acc-key"
                  type="password"
                  autocomplete="new-password"
                  [placeholder]="
                    (account()?.has_api_key ? 'certifiedMail.accounts.secretKept' : '') | translate
                  "
                  [ngModel]="draft().api_key ?? ''"
                  (ngModelChange)="patch({ api_key: $event || null })"
                  data-testid="cmx-acc-key"
                />
              </div>
              <div class="cmx-field">
                <label for="cmx-acc-user">{{
                  'certifiedMail.accounts.username' | translate
                }}</label>
                <input
                  nz-input
                  id="cmx-acc-user"
                  [ngModel]="draft().username ?? ''"
                  (ngModelChange)="patch({ username: $event || null })"
                />
              </div>
              <div class="cmx-field cmx-field-wide">
                <label for="cmx-acc-cert">{{
                  'certifiedMail.accounts.certificate' | translate
                }}</label>
                <textarea
                  nz-input
                  id="cmx-acc-cert"
                  rows="4"
                  [placeholder]="'certifiedMail.accounts.certificateHint' | translate"
                  [ngModel]="draft().organization_certificate ?? ''"
                  (ngModelChange)="patch({ organization_certificate: $event || null })"
                  data-testid="cmx-acc-cert"
                ></textarea>
                @if (account()?.organization_certificate_subject; as subject) {
                  <small>{{ subject }}</small>
                }
              </div>
              <div class="cmx-field cmx-field-wide">
                <span id="cmx-acc-flags">{{
                  'certifiedMail.accounts.compliance' | translate
                }}</span>
                <div role="group" aria-labelledby="cmx-acc-flags">
                  @for (flag of flags; track flag) {
                    <span
                      nz-checkbox
                      [ngModel]="draft().compliance_flags[flag]"
                      (ngModelChange)="setFlag(flag, $event)"
                    >
                      {{ 'certifiedMail.compliance.' + flag | translate }}
                    </span>
                  }
                </div>
              </div>
            </div>
          }

          <h4>
            {{
              (swiss()
                ? 'certifiedMail.accounts.section.gateway'
                : 'certifiedMail.accounts.section.imap'
              ) | translate
            }}
          </h4>
          <div class="cmx-form-grid">
            <div class="cmx-field">
              <label for="cmx-acc-imap">{{ 'certifiedMail.accounts.imapHost' | translate }}</label>
              <input
                nz-input
                id="cmx-acc-imap"
                [ngModel]="draft().imap_host ?? ''"
                (ngModelChange)="patch({ imap_host: $event || null })"
                data-testid="cmx-acc-imap"
              />
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-imap-port">{{
                'certifiedMail.accounts.imapPort' | translate
              }}</label>
              <nz-input-number
                nzId="cmx-acc-imap-port"
                [nzMin]="1"
                [nzMax]="65535"
                [ngModel]="draft().imap_port"
                (ngModelChange)="patch({ imap_port: $event })"
              />
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-smtp">{{ 'certifiedMail.accounts.smtpHost' | translate }}</label>
              <input
                nz-input
                id="cmx-acc-smtp"
                [ngModel]="draft().smtp_host ?? ''"
                (ngModelChange)="patch({ smtp_host: $event || null })"
                data-testid="cmx-acc-smtp"
              />
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-smtp-port">{{
                'certifiedMail.accounts.smtpPort' | translate
              }}</label>
              <nz-input-number
                nzId="cmx-acc-smtp-port"
                [nzMin]="1"
                [nzMax]="65535"
                [ngModel]="draft().smtp_port"
                (ngModelChange)="patch({ smtp_port: $event })"
              />
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-smtp-enc">{{
                'certifiedMail.accounts.smtpEncryption' | translate
              }}</label>
              <nz-select
                nzId="cmx-acc-smtp-enc"
                [ngModel]="draft().smtp_encryption"
                (ngModelChange)="patch({ smtp_encryption: $event })"
              >
                @for (encryption of encryptions; track encryption) {
                  <nz-option
                    [nzValue]="encryption"
                    [nzLabel]="'certifiedMail.encryption.' + encryption | translate"
                  />
                }
              </nz-select>
            </div>
            @if (!swiss()) {
              <div class="cmx-field">
                <label for="cmx-acc-pec-user">{{
                  'certifiedMail.accounts.username' | translate
                }}</label>
                <input
                  nz-input
                  id="cmx-acc-pec-user"
                  autocomplete="off"
                  [ngModel]="draft().username ?? ''"
                  (ngModelChange)="patch({ username: $event || null })"
                  data-testid="cmx-acc-username"
                />
              </div>
            }
            <div class="cmx-field">
              <label for="cmx-acc-pass">{{ 'certifiedMail.accounts.password' | translate }}</label>
              <input
                nz-input
                id="cmx-acc-pass"
                type="password"
                autocomplete="new-password"
                [placeholder]="
                  (account()?.has_password ? 'certifiedMail.accounts.secretKept' : '') | translate
                "
                [ngModel]="draft().password ?? ''"
                (ngModelChange)="patch({ password: $event || null })"
                data-testid="cmx-acc-password"
              />
            </div>
          </div>

          <h4>{{ 'certifiedMail.accounts.section.automation' | translate }}</h4>
          <div class="cmx-form-grid">
            <div class="cmx-field">
              <label for="cmx-acc-poll">{{ 'certifiedMail.accounts.polling' | translate }}</label>
              <nz-input-number
                nzId="cmx-acc-poll"
                [nzMin]="1"
                [nzMax]="1440"
                [ngModel]="draft().polling_interval_minutes"
                (ngModelChange)="patch({ polling_interval_minutes: $event ?? 15 })"
              />
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-role">{{
                'certifiedMail.accounts.defaultRole' | translate
              }}</label>
              <nz-select
                nzId="cmx-acc-role"
                nzAllowClear
                [ngModel]="draft().default_assignee_role"
                (ngModelChange)="patch({ default_assignee_role: $event })"
              >
                @for (role of roles; track role) {
                  <nz-option
                    [nzValue]="role"
                    [nzLabel]="'certifiedMail.role.' + role | translate"
                  />
                }
              </nz-select>
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-archive">{{
                'certifiedMail.accounts.autoArchive' | translate
              }}</label>
              <nz-switch
                nzId="cmx-acc-archive"
                [ngModel]="draft().auto_archive"
                (ngModelChange)="patch({ auto_archive: $event })"
              />
            </div>
            <div class="cmx-field">
              <label for="cmx-acc-active">{{ 'certifiedMail.accounts.active' | translate }}</label>
              <nz-switch
                nzId="cmx-acc-active"
                [ngModel]="draft().is_active"
                (ngModelChange)="patch({ is_active: $event })"
              />
            </div>
          </div>

          @if (error(); as message) {
            <nz-alert
              class="cmx-banner"
              nzType="error"
              nzShowIcon
              [nzMessage]="message | translate"
              data-testid="cmx-acc-error"
            />
          }
          @if (result(); as test) {
            <nz-alert
              class="cmx-banner"
              role="status"
              nzShowIcon
              [nzType]="test.ok ? 'success' : 'error'"
              [nzMessage]="
                (test.ok ? 'certifiedMail.accounts.testOk' : 'certifiedMail.accounts.testFailed')
                  | translate
              "
              [nzDescription]="test.message"
              data-testid="cmx-acc-test-result"
            />
          }

          <div class="cmx-actions">
            <button
              nz-button
              nzType="primary"
              [disabled]="!valid()"
              [nzLoading]="store.saving()"
              data-testid="cmx-acc-save"
              (click)="save(false)"
            >
              {{ 'certifiedMail.accounts.save' | translate }}
            </button>
            <button
              nz-button
              [disabled]="!valid()"
              [nzLoading]="store.busyId() !== null"
              data-testid="cmx-acc-test"
              (click)="save(true)"
            >
              {{ 'certifiedMail.accounts.saveAndTest' | translate }}
            </button>
          </div>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class CmAccountDrawerComponent {
  readonly account = input<CertifiedMailAccount | null>(null);
  readonly open = model(false);
  readonly saved = output<void>();

  protected readonly store = inject(CertifiedMailConfigStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly providers = CM_PROVIDER_TYPES;
  protected readonly flags = CM_COMPLIANCE_FLAGS;
  protected readonly encryptions = CM_ENCRYPTIONS;
  protected readonly roles = CM_ROLES;
  protected readonly draft = signal<CertifiedMailAccountPayload>({ ...EMPTY_DRAFT });
  protected readonly error = signal<string | null>(null);
  /** Id of the account created by this drawer, so a second save updates it instead of creating a duplicate. */
  private readonly createdId = signal<string | null>(null);
  protected readonly result = signal<CertifiedMailConnectionResult | null>(null);

  protected readonly swiss = computed(() => isSwissProvider(this.draft().provider_type));
  protected readonly presetsForProvider = computed(() =>
    this.store.presets().filter((preset) => preset.provider_type === this.draft().provider_type),
  );
  protected readonly valid = computed(() => {
    const draft = this.draft();

    return draft.name.trim() !== '' && draft.address.trim() !== '';
  });

  constructor() {
    effect(() => {
      if (!this.open()) {
        return;
      }
      const account = this.account();
      this.error.set(null);
      this.result.set(null);
      this.createdId.set(null);
      this.draft.set(
        account === null
          ? { ...EMPTY_DRAFT, compliance_flags: { ...EMPTY_DRAFT.compliance_flags } }
          : {
              name: account.name,
              provider_type: account.provider_type,
              preset: account.preset,
              jurisdiction: account.jurisdiction,
              address: account.address,
              imap_host: account.imap_host,
              imap_port: account.imap_port,
              imap_encryption: account.imap_encryption,
              smtp_host: account.smtp_host,
              smtp_port: account.smtp_port,
              smtp_encryption: account.smtp_encryption,
              username: account.username,
              password: null,
              api_base_url: account.api_base_url,
              api_key: null,
              organization_certificate: null,
              compliance_flags: { ...account.compliance_flags },
              polling_interval_minutes: account.polling_interval_minutes,
              default_assignee_user_id: account.default_assignee_user_id,
              default_assignee_role: account.default_assignee_role,
              auto_archive: account.auto_archive,
              is_active: account.is_active,
            },
      );
    });
  }

  protected patch(change: Partial<CertifiedMailAccountPayload>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected setFlag(flag: (typeof CM_COMPLIANCE_FLAGS)[number], value: boolean): void {
    this.draft.update((draft) => ({
      ...draft,
      compliance_flags: { ...draft.compliance_flags, [flag]: value },
    }));
  }

  protected setProvider(provider: CertifiedMailProviderType): void {
    this.patch({
      provider_type: provider,
      jurisdiction: isSwissProvider(provider) ? 'CH' : 'IT',
      preset: null,
    });
  }

  protected applyPreset(code: string | null): void {
    const preset: CertifiedMailPreset | undefined = this.store
      .presets()
      .find((candidate) => candidate.code === code);
    if (preset === undefined) {
      this.patch({ preset: null });

      return;
    }
    this.patch({
      preset: preset.code,
      imap_host: preset.imap_host,
      imap_port: preset.imap_port ?? this.draft().imap_port,
      smtp_host: preset.smtp_host,
      smtp_port: preset.smtp_port ?? this.draft().smtp_port,
    });
  }

  protected async save(test: boolean): Promise<void> {
    this.error.set(null);
    this.result.set(null);
    const outcome = await this.store.saveAccount(
      this.createdId() ?? this.account()?.id ?? null,
      this.draft(),
    );

    if (!outcome.ok || outcome.data === null) {
      this.error.set(outcome.error ?? 'certifiedMail.error.generic');

      return;
    }
    this.createdId.set(outcome.data.id);
    this.saved.emit();
    if (!test) {
      this.message.success(this.i18n.translate('certifiedMail.accounts.saved'));
      this.open.set(false);

      return;
    }
    const check = await this.store.testConnection(outcome.data.id);
    if (check.ok && check.data !== null) {
      this.result.set(check.data);
    } else {
      this.error.set(check.error ?? 'certifiedMail.error.generic');
    }
  }
}
