import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { PlgField } from './plugins.util';
import {
  attempt,
  categoryKey,
  circuitHelpKey,
  circuitKey,
  consentOf,
  errorText,
  extensionKey,
  failureOf,
  fieldError,
  fieldKindOf,
  firstLine,
  healthColor,
  highestRisk,
  hookKey,
  initialSettings,
  isMajorChange,
  permissionHelpKey,
  permissionKey,
  PLUGIN_SECRET_MASK,
  pluginText,
  riskColor,
  settingFields,
  settingsErrors,
  settingsPayload,
  slotKey,
} from './plugins.util';
import { catalogPlugin, schemaFixture } from './plugins.testing';

const refusal = (code: string, detail: string, context: Record<string, unknown> = {}) =>
  new HttpErrorResponse({ status: 422, error: { code, detail, context } });

const field = (name: string): PlgField => {
  const found = settingFields(schemaFixture()).find((candidate) => candidate.name === name);
  if (!found) {
    throw new Error(`no field ${name}`);
  }
  return found;
};

describe('plugin dictionary keys', () => {
  it('builds the keys of the dictionary families', () => {
    expect(permissionKey('ReadInvoices')).toBe('PLUGINS.PERM.ReadInvoices');
    expect(permissionHelpKey('ReadInvoices')).toBe('PLUGINS.PERM_DESC.ReadInvoices');
    expect(categoryKey('banking')).toBe('PLUGINS.CATEGORY.banking');
    expect(hookKey('invoice.issued')).toBe('PLUGINS.HOOK.invoice_issued');
    expect(slotKey('dashboard.widgets')).toBe('PLUGINS.SLOT_NAME.dashboard_widgets');
    expect(extensionKey('bank_connector')).toBe('PLUGINS.EXT.bank_connector');
    expect(circuitKey('HALF_OPEN')).toBe('PLUGINS.HEALTH.state_HALF_OPEN');
    expect(circuitHelpKey('OPEN')).toBe('PLUGINS.HEALTH.state_help_OPEN');
    expect(pluginText('PLG.a_b_c.', 'title')).toBe('PLG.a_b_c.title');
  });
});

describe('colours, risk and versions', () => {
  it('colours the risk and the health', () => {
    expect(riskColor('low')).toBe('green');
    expect(riskColor('medium')).toBe('orange');
    expect(riskColor('high')).toBe('red');
    expect(healthColor('healthy')).toBe('green');
    expect(healthColor('recovering')).toBe('orange');
    expect(healthColor('tripped')).toBe('red');
  });

  it('takes the highest risk of a set of scopes', () => {
    expect(highestRisk(['low', 'low'])).toBe('low');
    expect(highestRisk(['low', 'medium'])).toBe('medium');
    expect(highestRisk(['medium', 'high', 'low'])).toBe('high');
    expect(highestRisk([])).toBe('low');
  });

  it('tells a major change of version', () => {
    expect(isMajorChange('1.9.0', '2.0.0')).toBe(true);
    expect(isMajorChange('1.0.0', '1.9.9')).toBe(false);
    expect(isMajorChange('2.0.0-rc.1', '2.0.0')).toBe(false);
  });

  it('builds the consent from the scopes and hosts the plugin requests', () => {
    expect(consentOf(catalogPlugin())).toEqual({
      accepted_permissions: [
        'ReadInvoices',
        'ReadBankTransactions',
        'WriteGlEntries',
        'OutboundHttpDomains',
      ],
      accepted_domains: ['api.example.com', 'cdn.example.com'],
    });
  });
});

describe('refusals of the API', () => {
  it('reads the code, the localised detail and the placeholders of a problem', () => {
    expect(
      failureOf(
        refusal('upgrade_not_newer', 'Not newer.', {
          installed_version: '1.0.0',
          n: 3,
          skip: null,
        }),
      ),
    ).toEqual({
      ok: false,
      code: 'upgrade_not_newer',
      message: 'Not newer.',
      context: { installed_version: '1.0.0', n: 3 },
    });
    expect(failureOf(new Error('boom'))).toEqual({
      ok: false,
      code: null,
      message: null,
      context: {},
    });
  });

  it('wraps a write in an outcome instead of throwing', async () => {
    expect(await attempt(() => Promise.resolve())).toEqual({
      ok: true,
      code: null,
      message: null,
      context: {},
    });
    expect((await attempt(() => Promise.reject(refusal('not_installed', 'Gone.')))).code).toBe(
      'not_installed',
    );
  });

  it('shows the dictionary text of the code, then the API text, then the generic text', () => {
    const translate = (key: string) =>
      key === 'PLUGINS.ERR.not_installed' ? 'Not installed.' : key;

    expect(
      errorText({ ok: false, code: 'not_installed', message: 'API', context: {} }, translate),
    ).toBe('Not installed.');
    expect(
      errorText({ ok: false, code: 'unknown_code', message: 'API', context: {} }, translate),
    ).toBe('API');
    expect(errorText({ ok: false, code: null, message: null, context: {} }, translate)).toBe(
      'PLUGINS.MSG.error',
    );
  });

  it('keeps the first line of an error log', () => {
    expect(firstLine('RuntimeException: boom\n#0 stack\n#1 stack')).toBe('RuntimeException: boom');
    expect(firstLine(null)).toBe('');
  });
});

describe('settings form model', () => {
  it('derives a field per property with its kind, label key, help key and required flag', () => {
    const fields = settingFields(schemaFixture());

    expect(fields.map((candidate) => [candidate.name, candidate.kind, candidate.required])).toEqual(
      [
        ['token', 'secret', true],
        ['account', 'text', true],
        ['mode', 'select', false],
        ['retries', 'number', false],
        ['notify', 'switch', false],
        ['mail', 'text', false],
        ['endpoint', 'text', false],
      ],
    );
    expect(field('account').labelKey).toBe('field_account');
    expect(field('account').helpKey).toBe('field_account_help');
    expect(field('mode').options).toEqual(['basic', 'advanced']);
    expect(settingFields(null)).toEqual([]);
    expect(fieldKindOf({ type: 'number' })).toBe('number');
    expect(fieldKindOf({ type: 'string' })).toBe('text');
  });

  it('starts with the stored values completed with the defaults', () => {
    expect(initialSettings(schemaFixture())).toEqual({
      token: null,
      account: null,
      mode: 'basic',
      retries: 3,
      notify: true,
      mail: null,
      endpoint: null,
    });
    expect(
      initialSettings(schemaFixture(), { token: PLUGIN_SECRET_MASK, mode: 'advanced', retries: 5 }),
    ).toMatchObject({
      token: '********',
      mode: 'advanced',
      retries: 5,
      notify: true,
    });
  });

  it('applies the rules of the server on the client', () => {
    expect(fieldError(field('token'), '')).toEqual({
      key: 'PLUGINS.CONFIG.err_required',
      params: {},
    });
    expect(fieldError(field('token'), 'short')).toEqual({
      key: 'PLUGINS.CONFIG.err_min_length',
      params: { limit: 8 },
    });
    expect(fieldError(field('token'), 'long-enough-secret')).toBeNull();
    expect(fieldError(field('token'), PLUGIN_SECRET_MASK)).toBeNull();
    expect(fieldError(field('account'), '12')).toEqual({
      key: 'PLUGINS.CONFIG.err_pattern',
      params: {},
    });
    expect(fieldError(field('account'), '1234')).toBeNull();
    expect(fieldError(field('mode'), 'turbo')).toEqual({
      key: 'PLUGINS.CONFIG.err_enum',
      params: {},
    });
    expect(fieldError(field('retries'), 9)).toEqual({
      key: 'PLUGINS.CONFIG.err_maximum',
      params: { limit: 5 },
    });
    expect(fieldError(field('retries'), 0)).toEqual({
      key: 'PLUGINS.CONFIG.err_minimum',
      params: { limit: 1 },
    });
    expect(fieldError(field('retries'), 2.5)).toEqual({
      key: 'PLUGINS.CONFIG.err_type',
      params: {},
    });
    expect(fieldError(field('mail'), 'nope')).toEqual({
      key: 'PLUGINS.CONFIG.err_email',
      params: {},
    });
    expect(fieldError(field('mail'), 'a@b.ch')).toBeNull();
    expect(fieldError(field('endpoint'), 'http://insecure.example.com')).toEqual({
      key: 'PLUGINS.CONFIG.err_uri',
      params: {},
    });
    expect(fieldError(field('endpoint'), 'https://api.example.com/v1')).toBeNull();
    expect(fieldError(field('notify'), 'yes')).toEqual({
      key: 'PLUGINS.CONFIG.err_type',
      params: {},
    });
    expect(fieldError(field('mail'), '')).toBeNull();
  });

  it('collects the errors of every field', () => {
    const errors = settingsErrors(schemaFixture(), {
      ...initialSettings(schemaFixture()),
      token: 'x',
    });

    expect(Object.keys(errors).sort()).toEqual(['account', 'token']);
    expect(
      settingsErrors(schemaFixture(), {
        ...initialSettings(schemaFixture()),
        token: 'long-enough-secret',
        account: '1234',
      }),
    ).toEqual({});
  });

  it('leaves blank optional values out of the payload', () => {
    expect(
      settingsPayload(schemaFixture(), {
        ...initialSettings(schemaFixture()),
        token: 'long-enough-secret',
        account: '1234',
        mail: '',
        endpoint: null,
      }),
    ).toEqual({
      token: 'long-enough-secret',
      account: '1234',
      mode: 'basic',
      retries: 3,
      notify: true,
    });
  });
});
