import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { OmnichannelApiService } from '../data-access/omnichannel-api.service';
import {
  OMNICHANNEL_CHANNEL_TYPES,
  OmnichannelAccount,
  OmnichannelAccountPayload,
  OmnichannelChannelType,
  OmnichannelCredentials,
} from '../models/omnichannel.models';
import { apiErrorText, channelFamily, channelIcon } from '../omnichannel.util';

type CredentialKey = keyof OmnichannelCredentials;

/** Credential fields each gateway needs. */
export const CREDENTIAL_FIELDS: Record<OmnichannelChannelType, readonly CredentialKey[]> = {
  whatsapp_cloud_api_meta: ['access_token'],
  telegram_bot: ['bot_token'],
  sms_swisscom: ['api_key', 'api_secret'],
  sms_skebby: ['username', 'password'],
  sms_twilio: ['account_sid', 'auth_token'],
};

export const DEFAULT_OPT_OUT_KEYWORDS: readonly string[] = ['STOP', 'ARRET', 'STOPP', 'UNSUBSCRIBE'];

/** Channel accounts of the tenant: Meta WhatsApp Cloud API, Telegram bot and the Swisscom, Skebby and Twilio SMS gateways. */
@Component({
  selector: 'app-omnichannel-accounts-panel',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="toolbar">
      <button nz-button nzType="primary" type="button" (click)="openCreate()" data-testid="account-add">
        {{ 'OMNICHANNEL.SETTINGS.ADD_ACCOUNT' | translate }}
      </button>
    </div>
    <nz-table #table [nzData]="accounts()" [nzLoading]="loading()" [nzFrontPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'OMNICHANNEL.SETTINGS.DISPLAY_NAME' | translate }}</th>
          <th>{{ 'OMNICHANNEL.SETTINGS.CHANNEL' | translate }}</th>
          <th>{{ 'OMNICHANNEL.SETTINGS.STATUS' | translate }}</th>
          <th>{{ 'OMNICHANNEL.SETTINGS.WEBHOOK_URL' | translate }}</th>
          <th>{{ 'OMNICHANNEL.SETTINGS.ACTIONS' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (account of table.data; track account.id) {
          <tr data-testid="account-row">
            <td>{{ account.display_name }}</td>
            <td><i [class]="iconOf(account.channel_type)" aria-hidden="true"></i> {{ 'OMNICHANNEL.CHANNEL.' + account.channel_type.toUpperCase() | translate }}</td>
            <td>
              <nz-tag [nzColor]="account.is_active ? 'green' : 'default'">{{ (account.is_active ? 'OMNICHANNEL.SETTINGS.ACTIVE' : 'OMNICHANNEL.SETTINGS.INACTIVE') | translate }}</nz-tag>
              @if (account.is_default_for_channel) {
                <nz-tag nzColor="blue">{{ 'OMNICHANNEL.SETTINGS.DEFAULT' | translate }}</nz-tag>
              }
              @if (!account.has_credentials) {
                <nz-tag nzColor="orange">{{ 'OMNICHANNEL.SETTINGS.NO_CREDENTIALS' | translate }}</nz-tag>
              }
            </td>
            <td><code>{{ account.webhook_url }}</code></td>
            <td>
              <button nz-button nzSize="small" type="button" (click)="test(account)" data-testid="account-test">{{ 'OMNICHANNEL.SETTINGS.TEST_CONNECTION' | translate }}</button>
              <button nz-button nzSize="small" type="button" (click)="openEdit(account)" data-testid="account-edit">{{ 'OMNICHANNEL.SETTINGS.EDIT' | translate }}</button>
              <button nz-button nzSize="small" nzDanger type="button" nz-popconfirm [nzPopconfirmTitle]="'OMNICHANNEL.SETTINGS.CONFIRM_DELETE' | translate" (nzOnConfirm)="remove(account)" data-testid="account-delete">{{ 'OMNICHANNEL.SETTINGS.DELETE' | translate }}</button>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal [nzVisible]="modalOpen()" [nzTitle]="'OMNICHANNEL.SETTINGS.ACCOUNT_FORM' | translate" [nzOkText]="'OMNICHANNEL.SETTINGS.SAVE' | translate" [nzCancelText]="'OMNICHANNEL.SETTINGS.CANCEL' | translate" [nzOkLoading]="saving()" [nzOkDisabled]="form.invalid" nzWidth="640px" (nzOnOk)="save()" (nzOnCancel)="modalOpen.set(false)">
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'OMNICHANNEL.SETTINGS.CHANNEL' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="channel_type" data-testid="account-channel">
                @for (type of channelTypes; track type) {
                  <nz-option [nzValue]="type" [nzLabel]="('OMNICHANNEL.CHANNEL.' + type.toUpperCase()) | translate"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'OMNICHANNEL.SETTINGS.DISPLAY_NAME' | translate }}</nz-form-label>
            <nz-form-control><input nz-input formControlName="display_name" data-testid="account-name" /></nz-form-control>
          </nz-form-item>

          @if (family() === 'whatsapp') {
            <nz-form-item>
              <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.WABA_PHONE_NUMBER_ID' | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="waba_phone_number_id" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.WABA_BUSINESS_ACCOUNT_ID' | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="waba_business_account_id" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.VERIFY_TOKEN' | translate }}</nz-form-label>
              <nz-form-control><input nz-input type="password" autocomplete="off" formControlName="verify_token" /></nz-form-control>
            </nz-form-item>
          }
          @if (family() === 'telegram') {
            <nz-form-item>
              <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.TELEGRAM_BOT_USERNAME' | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="telegram_bot_username" /></nz-form-control>
            </nz-form-item>
          }
          @if (family() === 'sms') {
            <nz-form-item>
              <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.ALPHANUMERIC_SENDER_ID' | translate }}</nz-form-label>
              <nz-form-control><input nz-input maxlength="11" formControlName="alphanumeric_sender_id" data-testid="account-sender" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.AGCOM_ALIAS_CODE' | translate }}</nz-form-label>
              <nz-form-control [nzExtra]="'OMNICHANNEL.SETTINGS.AGCOM_ALIAS_HINT' | translate">
                <input nz-input formControlName="agcom_alias_registration_code" data-testid="account-agcom" />
              </nz-form-control>
            </nz-form-item>
          }

          @for (field of credentialFields(); track field) {
            <nz-form-item>
              <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.CREDENTIAL_' + field.toUpperCase() | translate }}</nz-form-label>
              <nz-form-control [nzExtra]="editing() ? ('OMNICHANNEL.SETTINGS.CREDENTIAL_KEEP' | translate) : undefined">
                <input nz-input type="password" autocomplete="off" [formControl]="credentialControl(field)" [attr.data-testid]="'credential-' + field" />
              </nz-form-control>
            </nz-form-item>
          }
          <nz-form-item>
            <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.WEBHOOK_SECRET' | translate }}</nz-form-label>
            <nz-form-control><input nz-input type="password" autocomplete="off" formControlName="webhook_secret" /></nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.OPT_OUT_KEYWORDS' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select nzMode="tags" formControlName="opt_out_keywords" [nzTokenSeparators]="[',', ' ']"></nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label>{{ 'OMNICHANNEL.SETTINGS.FALLBACK_DELAY' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'OMNICHANNEL.SETTINGS.FALLBACK_DELAY_HINT' | translate">
              <nz-input-number formControlName="fallback_delay_minutes" [nzMin]="1" [nzMax]="1440" data-testid="account-fallback"></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-control>
              <label><nz-switch formControlName="is_active"></nz-switch> {{ 'OMNICHANNEL.SETTINGS.ACTIVE' | translate }}</label>
              <label class="gap"><nz-switch formControlName="is_default_for_channel"></nz-switch> {{ 'OMNICHANNEL.SETTINGS.DEFAULT' | translate }}</label>
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      margin-bottom: 12px;
    }
    .gap {
      margin-left: 16px;
    }
    td button + button {
      margin-left: 4px;
    }
  `,
})
export class OmnichannelAccountsPanelComponent implements OnInit {
  private readonly api = inject(OmnichannelApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly channelTypes = OMNICHANNEL_CHANNEL_TYPES;
  protected readonly accounts = signal<OmnichannelAccount[]>([]);
  protected readonly loading = signal(false);
  protected readonly modalOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly editing = signal<OmnichannelAccount | null>(null);

  protected readonly form = this.fb.group({
    channel_type: this.fb.control<OmnichannelChannelType>('whatsapp_cloud_api_meta', Validators.required),
    display_name: this.fb.control('', [Validators.required, Validators.maxLength(120)]),
    waba_phone_number_id: this.fb.control(''),
    waba_business_account_id: this.fb.control(''),
    telegram_bot_username: this.fb.control(''),
    alphanumeric_sender_id: this.fb.control('', Validators.maxLength(11)),
    agcom_alias_registration_code: this.fb.control(''),
    opt_out_keywords: this.fb.control<string[]>([...DEFAULT_OPT_OUT_KEYWORDS]),
    fallback_delay_minutes: this.fb.control(5, [Validators.required, Validators.min(1)]),
    is_active: this.fb.control(true),
    is_default_for_channel: this.fb.control(false),
    webhook_secret: this.fb.control(''),
    verify_token: this.fb.control(''),
  });
  private readonly credentials = this.fb.group({
    access_token: this.fb.control(''),
    bot_token: this.fb.control(''),
    api_key: this.fb.control(''),
    api_secret: this.fb.control(''),
    account_sid: this.fb.control(''),
    auth_token: this.fb.control(''),
    username: this.fb.control(''),
    password: this.fb.control(''),
  });

  private readonly channelValue = toSignal(this.form.controls.channel_type.valueChanges, {
    initialValue: this.form.controls.channel_type.value,
  });
  protected readonly family = computed(() => channelFamily(this.channelValue()));
  protected readonly credentialFields = computed(() => CREDENTIAL_FIELDS[this.channelValue()]);

  ngOnInit(): void {
    this.load();
  }

  protected iconOf(type: OmnichannelChannelType): string {
    return channelIcon(type);
  }

  protected credentialControl(field: CredentialKey) {
    return this.credentials.controls[field];
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.form.reset();
    this.credentials.reset();
    this.form.controls.opt_out_keywords.setValue([...DEFAULT_OPT_OUT_KEYWORDS]);
    this.form.controls.fallback_delay_minutes.setValue(5);
    this.form.controls.is_active.setValue(true);
    this.modalOpen.set(true);
  }

  protected openEdit(account: OmnichannelAccount): void {
    this.editing.set(account);
    this.credentials.reset();
    this.form.reset({
      channel_type: account.channel_type,
      display_name: account.display_name,
      waba_phone_number_id: account.waba_phone_number_id ?? '',
      waba_business_account_id: account.waba_business_account_id ?? '',
      telegram_bot_username: account.telegram_bot_username ?? '',
      alphanumeric_sender_id: account.alphanumeric_sender_id ?? '',
      agcom_alias_registration_code: account.agcom_alias_registration_code ?? '',
      opt_out_keywords: account.opt_out_keywords,
      fallback_delay_minutes: account.fallback_delay_minutes,
      is_active: account.is_active,
      is_default_for_channel: account.is_default_for_channel,
      webhook_secret: '',
      verify_token: '',
    });
    this.modalOpen.set(true);
  }

  protected save(): void {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const credentials: OmnichannelCredentials = {};
    for (const field of CREDENTIAL_FIELDS[value.channel_type]) {
      const entered = this.credentials.controls[field].value;
      if (entered !== '') {
        credentials[field] = entered;
      }
    }
    const payload: OmnichannelAccountPayload = {
      channel_type: value.channel_type,
      display_name: value.display_name,
      waba_phone_number_id: value.waba_phone_number_id || null,
      waba_business_account_id: value.waba_business_account_id || null,
      telegram_bot_username: value.telegram_bot_username || null,
      alphanumeric_sender_id: value.alphanumeric_sender_id || null,
      agcom_alias_registration_code: value.agcom_alias_registration_code || null,
      opt_out_keywords: value.opt_out_keywords,
      fallback_delay_minutes: value.fallback_delay_minutes,
      is_active: value.is_active,
      is_default_for_channel: value.is_default_for_channel,
    };
    if (Object.keys(credentials).length > 0) {
      payload.credentials = credentials;
    }
    if (value.webhook_secret !== '') {
      payload.webhook_secret = value.webhook_secret;
    }
    if (value.verify_token !== '') {
      payload.verify_token = value.verify_token;
    }

    const current = this.editing();
    this.saving.set(true);
    const request = current === null ? this.api.createAccount(payload) : this.api.updateAccount(current.id, payload);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.modalOpen.set(false);
        this.toast.success(this.i18n.instant('OMNICHANNEL.SETTINGS.SAVED'));
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.SETTINGS.SAVE_ERROR')));
      },
    });
  }

  protected test(account: OmnichannelAccount): void {
    this.api.testAccountConnection(account.id).subscribe({
      next: (response) => {
        if (response.data.ok) {
          this.toast.success(response.data.message || this.i18n.instant('OMNICHANNEL.SETTINGS.TEST_OK'));
        } else {
          this.toast.error(response.data.message || this.i18n.instant('OMNICHANNEL.SETTINGS.TEST_FAILED'));
        }
      },
      error: (error: unknown) => this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.SETTINGS.TEST_FAILED'))),
    });
  }

  protected remove(account: OmnichannelAccount): void {
    this.api.deleteAccount(account.id).subscribe({
      next: () => {
        this.toast.success(this.i18n.instant('OMNICHANNEL.SETTINGS.DELETED'));
        this.load();
      },
      error: (error: unknown) => this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.SETTINGS.SAVE_ERROR'))),
    });
  }

  private load(): void {
    this.loading.set(true);
    this.api.getAccounts().subscribe({
      next: (response) => {
        this.accounts.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.SETTINGS.LOAD_ERROR')));
      },
    });
  }
}
