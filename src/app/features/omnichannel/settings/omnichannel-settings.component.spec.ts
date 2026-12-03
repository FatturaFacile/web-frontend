import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormArray, FormGroup } from '@angular/forms';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { TranslateService } from '@core';
import { icons } from '../../../icons-provider';
import { OmnichannelApiService } from '../data-access/omnichannel-api.service';
import { OmnichannelAccount } from '../models/omnichannel.models';
import { template } from '../omnichannel.fixtures';
import { CREDENTIAL_FIELDS, OmnichannelAccountsPanelComponent } from './omnichannel-accounts-panel.component';
import { OmnichannelSettingsComponent } from './omnichannel-settings.component';
import { OmnichannelTemplatesPanelComponent } from './omnichannel-templates-panel.component';

const account: OmnichannelAccount = {
  id: 'acc-1',
  channel_type: 'sms_skebby',
  display_name: 'Skebby IT',
  waba_phone_number_id: null,
  waba_business_account_id: null,
  telegram_bot_username: null,
  alphanumeric_sender_id: 'ACME',
  agcom_alias_registration_code: 'AGCOM-123',
  opt_out_keywords: ['STOP'],
  fallback_delay_minutes: 5,
  is_active: true,
  is_default_for_channel: true,
  has_credentials: true,
  webhook_url: 'https://api.example.test/api/webhooks/omnichannel/sms/acc-1',
  created_at: '2026-12-01T10:00:00Z',
};

const apiSpy = {
  getAccounts: vi.fn(),
  createAccount: vi.fn(),
  updateAccount: vi.fn(),
  deleteAccount: vi.fn(),
  testAccountConnection: vi.fn(),
  getTemplates: vi.fn(),
  createTemplate: vi.fn(),
  updateTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
};
const messageSpy = { success: vi.fn(), error: vi.fn() };
const translateSpy = {
  translate: vi.fn().mockImplementation((key: string) => key),
  instant: vi.fn().mockImplementation((key: string) => key),
};

function setup(): Promise<void> {
  vi.clearAllMocks();
  apiSpy.getAccounts.mockReturnValue(of({ data: [account] }));
  apiSpy.createAccount.mockReturnValue(of({ data: account }));
  apiSpy.updateAccount.mockReturnValue(of({ data: account }));
  apiSpy.deleteAccount.mockReturnValue(of({ data: null }));
  apiSpy.testAccountConnection.mockReturnValue(of({ data: { ok: true, message: 'Connected' } }));
  apiSpy.getTemplates.mockReturnValue(of({ data: [template()] }));
  apiSpy.createTemplate.mockReturnValue(of({ data: template() }));
  apiSpy.updateTemplate.mockReturnValue(of({ data: template() }));
  apiSpy.deleteTemplate.mockReturnValue(of({ data: null }));

  return TestBed.configureTestingModule({
    imports: [OmnichannelSettingsComponent],
    providers: [
      { provide: OmnichannelApiService, useValue: apiSpy },
      { provide: NzMessageService, useValue: messageSpy },
      { provide: TranslateService, useValue: translateSpy },
      provideNzIcons(icons),
    ],
  })
    .compileComponents()
    .then(() => undefined);
}

describe('OmnichannelSettingsComponent', () => {
  let fixture: ComponentFixture<OmnichannelSettingsComponent>;

  beforeEach(async () => {
    await setup();
    fixture = TestBed.createComponent(OmnichannelSettingsComponent);
    fixture.detectChanges();
  });

  it('opens on the accounts tab and loads them', () => {
    expect(apiSpy.getAccounts).toHaveBeenCalled();
    expect(apiSpy.getTemplates).not.toHaveBeenCalled();
  });

  it('switches to the templates tab and loads the templates', () => {
    (fixture.componentInstance as unknown as { tab: { set(v: string): void } }).tab.set('templates');
    fixture.detectChanges();

    expect(apiSpy.getTemplates).toHaveBeenCalled();
  });
});

describe('OmnichannelAccountsPanelComponent', () => {
  let component: OmnichannelAccountsPanelComponent;

  const call = (name: string, ...args: unknown[]): void => (component as unknown as Record<string, (...a: unknown[]) => void>)[name](...args);
  const form = () => (component as unknown as { form: FormGroup }).form;

  beforeEach(async () => {
    await setup();
    const fixture = TestBed.createComponent(OmnichannelAccountsPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('knows the credentials each gateway needs', () => {
    expect(CREDENTIAL_FIELDS.sms_twilio).toEqual(['account_sid', 'auth_token']);
    expect(CREDENTIAL_FIELDS.telegram_bot).toEqual(['bot_token']);
    expect(CREDENTIAL_FIELDS.whatsapp_cloud_api_meta).toEqual(['access_token']);
  });

  it('creates an account with the default opt-out keywords, fallback delay and entered credentials only', () => {
    call('openCreate');
    form().patchValue({ channel_type: 'sms_twilio', display_name: 'Twilio CH', alphanumeric_sender_id: 'ACME' });
    (component as unknown as { credentialControl(f: string): { setValue(v: string): void } }).credentialControl('account_sid').setValue('AC1');

    call('save');

    const payload = apiSpy.createAccount.mock.calls[0][0];
    expect(payload).toMatchObject({
      channel_type: 'sms_twilio',
      display_name: 'Twilio CH',
      alphanumeric_sender_id: 'ACME',
      fallback_delay_minutes: 5,
      opt_out_keywords: ['STOP', 'ARRET', 'STOPP', 'UNSUBSCRIBE'],
      credentials: { account_sid: 'AC1' },
    });
    expect(payload.credentials.auth_token).toBeUndefined();
    expect(messageSpy.success).toHaveBeenCalled();
  });

  it('keeps stored credentials when editing without typing new ones', () => {
    call('openEdit', account);
    form().patchValue({ fallback_delay_minutes: 15, agcom_alias_registration_code: 'AGCOM-999' });

    call('save');

    const [id, payload] = apiSpy.updateAccount.mock.calls[0];
    expect(id).toBe('acc-1');
    expect(payload.fallback_delay_minutes).toBe(15);
    expect(payload.agcom_alias_registration_code).toBe('AGCOM-999');
    expect(payload.credentials).toBeUndefined();
  });

  it('does not save an invalid form', () => {
    call('openCreate');

    call('save');

    expect(apiSpy.createAccount).not.toHaveBeenCalled();
  });

  it('tests the connection and reports the result', () => {
    call('test', account);

    expect(apiSpy.testAccountConnection).toHaveBeenCalledWith('acc-1');
    expect(messageSpy.success).toHaveBeenCalledWith('Connected');

    apiSpy.testAccountConnection.mockReturnValue(of({ data: { ok: false, message: 'Bad token' } }));
    call('test', account);
    expect(messageSpy.error).toHaveBeenCalledWith('Bad token');
  });

  it('deletes an account and reloads the list', () => {
    call('remove', account);

    expect(apiSpy.deleteAccount).toHaveBeenCalledWith('acc-1');
    expect(apiSpy.getAccounts).toHaveBeenCalledTimes(2);
  });
});

describe('OmnichannelTemplatesPanelComponent', () => {
  let component: OmnichannelTemplatesPanelComponent;

  const call = (name: string, ...args: unknown[]): void => (component as unknown as Record<string, (...a: unknown[]) => void>)[name](...args);
  const state = (name: string): unknown => (component as unknown as Record<string, () => unknown>)[name]();
  const form = () => (component as unknown as { form: FormGroup }).form;

  beforeEach(async () => {
    await setup();
    const fixture = TestBed.createComponent(OmnichannelTemplatesPanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('filters the list by locale', () => {
    call('setLocaleFilter', 'de-CH');

    expect(apiSpy.getTemplates).toHaveBeenLastCalledWith({ per_page: 100, locale_code: 'de-CH' });
  });

  it('derives the placeholders and the phone preview from the body', () => {
    call('openCreate');
    form().patchValue({ body_text: 'Hello {{1}}, total {{2}}' });
    call('setMapping', 1, 'label', 'Name');

    expect(state('indexes')).toEqual([1, 2]);
    expect(state('preview')).toBe('Hello [Name], total {{2}}');
  });

  it('builds quick reply buttons and saves the template with its placeholder schema', () => {
    call('openCreate');
    form().patchValue({ account_id: 'acc-1', template_code: 'appt_reminder', locale_code: 'fr-CH', body_text: 'RDV {{1}}', header_media_type: 'none' });
    call('setMapping', 1, 'label', 'Date');
    call('addButton');
    const buttons = form().get('interactive_buttons') as FormArray;
    buttons.at(0).patchValue({ id: 'CONFIRM_APPOINTMENT', label: 'Confirmer' });

    call('save');

    const payload = apiSpy.createTemplate.mock.calls[0][0];
    expect(payload.locale_code).toBe('fr-CH');
    expect(payload.body_placeholders_schema).toEqual([{ index: 1, key: 'var_1', label: 'Date', source: '' }]);
    expect(payload.interactive_buttons).toEqual([{ id: 'CONFIRM_APPOINTMENT', type: 'quick_reply', label: 'Confirmer' }]);
  });

  it('loads an existing template into the editor and updates it', () => {
    call('openEdit', template());

    expect(state('indexes')).toEqual([1, 2]);
    expect((form().get('interactive_buttons') as FormArray).length).toBe(1);

    call('save');

    expect(apiSpy.updateTemplate.mock.calls[0][0]).toBe('tpl-1');
  });

  it('removes a button from the builder', () => {
    call('openCreate');
    call('addButton');
    call('addButton');
    call('removeButton', 0);

    expect((form().get('interactive_buttons') as FormArray).length).toBe(1);
  });
});
