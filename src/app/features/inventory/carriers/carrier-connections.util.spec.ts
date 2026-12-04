import { describe, expect, it } from 'vitest';
import { CarrierConnection, CarrierDriverDefinition } from './carrier-connections.models';
import {
  buildCarrierPayload,
  buildRateRequest,
  carrierFormValid,
  emptyCarrierForm,
  emptyRateForm,
  errorMessageOf,
  formOfCarrier,
  rateFormValid,
} from './carrier-connections.util';

const dhl: CarrierDriverDefinition = {
  driver: 'dhl',
  name: 'DHL Express',
  fields: [
    { key: 'api_key', type: 'text', required: true },
    { key: 'api_secret', type: 'secret', required: true },
    { key: 'base_url', type: 'url', required: false },
    { key: 'label_format', type: 'select', required: false, options: ['pdf', 'zpl', 'png'] },
  ],
  sender: true,
  capabilities: { rates: true, cancel: false, label_formats: ['pdf', 'zpl'] },
};

const local: CarrierDriverDefinition = {
  driver: 'local',
  name: 'Own transport',
  fields: [],
  sender: false,
  capabilities: { rates: false, cancel: false, label_formats: ['html'] },
};

const carrier = (overrides: Partial<CarrierConnection> = {}): CarrierConnection => ({
  id: 'c1',
  tenant_id: 't1',
  code: 'DHL',
  name: 'DHL Express',
  driver: 'dhl',
  contract_number: '123456789',
  tracking_url_template: null,
  is_active: true,
  configured_credentials: ['api_key', 'api_secret', 'sender'],
  sender: { name: 'Alfa SA', city: 'Lugano' },
  base_url: 'https://express.api.dhl.com/mydhlapi',
  service_code: null,
  label_format: 'zpl',
  created_at: null,
  ...overrides,
});

describe('carrier connection form', () => {
  it('starts an existing carrier with empty secrets and the settings the API shows', () => {
    const form = formOfCarrier(carrier());

    expect(form.credentials).toEqual({
      base_url: 'https://express.api.dhl.com/mydhlapi',
      label_format: 'zpl',
    });
    expect(form.credentials['api_secret']).toBeUndefined();
    expect(form.sender).toEqual({ name: 'Alfa SA', city: 'Lugano' });
    expect(form.contract_number).toBe('123456789');
  });

  it('sends the code and the driver on creation only', () => {
    const form = {
      ...emptyCarrierForm(),
      code: ' DHL ',
      name: ' DHL Express ',
      driver: 'dhl',
      credentials: { api_key: 'k', api_secret: 's' },
    };

    expect(buildCarrierPayload(form, dhl, true)).toEqual({
      code: 'DHL',
      driver: 'dhl',
      name: 'DHL Express',
      is_active: true,
      credentials: { api_key: 'k', api_secret: 's' },
    });
    expect(buildCarrierPayload(form, dhl, false)).not.toHaveProperty('code');
    expect(buildCarrierPayload(form, dhl, false)).not.toHaveProperty('driver');
  });

  it('leaves the credentials that are empty out so the stored value is kept', () => {
    const form = {
      ...formOfCarrier(carrier()),
      credentials: { api_key: 'new', api_secret: '   ', base_url: '' },
      sender: { name: 'Beta SA', city: '' },
    };

    expect(buildCarrierPayload(form, dhl, false).credentials).toEqual({
      api_key: 'new',
      sender: { name: 'Beta SA' },
    });
  });

  it('drops keys the driver does not read and sends nothing for a driver without credentials', () => {
    const form = {
      ...emptyCarrierForm(),
      name: 'Vans',
      driver: 'local',
      credentials: { api_key: 'leftover' },
      sender: { name: 'Alfa' },
    };

    expect(buildCarrierPayload(form, local, true)).not.toHaveProperty('credentials');
  });

  it('requires the credentials of the driver, except the stored ones on an update', () => {
    const base = { ...emptyCarrierForm(), code: 'DHL', name: 'DHL', driver: 'dhl' };

    expect(carrierFormValid(base, dhl, [], true)).toBe(false);
    expect(
      carrierFormValid({ ...base, credentials: { api_key: 'k', api_secret: 's' } }, dhl, [], true),
    ).toBe(true);
    expect(carrierFormValid(base, dhl, ['api_key', 'api_secret'], false)).toBe(true);
    expect(carrierFormValid(base, dhl, ['api_key'], false)).toBe(false);
    expect(carrierFormValid({ ...base, name: ' ' }, dhl, ['api_key', 'api_secret'], false)).toBe(false);
    expect(carrierFormValid({ ...base, code: '' }, local, [], true)).toBe(false);
    expect(carrierFormValid(base, undefined, [], true)).toBe(false);
  });
});

describe('carrier rate request', () => {
  it('needs the recipient and a two letter country', () => {
    const form = { ...emptyRateForm(), name: 'Rossi', address: 'Via 1', city: 'Zurich', postal_code: '8001' };

    expect(rateFormValid(form)).toBe(true);
    expect(rateFormValid({ ...form, country: 'CHE' })).toBe(false);
    expect(rateFormValid({ ...form, city: '' })).toBe(false);
  });

  it('builds the request with an upper case country and the parcel data', () => {
    const form = {
      ...emptyRateForm(),
      name: ' Rossi ',
      address: 'Via 1',
      city: 'Zurich',
      postal_code: '8001',
      country: 'ch',
      packages_count: 2,
      gross_weight_kg: 3.5,
    };

    expect(buildRateRequest(form)).toEqual({
      recipient: { name: 'Rossi', address: 'Via 1', city: 'Zurich', postal_code: '8001', country: 'CH' },
      packages_count: 2,
      gross_weight_kg: 3.5,
    });
    expect(buildRateRequest({ ...form, packages_count: null, gross_weight_kg: null })).not.toHaveProperty(
      'gross_weight_kg',
    );
  });
});

describe('errorMessageOf', () => {
  it('reads the message of the API answer', () => {
    expect(errorMessageOf({ error: { message: 'DHL refused the login' } })).toBe('DHL refused the login');
    expect(errorMessageOf({ error: {} })).toBeNull();
    expect(errorMessageOf(null)).toBeNull();
  });
});
