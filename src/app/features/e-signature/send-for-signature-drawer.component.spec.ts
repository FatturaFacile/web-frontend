import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ElectronicSignatureApiService,
  EsigAuthMethod,
  EsigEnvelopePayload,
  EsigJurisdiction,
  EsigLevel,
  EsigLookups,
  EsigProvider,
  EsigProviderConfig,
  EsigRoutingMode,
} from '@core';
import { I18nService } from '@core/i18n/i18n.service';
import { SendForSignatureDrawerComponent } from './send-for-signature-drawer.component';

/** The members of the drawer the spec drives (they are protected or private in the class). */
interface DrawerHandles {
  start(): Promise<void>;
  setLevel(level: EsigLevel): void;
  setJurisdiction(jurisdiction: EsigJurisdiction): void;
  setConfig(id: string | null): void;
  submit(send: boolean): Promise<void>;
  jurisdictions: readonly EsigJurisdiction[];
  eligible(): EsigProviderConfig[];
  provider(): EsigProvider;
  authMethods(): EsigAuthMethod[];
  sequentialOnly(): boolean;
  routing(): EsigRoutingMode;
  jurisdiction(): EsigJurisdiction;
  authHint(method: EsigAuthMethod): string | null;
  recipients(): { auth_method: EsigAuthMethod }[];
}

const config = (
  id: string,
  provider: EsigProvider,
  jurisdiction: EsigProviderConfig['jurisdiction'],
  isDefault = false,
): EsigProviderConfig =>
  ({
    id,
    provider,
    jurisdiction,
    name: id,
    is_sandbox: true,
    is_default: isDefault,
  }) as EsigProviderConfig;

const LOOKUPS = {
  levels: ['FES', 'FEA', 'FEQ'],
  jurisdictions: ['eIDAS', 'ZertES', 'DUAL'],
  providers: ['native', 'swisscom', 'infocert', 'namirial', 'skribble', 'deepsign', 'aruba'],
  capabilities: {
    native: { eIDAS: ['FES', 'FEA'], ZertES: ['FES', 'FEA'] },
    swisscom: { eIDAS: [], ZertES: ['FES', 'FEA', 'FEQ'] },
    skribble: { eIDAS: ['FES', 'FEA', 'FEQ'], ZertES: ['FES', 'FEA', 'FEQ'] },
    aruba: { eIDAS: ['FES', 'FEA', 'FEQ'], ZertES: [] },
  },
  sequential_only_providers: ['skribble', 'deepsign', 'aruba'],
  auth_methods: [
    'email_link',
    'sms_otp',
    'mobile_app',
    'swiss_id',
    'video_id',
    'graphometric_tablet',
  ],
  templates: [],
  defaults: { expiration_days: 14, reminder_days: [3, 1], max_recipients: 20 },
  provider_configs: [
    config('native', 'native', 'BOTH', true),
    config('swisscom', 'swisscom', 'CH'),
    config('skribble', 'skribble', 'BOTH'),
    config('aruba', 'aruba', 'EU'),
  ],
} as unknown as EsigLookups;

describe('SendForSignatureDrawerComponent provider and jurisdiction filtering', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let drawer: DrawerHandles;

  async function open(signableType = 'quote'): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        { provide: ElectronicSignatureApiService, useValue: api },
        { provide: NzMessageService, useValue: { success: vi.fn() } },
        {
          provide: I18nService,
          useValue: {
            translate: (key: string) => key,
            instant: (key: string) => key,
            currentLanguage: () => 'en',
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(SendForSignatureDrawerComponent);
    fixture.componentRef.setInput('signableType', signableType);
    fixture.componentRef.setInput('signableId', 'doc-1');
    // The drawer stays closed (no overlay): the spec starts the wizard itself.
    drawer = fixture.componentInstance as unknown as DrawerHandles;
    await drawer.start();
  }

  beforeEach(() => {
    api = {
      getLookups: vi.fn(() => of({ data: LOOKUPS })),
      getPolicy: vi.fn(() => of({ data: { minimum_level: 'FES', template: null } })),
      createEnvelope: vi.fn(() => of({ data: {} })),
    };
  });

  it('offers the dual CH-IT jurisdiction next to eIDAS and ZertES', async () => {
    await open();

    expect(drawer.jurisdictions).toEqual(['eIDAS', 'ZertES', 'DUAL']);
  });

  it('keeps the single jurisdictions on the configurations that cover them', async () => {
    await open();
    drawer.setLevel('FEQ');

    drawer.setJurisdiction('ZertES');
    expect(drawer.eligible().map((c) => c.id)).toEqual(['swisscom', 'skribble']);

    drawer.setJurisdiction('eIDAS');
    expect(drawer.eligible().map((c) => c.id)).toEqual(['skribble', 'aruba']);
  });

  it('narrows a dual envelope to the providers that cover both laws at the tier', async () => {
    await open();
    drawer.setJurisdiction('DUAL');

    expect(drawer.eligible().map((c) => c.id)).toEqual(['native', 'skribble']);

    drawer.setLevel('FEQ');
    expect(drawer.eligible().map((c) => c.id)).toEqual(['skribble']);
    expect(drawer.provider()).toBe('skribble');
  });

  it('drops a chosen provider that cannot serve the new jurisdiction', async () => {
    await open();
    drawer.setJurisdiction('ZertES');
    drawer.setConfig('swisscom');
    expect(drawer.provider()).toBe('swisscom');

    drawer.setJurisdiction('DUAL');

    expect(drawer.provider()).not.toBe('swisscom');
    expect(drawer.eligible().map((c) => c.id)).not.toContain('swisscom');
  });

  it('forces sequential routing and offers video identification for a hash-signing provider', async () => {
    await open();
    drawer.setJurisdiction('DUAL');
    drawer.setLevel('FEQ');

    expect(drawer.sequentialOnly()).toBe(true);
    expect(drawer.routing()).toBe('sequential');
    expect(drawer.authMethods()).toContain('video_id');
    expect(drawer.authMethods()).not.toContain('graphometric_tablet');
  });

  it('offers the in-person tablet only with the native engine and explains it', async () => {
    await open();

    expect(drawer.provider()).toBe('native');
    expect(drawer.authMethods()).toContain('graphometric_tablet');
    expect(drawer.authHint('graphometric_tablet')).toBe('signatures.authHint.graphometric_tablet');
    expect(drawer.authHint('video_id')).toBe('signatures.authHint.video_id');
    expect(drawer.authHint('sms_otp')).toBeNull();
  });

  it('moves a recipient to a valid identity check when the provider changes', async () => {
    await open();
    drawer.setLevel('FEA');
    drawer.setJurisdiction('DUAL');
    drawer.setConfig('skribble');

    expect(drawer.recipients().every((r) => drawer.authMethods().includes(r.auth_method))).toBe(
      true,
    );
  });

  it('asks the policy for a GDPR consent like for any other signable type', async () => {
    await open('gdpr_consent');

    expect(api['getPolicy']).toHaveBeenCalledWith('gdpr_consent', null);
  });

  it('sends the dual jurisdiction and the chosen configuration to the API', async () => {
    await open();
    drawer.setJurisdiction('DUAL');
    drawer.setConfig('skribble');

    await drawer.submit(false);

    const payload = api['createEnvelope'].mock.calls[0][0] as EsigEnvelopePayload;
    expect(payload.jurisdiction).toBe('DUAL');
    expect(payload.provider_config_id).toBe('skribble');
    expect(payload.signable_type).toBe('quote');
    expect(payload.send).toBe(false);
  });
});
