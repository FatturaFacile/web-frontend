import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nService, PlgCatalogPlugin, PlgSettings } from '@core';
import { icons } from '../../icons-provider';
import {
  PlgReviewMode,
  PlgReviewResult,
  PluginPermissionReviewModalComponent,
} from './plugin-permission-review-modal.component';
import { catalogPlugin, schemaFixture, translateSpy } from './plugins.testing';

describe('PluginPermissionReviewModalComponent', () => {
  let fixture: ComponentFixture<PluginPermissionReviewModalComponent>;
  let confirmed: PlgReviewResult[];
  let cancelled: number;

  const setup = async (
    plugin: PlgCatalogPlugin | null = catalogPlugin(),
    options: {
      mode?: PlgReviewMode;
      installedVersion?: string | null;
      currentSettings?: PlgSettings;
      busy?: boolean;
      error?: string | null;
    } = {},
  ) => {
    TestBed.configureTestingModule({
      imports: [PluginPermissionReviewModalComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(PluginPermissionReviewModalComponent);
    fixture.componentRef.setInput('plugin', plugin);
    fixture.componentRef.setInput('mode', options.mode ?? 'install');
    fixture.componentRef.setInput('installedVersion', options.installedVersion ?? null);
    fixture.componentRef.setInput('currentSettings', options.currentSettings ?? {});
    fixture.componentRef.setInput('busy', options.busy ?? false);
    fixture.componentRef.setInput('error', options.error ?? null);
    fixture.componentRef.setInput('open', true);
    confirmed = [];
    cancelled = 0;
    fixture.componentInstance.confirmed.subscribe((result) => confirmed.push(result));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    await settle();
  };

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const root = () => fixture.nativeElement as HTMLElement;
  const query = <T extends Element>(selector: string) => root().querySelector<T>(selector);
  const confirmButton = () => query<HTMLButtonElement>('[data-test="confirm"]');

  const tick = async (selector: string) => {
    query<HTMLInputElement>(`${selector} input[type="checkbox"]`)?.click();
    await settle();
  };

  beforeEach(() => TestBed.resetTestingModule());

  it('lists every requested scope with its risk indicator', async () => {
    await setup();

    const scopes = Array.from(root().querySelectorAll('[data-test^="scope-"]'));

    expect(scopes.map((scope) => scope.getAttribute('data-test'))).toEqual([
      'scope-ReadInvoices',
      'scope-ReadBankTransactions',
      'scope-WriteGlEntries',
      'scope-OutboundHttpDomains',
    ]);
    expect(
      scopes.map((scope) => scope.querySelector('[data-risk]')?.getAttribute('data-risk')),
    ).toEqual(['low', 'medium', 'high', 'medium']);
    expect(query('[data-test="scope-WriteGlEntries"]')?.textContent).toContain(
      'PLUGINS.PERM.WriteGlEntries',
    );
    expect(query('[data-test="scope-WriteGlEntries"]')?.textContent).toContain(
      'PLUGINS.PERM_DESC.WriteGlEntries',
    );
  });

  it('shows the exact list of the outbound HTTPS domains', async () => {
    await setup();

    const domains = Array.from(root().querySelectorAll('[data-test="domains"] li')).map((item) =>
      item.textContent?.trim(),
    );

    expect(domains).toEqual(['https://api.example.com', 'https://cdn.example.com']);
    expect(query('[data-test="no-domains"]')).toBeNull();
  });

  it('says so when the plugin cannot call out', async () => {
    await setup(catalogPlugin({ allowed_outbound_domains: [] }));

    expect(query('[data-test="domains"]')).toBeNull();
    expect(query('[data-test="no-domains"]')?.textContent).toContain('PLUGINS.REVIEW.no_domains');
  });

  it('warns about a plugin the marketplace did not verify', async () => {
    await setup(catalogPlugin({ is_verified: false }));

    expect(query('[data-test="unverified"]')).not.toBeNull();

    TestBed.resetTestingModule();
    await setup(catalogPlugin({ is_verified: true }));

    expect(query('[data-test="unverified"]')).toBeNull();
  });

  it('does not let the administrator confirm before the explicit consent', async () => {
    await setup();

    expect(confirmButton()?.disabled).toBe(true);

    confirmButton()?.click();
    await settle();

    expect(confirmed).toEqual([]);

    await tick('[data-test="consent"]');

    expect(confirmButton()?.disabled).toBe(false);
  });

  it('confirms with the consent to exactly the scopes and domains of the plugin', async () => {
    await setup();
    await tick('[data-test="consent"]');

    confirmButton()?.click();
    await settle();

    expect(confirmed).toEqual([
      {
        consent: {
          accepted_permissions: [
            'ReadInvoices',
            'ReadBankTransactions',
            'WriteGlEntries',
            'OutboundHttpDomains',
          ],
          accepted_domains: ['api.example.com', 'cdn.example.com'],
        },
        settings: {},
        acceptBreaking: false,
      },
    ]);
  });

  it('withdraws the consent every time the dialog is opened again', async () => {
    await setup();
    await tick('[data-test="consent"]');
    expect(confirmButton()?.disabled).toBe(false);

    fixture.componentRef.setInput('open', false);
    await settle();
    fixture.componentRef.setInput('open', true);
    await settle();

    expect(confirmButton()?.disabled).toBe(true);
  });

  it('cancels without confirming', async () => {
    await setup();

    query<HTMLButtonElement>('[data-test="cancel"]')?.click();
    await settle();

    expect(cancelled).toBe(1);
    expect(confirmed).toEqual([]);
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('keeps the button off while the request runs and shows the refusal of the API', async () => {
    await setup(catalogPlugin(), { busy: true, error: 'Package signature is not valid.' });
    await tick('[data-test="consent"]');

    expect(confirmButton()?.disabled).toBe(true);
    expect(query('[data-test="error"]')?.textContent).toContain('Package signature is not valid.');
  });

  it('asks for the acceptance of a breaking change when the upgrade changes the major version', async () => {
    await setup(catalogPlugin({ version: '2.0.0' }), {
      mode: 'upgrade',
      installedVersion: '1.4.0',
    });

    expect(query('[data-test="breaking"]')).not.toBeNull();

    await tick('[data-test="consent"]');
    expect(confirmButton()?.disabled).toBe(true);

    await tick('[data-test="accept-breaking"]');
    expect(confirmButton()?.disabled).toBe(false);

    confirmButton()?.click();
    await settle();

    expect(confirmed[0].acceptBreaking).toBe(true);
  });

  it('needs no acceptance for a minor upgrade and uses the upgrade wording', async () => {
    await setup(catalogPlugin({ version: '1.5.0' }), {
      mode: 'upgrade',
      installedVersion: '1.4.0',
    });

    expect(query('[data-test="breaking"]')).toBeNull();
    expect(confirmButton()?.textContent).toContain('PLUGINS.REVIEW.confirm_upgrade');

    await tick('[data-test="consent"]');
    confirmButton()?.click();
    await settle();

    expect(confirmed[0].acceptBreaking).toBe(false);
  });

  it('collects the initial settings and holds the confirmation until they are valid', async () => {
    await setup(catalogPlugin({ config_schema: schemaFixture() }));
    await tick('[data-test="consent"]');

    expect(query('app-plugin-dynamic-config')).not.toBeNull();
    expect(confirmButton()?.disabled).toBe(true);

    for (const [field, value] of [
      ['token', 'long-enough-secret'],
      ['account', '1234'],
    ]) {
      const input = query<HTMLInputElement>(`[data-test="field-${field}"] input`);
      if (input) {
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      await settle();
    }

    expect(confirmButton()?.disabled).toBe(false);

    confirmButton()?.click();
    await settle();

    expect(confirmed[0].settings).toEqual({
      token: 'long-enough-secret',
      account: '1234',
      mode: 'basic',
      retries: 3,
      notify: true,
    });
  });

  it('starts an upgrade from the stored settings, with the secrets masked', async () => {
    await setup(catalogPlugin({ version: '1.1.0', config_schema: schemaFixture() }), {
      mode: 'upgrade',
      installedVersion: '1.0.0',
      currentSettings: { token: '********', account: '1234' },
    });
    await tick('[data-test="consent"]');

    expect(confirmButton()?.disabled).toBe(false);

    confirmButton()?.click();
    await settle();

    expect(confirmed[0].settings).toMatchObject({ token: '********', account: '1234' });
  });

  it('shows nothing to confirm without a plugin', async () => {
    await setup(null);

    expect(query('[data-test="review"]')).toBeNull();
    expect(confirmButton()?.disabled).toBe(true);
  });
});
