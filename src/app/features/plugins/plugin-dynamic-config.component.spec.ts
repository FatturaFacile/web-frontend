import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PlgConfigSchema, PlgSettings } from '@core';
import { icons } from '../../icons-provider';
import { PlgConfigState, PluginDynamicConfigComponent } from './plugin-dynamic-config.component';
import { PLUGIN_PREFIX, schemaFixture, translateSpy } from './plugins.testing';

describe('PluginDynamicConfigComponent', () => {
  let fixture: ComponentFixture<PluginDynamicConfigComponent>;
  let states: PlgConfigState[];
  let submitted: PlgSettings[];

  const setup = async (
    schema: PlgConfigSchema | null = schemaFixture(),
    initial: PlgSettings = {},
    texts: Record<string, string> = {},
  ) => {
    TestBed.configureTestingModule({
      imports: [PluginDynamicConfigComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: I18nService, useValue: translateSpy(texts) },
      ],
    });
    fixture = TestBed.createComponent(PluginDynamicConfigComponent);
    fixture.componentRef.setInput('schema', schema);
    fixture.componentRef.setInput('i18nPrefix', PLUGIN_PREFIX);
    fixture.componentRef.setInput('initial', initial);
    states = [];
    submitted = [];
    fixture.componentInstance.stateChange.subscribe((state) => states.push(state));
    fixture.componentInstance.submitted.subscribe((payload) => submitted.push(payload));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const root = () => fixture.nativeElement as HTMLElement;
  const query = <T extends Element>(selector: string) => root().querySelector<T>(selector);
  const text = (selector: string) =>
    query(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  const type = async (field: string, value: string) => {
    const input = query<HTMLInputElement>(`[data-test="field-${field}"] input`);
    if (!input) {
      throw new Error(`no input for ${field}`);
    }
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const submit = async () => {
    query<HTMLButtonElement>('[data-test="save"]')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => TestBed.resetTestingModule());

  it('generates one NG-ZORRO control per property of the schema', async () => {
    await setup();

    expect(root().querySelectorAll('nz-form-item')).toHaveLength(7);
    expect(query('[data-test="field-token"] input[type="password"]')).not.toBeNull();
    expect(query('[data-test="field-account"] input[nz-input]')).not.toBeNull();
    expect(query('[data-test="field-mail"] input[type="email"]')).not.toBeNull();
    expect(query('[data-test="field-retries"] nz-input-number')).not.toBeNull();
    expect(query('[data-test="field-notify"] nz-switch')).not.toBeNull();
    expect(query('[data-test="field-mode"] nz-select')).not.toBeNull();
  });

  it('labels the fields with the localization keys of the plugin and falls back to the key', async () => {
    await setup(schemaFixture(), {}, { [`${PLUGIN_PREFIX}field_token`]: 'Access token' });

    expect(text('[data-test="field-token"] nz-form-label')).toBe('Access token');
    expect(text('[data-test="field-account"] nz-form-label')).toBe('field_account');
    expect(text('[data-test="field-account"]')).toContain('field_account_help');
  });

  it('marks the required fields', async () => {
    await setup();

    expect(query('[data-test="field-token"] label.ant-form-item-required')).not.toBeNull();
    expect(query('[data-test="field-account"] label.ant-form-item-required')).not.toBeNull();
    expect(query('[data-test="field-mail"] label.ant-form-item-required')).toBeNull();
  });

  it('starts from the defaults of the schema and reports the form as invalid until the required fields are filled', async () => {
    await setup();

    expect(states.at(-1)).toEqual({
      payload: { mode: 'basic', retries: 3, notify: true },
      valid: false,
    });
  });

  it('starts from the stored values and shows a stored secret as kept', async () => {
    await setup(schemaFixture(), { token: '********', account: '1234', mode: 'advanced' });

    expect(states.at(-1)).toEqual({
      payload: { token: '********', account: '1234', mode: 'advanced', retries: 3, notify: true },
      valid: true,
    });
    expect(query('[data-test="secret-kept"]')).not.toBeNull();
  });

  it('validates on the client and reports every change to the host', async () => {
    await setup();

    await type('account', '12');
    expect(text('[data-test="field-account"]')).toContain('PLUGINS.CONFIG.err_pattern');
    expect(states.at(-1)?.valid).toBe(false);

    await type('token', 'long-enough-secret');
    await type('account', '1234');

    expect(text('[data-test="field-account"]')).not.toContain('PLUGINS.CONFIG.err_pattern');
    expect(states.at(-1)).toEqual({
      payload: {
        token: 'long-enough-secret',
        account: '1234',
        mode: 'basic',
        retries: 3,
        notify: true,
      },
      valid: true,
    });
  });

  it('shows the errors of every field on a refused submit and sends nothing', async () => {
    await setup();

    await submit();

    expect(submitted).toEqual([]);
    expect(text('[data-test="field-token"]')).toContain('PLUGINS.CONFIG.err_required');
    expect(text('[data-test="field-account"]')).toContain('PLUGINS.CONFIG.err_required');
  });

  it('submits the payload of a valid form with the secret as typed', async () => {
    await setup();
    await type('token', 'long-enough-secret');
    await type('account', '1234');

    await submit();

    expect(submitted).toEqual([
      { token: 'long-enough-secret', account: '1234', mode: 'basic', retries: 3, notify: true },
    ]);
  });

  it('can hide its own button when the host confirms elsewhere', async () => {
    await setup();
    fixture.componentRef.setInput('showSubmit', false);
    fixture.detectChanges();

    expect(query('[data-test="save"]')).toBeNull();
  });

  it('tells a plugin without settings', async () => {
    await setup(null);

    expect(root().querySelectorAll('nz-form-item')).toHaveLength(0);
    expect(text('[data-test="no-settings"]')).toBe('PLUGINS.CONFIG.no_settings');
    expect(query('[data-test="save"]')).toBeNull();
  });

  it('restarts from the new schema and values when the host changes them', async () => {
    await setup();
    const spy = vi.fn();
    fixture.componentInstance.stateChange.subscribe(spy);

    fixture.componentRef.setInput('initial', { token: '********', account: '9999' });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(spy).toHaveBeenCalled();
    expect(states.at(-1)?.payload).toMatchObject({ account: '9999', token: '********' });
  });
});
