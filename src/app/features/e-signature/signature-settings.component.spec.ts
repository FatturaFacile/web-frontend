import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ESIG_JURISDICTIONS,
  ESIG_PROVIDERS,
  ElectronicSignatureApiService,
  EsigConnectionTest,
  EsigJurisdiction,
  EsigLookups,
  EsigProvider,
  EsigProviderConfig,
  EsigTemplate,
  TranslateService,
} from '@core';
import { ProviderFormValue, TemplateFormValue } from './e-signature.util';
import { SignatureSettingsComponent } from './signature-settings.component';
import { SignatureSettingsStore } from './signature-settings.store';

interface SettingsComponentHandles {
  store: InstanceType<typeof SignatureSettingsStore>;
  providerTypes: () => readonly EsigProvider[];
  jurisdictions: () => readonly EsigJurisdiction[];
  credentialFields: () => { key: string; secret: boolean; multiline?: boolean }[];
  providerValid: () => boolean;
  templateValid: () => boolean;
  editingHasCertificate: () => boolean;
  reminderTags: () => string[];
  providerOpen: { (): boolean; set(v: boolean): void };
  templateOpen: { (): boolean; set(v: boolean): void };
  editingProviderId: () => string | null;
  editingTemplateId: () => string | null;
  providerForm: () => ProviderFormValue;
  templateForm: () => TemplateFormValue;
  formError: { (): string | null; set(v: string | null): void };
  actionError: { (): string | null; set(v: string | null): void };
  rulesOf(type: string): { min_amount: number; level: string }[];
  isConfigured(key: string): boolean;
  openProvider(config: EsigProviderConfig | null): void;
  openTemplate(template: EsigTemplate | null): void;
  patchProvider(changes: Partial<ProviderFormValue>): void;
  patchCredential(key: string, value: string): void;
  patchTemplate(changes: Partial<TemplateFormValue>): void;
  setReminders(tags: string[]): void;
  onCertificate(event: Event): void;
  saveProvider(): Promise<void>;
  saveTemplate(): Promise<void>;
  removeProvider(config: EsigProviderConfig): Promise<void>;
  removeTemplate(template: EsigTemplate): Promise<void>;
  test(config: EsigProviderConfig): Promise<void>;
}

interface MockApi {
  getLookups: ReturnType<typeof vi.fn>;
  listProviders: ReturnType<typeof vi.fn>;
  listTemplates: ReturnType<typeof vi.fn>;
  createProvider: ReturnType<typeof vi.fn>;
  updateProvider: ReturnType<typeof vi.fn>;
  deleteProvider: ReturnType<typeof vi.fn>;
  testProvider: ReturnType<typeof vi.fn>;
  createTemplate: ReturnType<typeof vi.fn>;
  updateTemplate: ReturnType<typeof vi.fn>;
  deleteTemplate: ReturnType<typeof vi.fn>;
}

interface MockToast {
  success: ReturnType<typeof vi.fn>;
  warning: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
}

const PROVIDER_NATIVE: EsigProviderConfig = {
  id: 'prov-1',
  provider: 'native',
  jurisdiction: 'BOTH',
  name: 'Built-in Sandbox',
  is_sandbox: true,
  is_active: true,
  is_default: true,
  has_certificate: true,
  configured_credentials: [],
  settings: { base_url: 'https://native.local' },
  last_tested_at: '2026-12-01T10:00:00Z',
  last_test_status: 'ok',
  last_test_message: 'connected',
  created_at: '2026-11-01T10:00:00Z',
};

const PROVIDER_SWISSCOM: EsigProviderConfig = {
  id: 'prov-2',
  provider: 'swisscom',
  jurisdiction: 'CH',
  name: 'Swisscom Prod',
  is_sandbox: false,
  is_active: false,
  is_default: false,
  has_certificate: false,
  configured_credentials: ['claimed_identity', 'client_certificate'],
  settings: null,
  last_tested_at: '2026-12-02T10:00:00Z',
  last_test_status: 'failed',
  last_test_message: 'auth_failed',
  created_at: '2026-11-02T10:00:00Z',
};

const PROVIDER_UNTESTED: EsigProviderConfig = {
  ...PROVIDER_SWISSCOM,
  id: 'prov-3',
  provider: 'namirial',
  name: 'Namirial EU',
  jurisdiction: 'EU',
  is_active: true,
  last_tested_at: null,
  last_test_status: null,
  last_test_message: null,
};

const TEMPLATE_ACTIVE: EsigTemplate = {
  id: 'tpl-1',
  name: 'High-value PO',
  document_type: 'purchase_order',
  required_level: 'FEA',
  jurisdiction: 'eIDAS',
  provider_config_id: 'prov-1',
  routing_mode: 'sequential',
  expiration_days: 30,
  reminder_days: [7, 3, 1],
  min_amount: '5000.00',
  amount_currency: 'EUR',
  is_active: true,
};

const TEMPLATE_INACTIVE: EsigTemplate = {
  id: 'tpl-2',
  name: 'Simple Quote',
  document_type: 'quote',
  required_level: 'FES',
  jurisdiction: 'ZertES',
  provider_config_id: null,
  routing_mode: 'parallel',
  expiration_days: 14,
  reminder_days: [3, 1],
  min_amount: null,
  amount_currency: null,
  is_active: false,
};

const LOOKUPS: EsigLookups = {
  levels: ['FES', 'FEA', 'FEQ'],
  jurisdictions: ['eIDAS', 'ZertES', 'DUAL'],
  provider_jurisdictions: ['CH', 'EU', 'BOTH'],
  providers: ['native', 'swisscom', 'namirial'],
  capabilities: {},
  sequential_only_providers: ['skribble'],
  signable_types: ['quote', 'purchase_order'],
  roles: ['SIGNER', 'CC_RECIPIENT'],
  recipient_statuses: ['pending', 'signed'],
  auth_methods: ['email_link', 'sms_otp'],
  routing_modes: ['sequential', 'parallel'],
  statuses: ['draft', 'pending', 'completed'],
  policies: {
    quote: [{ min_amount: 0, level: 'FES' }],
    purchase_order: [
      { min_amount: 0, level: 'FES' },
      { min_amount: 5000, level: 'FEA' },
    ],
  },
  defaults: { expiration_days: 14, reminder_days: [3, 1], max_recipients: 20 },
  provider_configs: [PROVIDER_NATIVE, PROVIDER_SWISSCOM],
  templates: [TEMPLATE_ACTIVE, TEMPLATE_INACTIVE],
};

function problemError(code: string, status = 422): HttpErrorResponse {
  return new HttpErrorResponse({
    status,
    error: { code, errors: {} },
  });
}

describe('SignatureSettingsComponent', () => {
  let api: MockApi;
  let toast: MockToast;

  async function render(): Promise<{
    fixture: ComponentFixture<SignatureSettingsComponent>;
    cmp: SettingsComponentHandles;
    root: HTMLElement;
  }> {
    TestBed.configureTestingModule({
      providers: [
        { provide: ElectronicSignatureApiService, useValue: api },
        { provide: NzMessageService, useValue: toast },
        {
          provide: TranslateService,
          useValue: {
            translate: (key: string) => key,
            instant: (key: string) => key,
            currentLanguage: () => 'en',
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SignatureSettingsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const cmp = fixture.componentInstance as unknown as SettingsComponentHandles;
    const root = fixture.nativeElement as HTMLElement;
    return { fixture, cmp, root };
  }

  beforeEach(() => {
    api = {
      getLookups: vi.fn(() => of({ data: LOOKUPS })),
      listProviders: vi.fn(() => of({ data: [PROVIDER_NATIVE, PROVIDER_SWISSCOM, PROVIDER_UNTESTED] })),
      listTemplates: vi.fn(() => of({ data: [TEMPLATE_ACTIVE, TEMPLATE_INACTIVE] })),
      createProvider: vi.fn(() => of({ data: PROVIDER_NATIVE })),
      updateProvider: vi.fn(() => of({ data: PROVIDER_NATIVE })),
      deleteProvider: vi.fn(() => of({ data: null })),
      testProvider: vi.fn(() =>
        of({
          data: {
            ok: true,
            code: 'ok',
            detail: null,
            config: { ...PROVIDER_NATIVE, last_test_status: 'ok' },
          } satisfies EsigConnectionTest,
        }),
      ),
      createTemplate: vi.fn(() => of({ data: TEMPLATE_ACTIVE })),
      updateTemplate: vi.fn(() => of({ data: TEMPLATE_ACTIVE })),
      deleteTemplate: vi.fn(() => of({ data: null })),
    };
    toast = {
      success: vi.fn(),
      warning: vi.fn(),
      error: vi.fn(),
    };
  });

  it('initializes store on mount and renders providers, base rules, and templates', async () => {
    const { fixture, root, cmp } = await render();
    const text = root.textContent ?? '';

    expect(api.getLookups).toHaveBeenCalledOnce();
    expect(api.listProviders).toHaveBeenCalledOnce();
    expect(api.listTemplates).toHaveBeenCalledOnce();
    expect(text).toContain('Built-in Sandbox');
    expect(text).toContain('Swisscom Prod');
    expect(text).toContain('Namirial EU');

    const tabs = root.querySelectorAll<HTMLElement>('.ant-tabs-tab');
    tabs[1]?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const rulesText = root.textContent ?? '';
    expect(rulesText).toContain('High-value PO');
    expect(rulesText).toContain('Simple Quote');
    expect(rulesText).toContain('5000');
    expect(cmp.rulesOf('purchase_order')).toHaveLength(2);
    expect(cmp.rulesOf('unknown_type')).toEqual([]);
  });

  it('displays store error alert when initialization fails and falls back to static lookups', async () => {
    api.getLookups.mockReturnValue(throwError(() => problemError('forbidden', 403)));
    const { root, cmp } = await render();

    expect(cmp.store.error()).toBe('signatures.error.forbidden');
    expect(root.textContent).toContain('signatures.error.forbidden');
    expect(cmp.providerTypes()).toEqual(ESIG_PROVIDERS);
    expect(cmp.jurisdictions()).toEqual(ESIG_JURISDICTIONS);
  });

  it('filters lookups providers and jurisdictions to known entries and falls back when none match', async () => {
    api.getLookups.mockReturnValue(
      of({
        data: {
          ...LOOKUPS,
          providers: ['native', 'unknown_provider' as EsigProvider],
          jurisdictions: ['eIDAS', 'UNKNOWN' as EsigJurisdiction],
        },
      }),
    );
    const { cmp } = await render();
    expect(cmp.providerTypes()).toEqual(['native']);
    expect(cmp.jurisdictions()).toEqual(['eIDAS']);

    TestBed.resetTestingModule();
    api.getLookups.mockReturnValue(
      of({
        data: {
          ...LOOKUPS,
          providers: ['unknown_only' as EsigProvider],
          jurisdictions: ['UNKNOWN' as EsigJurisdiction],
        },
      }),
    );
    const fallback = await render();
    expect(fallback.cmp.providerTypes()).toEqual(ESIG_PROVIDERS);
    expect(fallback.cmp.jurisdictions()).toEqual(ESIG_JURISDICTIONS);
  });

  it('shows empty state when there are no providers', async () => {
    api.listProviders.mockReturnValue(of({ data: [] }));
    const { root } = await render();

    expect(root.querySelector('nz-empty')).not.toBeNull();
  });

  it('opens provider modal for creation and editing with credential & certificate state', async () => {
    const { fixture, cmp } = await render();

    cmp.openProvider(null);
    fixture.detectChanges();
    expect(cmp.providerOpen()).toBe(true);
    expect(cmp.editingProviderId()).toBeNull();
    expect(cmp.editingHasCertificate()).toBe(false);
    expect(cmp.isConfigured('claimed_identity')).toBe(false);
    expect(cmp.credentialFields()).toEqual([]);

    cmp.openProvider(PROVIDER_NATIVE);
    fixture.detectChanges();
    expect(cmp.editingProviderId()).toBe('prov-1');
    expect(cmp.editingHasCertificate()).toBe(true);
    expect(cmp.providerForm().name).toBe('Built-in Sandbox');
    expect(cmp.providerForm().base_url).toBe('https://native.local');

    cmp.openProvider(PROVIDER_SWISSCOM);
    fixture.detectChanges();
    expect(cmp.editingProviderId()).toBe('prov-2');
    expect(cmp.editingHasCertificate()).toBe(false);
    expect(cmp.isConfigured('claimed_identity')).toBe(true);
    expect(cmp.isConfigured('webhook_secret')).toBe(false);
    expect(cmp.credentialFields().length).toBeGreaterThan(0);

    cmp.patchProvider({ provider: 'unknown_provider' as EsigProvider });
    expect(cmp.credentialFields()).toEqual([]);
  });

  it('validates provider form including name and certificate password rules', async () => {
    const { cmp } = await render();
    cmp.openProvider(null);

    expect(cmp.providerValid()).toBe(false);

    cmp.patchProvider({ name: '   ' });
    expect(cmp.providerValid()).toBe(false);

    cmp.patchProvider({ name: 'My Provider' });
    expect(cmp.providerValid()).toBe(true);

    const p12 = new File(['cert-bytes'], 'cert.p12', { type: 'application/x-pkcs12' });
    const mockInput = { files: { item: (idx: number) => (idx === 0 ? p12 : null) } };
    cmp.onCertificate({ target: mockInput } as unknown as Event);

    expect(cmp.providerForm().certificate).toBe(p12);
    expect(cmp.providerForm().certificate_password).toBe('');
    expect(cmp.providerValid()).toBe(false);

    cmp.patchProvider({ certificate_password: 'secret' });
    expect(cmp.providerValid()).toBe(true);

    const emptyInput = { files: null };
    cmp.onCertificate({ target: emptyInput } as unknown as Event);
    expect(cmp.providerForm().certificate).toBeNull();
    expect(cmp.providerValid()).toBe(true);
  });

  it('patches provider credentials and saves new or existing provider on success', async () => {
    const { cmp } = await render();

    cmp.openProvider(null);
    cmp.patchProvider({ provider: 'namirial', name: 'Namirial New', base_url: 'https://api.namirial.test' });
    cmp.patchCredential('api_key', 'key-123');
    await cmp.saveProvider();

    expect(api.createProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: 'namirial',
        name: 'Namirial New',
        credentials: { api_key: 'key-123' },
        settings: { base_url: 'https://api.namirial.test' },
      }),
    );
    expect(cmp.providerOpen()).toBe(false);
    expect(cmp.formError()).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('signatures.message.saved');

    cmp.openProvider(PROVIDER_SWISSCOM);
    cmp.patchProvider({ name: 'Swisscom Updated' });
    await cmp.saveProvider();

    expect(api.updateProvider).toHaveBeenCalledWith(
      'prov-2',
      expect.objectContaining({ name: 'Swisscom Updated' }),
    );
    expect(cmp.providerOpen()).toBe(false);
  });

  it('keeps provider modal open and shows formError when saving provider fails', async () => {
    api.createProvider.mockReturnValue(throwError(() => problemError('invalid_credentials')));
    const { cmp } = await render();

    cmp.openProvider(null);
    cmp.patchProvider({ name: 'Broken Provider' });
    await cmp.saveProvider();

    expect(cmp.providerOpen()).toBe(true);
    expect(cmp.formError()).toBe('signatures.error.invalid_credentials');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('opens template modal, validates fields, filters reminders, and saves on success or failure', async () => {
    const { cmp } = await render();

    cmp.openTemplate(null);
    expect(cmp.templateOpen()).toBe(true);
    expect(cmp.editingTemplateId()).toBeNull();
    expect(cmp.templateValid()).toBe(false);

    cmp.patchTemplate({ name: 'New Rule' });
    expect(cmp.templateValid()).toBe(true);

    cmp.patchTemplate({ expiration_days: 0 });
    expect(cmp.templateValid()).toBe(false);
    cmp.patchTemplate({ expiration_days: 91 });
    expect(cmp.templateValid()).toBe(false);
    cmp.patchTemplate({ expiration_days: 30, min_amount: -5 });
    expect(cmp.templateValid()).toBe(false);
    cmp.patchTemplate({ min_amount: 1000 });
    expect(cmp.templateValid()).toBe(true);

    cmp.setReminders(['0', '1', '2.5', '15', '60', '61', 'abc', '7', '10', '20']);
    expect(cmp.templateForm().reminder_days).toEqual([1, 15, 60, 7, 10]);
    expect(cmp.reminderTags()).toEqual(['1', '15', '60', '7', '10']);

    await cmp.saveTemplate();
    expect(api.createTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'New Rule',
        expiration_days: 30,
        min_amount: '1000.00',
      }),
    );
    expect(cmp.templateOpen()).toBe(false);
    expect(toast.success).toHaveBeenCalledWith('signatures.message.saved');

    api.updateTemplate.mockReturnValue(throwError(() => problemError('conflict')));
    cmp.openTemplate(TEMPLATE_ACTIVE);
    expect(cmp.editingTemplateId()).toBe('tpl-1');
    await cmp.saveTemplate();

    expect(api.updateTemplate).toHaveBeenCalledWith('tpl-1', expect.any(Object));
    expect(cmp.templateOpen()).toBe(true);
    expect(cmp.formError()).toBe('signatures.error.conflict');
  });

  it('removes providers and templates and handles deletion failures', async () => {
    const { fixture, cmp, root } = await render();

    await cmp.removeProvider(PROVIDER_NATIVE);
    expect(api.deleteProvider).toHaveBeenCalledWith('prov-1');
    expect(cmp.actionError()).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('signatures.message.deleted');

    await cmp.removeTemplate(TEMPLATE_ACTIVE);
    expect(api.deleteTemplate).toHaveBeenCalledWith('tpl-1');
    expect(toast.success).toHaveBeenCalledTimes(2);

    api.deleteProvider.mockReturnValue(throwError(() => problemError('in_use')));
    await cmp.removeProvider(PROVIDER_SWISSCOM);
    fixture.detectChanges();
    expect(cmp.actionError()).toBe('signatures.error.in_use');
    expect(root.textContent).toContain('signatures.error.in_use');

    api.deleteTemplate.mockReturnValue(throwError(() => problemError('not_found', 404)));
    await cmp.removeTemplate(TEMPLATE_INACTIVE);
    expect(cmp.actionError()).toBe('signatures.error.not_found');
  });

  it('tests provider connection and handles ok, failed test, and API error outcomes', async () => {
    const { cmp } = await render();

    await cmp.test(PROVIDER_NATIVE);
    expect(api.testProvider).toHaveBeenCalledWith('prov-1');
    expect(cmp.actionError()).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('signatures.message.testOk');

    api.testProvider.mockReturnValue(
      of({
        data: {
          ok: false,
          code: 'auth_failed',
          detail: 'Bad token',
          config: { ...PROVIDER_SWISSCOM, last_test_status: 'failed' },
        } satisfies EsigConnectionTest,
      }),
    );
    await cmp.test(PROVIDER_SWISSCOM);
    expect(cmp.actionError()).toBeNull();
    expect(toast.warning).toHaveBeenCalledWith('signatures.message.testFailed');

    api.testProvider.mockReturnValue(throwError(() => problemError('timeout', 504)));
    await cmp.test(PROVIDER_UNTESTED);
    expect(cmp.actionError()).toBe('signatures.error.timeout');
  });
});
