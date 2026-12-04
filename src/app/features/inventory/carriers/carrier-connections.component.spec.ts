import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CarrierConnectionsApiService } from './carrier-connections.api';
import { CarrierConnectionsComponent } from './carrier-connections.component';
import { CarrierConnection, CarrierDriverDefinition } from './carrier-connections.models';

const drivers: CarrierDriverDefinition[] = [
  {
    driver: 'dhl',
    name: 'DHL Express',
    fields: [
      { key: 'api_key', type: 'text', required: true },
      { key: 'api_secret', type: 'secret', required: true },
    ],
    sender: true,
    capabilities: { rates: true, cancel: false, label_formats: ['pdf', 'zpl'] },
  },
  {
    driver: 'gls',
    name: 'GLS',
    fields: [{ key: 'username', type: 'text', required: true }],
    sender: true,
    capabilities: { rates: false, cancel: true, label_formats: ['pdf', 'zpl'] },
  },
];

const carrier = (id: string, overrides: Partial<CarrierConnection> = {}): CarrierConnection => ({
  id,
  tenant_id: 't1',
  code: `C-${id}`,
  name: `Carrier ${id}`,
  driver: 'dhl',
  contract_number: '123',
  tracking_url_template: null,
  is_active: true,
  configured_credentials: ['api_key', 'api_secret'],
  sender: { name: 'Alfa SA' },
  base_url: null,
  service_code: null,
  label_format: null,
  created_at: null,
  ...overrides,
});

describe('CarrierConnectionsComponent', () => {
  let fixture: ComponentFixture<CarrierConnectionsComponent>;
  const api = {
    listDrivers: vi.fn(),
    listCarriers: vi.fn(),
    createCarrier: vi.fn(),
    updateCarrier: vi.fn(),
    testConnection: vi.fn(),
    quoteRates: vi.fn(),
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const body = (selector: string): HTMLElement | null =>
    document.body.querySelector<HTMLElement>(selector);
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const click = async (element: HTMLElement | null): Promise<void> => {
    element?.click();
    await settle();
  };
  const type = async (element: HTMLElement | null, value: string): Promise<void> => {
    const input = element as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.listDrivers.mockReturnValue(of({ data: drivers }));
    api.listCarriers.mockReturnValue(
      of({ data: [carrier('1'), carrier('2', { driver: 'gls', is_active: false }), carrier('3', { tenant_id: null })] }),
    );
    api.createCarrier.mockReturnValue(of(carrier('9')));
    api.updateCarrier.mockReturnValue(of(carrier('1')));
    api.testConnection.mockReturnValue(of({ ok: true, driver: 'dhl' }));
    api.quoteRates.mockReturnValue(
      of({
        data: [
          {
            service_code: 'N',
            service_name: 'EXPRESS DOMESTIC',
            amount: '25.50',
            currency: 'CHF',
            transit_days: 1,
            estimated_delivery: null,
          },
        ],
      }),
    );
    await TestBed.configureTestingModule({
      imports: [CarrierConnectionsComponent],
      providers: [
        { provide: CarrierConnectionsApiService, useValue: api },
        {
          provide: TranslateService,
          useValue: {
            instant: vi.fn((key: string) => key),
            translate: vi.fn((key: string) => key),
            currentLanguage: signal('en'),
            setLanguage: vi.fn(() => Promise.resolve({})),
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CarrierConnectionsComponent);
    fixture.detectChanges();
    await settle();
  });

  it('lists the carriers with their driver, capabilities and status', () => {
    const rows = root().querySelectorAll('[data-test="carriers-table"] tbody tr');

    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain('C-1');
    expect(rows[0].textContent).toContain('CARRIER_CONN.DRIVER.dhl');
    expect(rows[0].textContent).toContain('CARRIER_CONN.UI.cap_rates');
    expect(rows[0].textContent).toContain('CARRIER_CONN.VALUE.zpl');
    expect(rows[1].textContent).toContain('CARRIER_CONN.UI.inactive');
    expect(rows[1].textContent).toContain('CARRIER_CONN.UI.cap_cancel');
  });

  it('offers the rate quote only for the drivers that have a rating API and keeps shared carriers read only', () => {
    const rows = root().querySelectorAll('[data-test="carriers-table"] tbody tr');

    expect(rows[0].querySelector('[data-test="rates-carrier"]')).not.toBeNull();
    expect(rows[1].querySelector('[data-test="rates-carrier"]')).toBeNull();
    expect((rows[2].querySelector('[data-test="edit-carrier"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the credential fields of the chosen driver and hides the secret', async () => {
    await click(root().querySelector('[data-test="new-carrier"]'));
    expect(body('[data-test="cred-api_key"]')).toBeNull();

    (fixture.componentInstance as unknown as { selectDriver(driver: string): void }).selectDriver('dhl');
    await settle();

    expect(body('[data-test="cred-api_key"]')).not.toBeNull();
    expect(body('[data-test="cred-api_secret"]')?.getAttribute('type')).toBe('password');
    expect(body('[data-test="sender-zip_code"]')).not.toBeNull();
    expect((body('[data-test="save-carrier"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('creates a carrier with the credentials and the sender', async () => {
    await click(root().querySelector('[data-test="new-carrier"]'));
    (fixture.componentInstance as unknown as { selectDriver(driver: string): void }).selectDriver('dhl');
    await settle();

    await type(body('[data-test="code"]'), 'DHL');
    await type(body('[data-test="name"]'), 'DHL Express');
    await type(body('[data-test="cred-api_key"]'), 'key');
    await type(body('[data-test="cred-api_secret"]'), 'secret');
    await type(body('[data-test="sender-name"]'), 'Alfa SA');
    await click(body('[data-test="save-carrier"]'));

    expect(api.createCarrier).toHaveBeenCalledWith({
      code: 'DHL',
      driver: 'dhl',
      name: 'DHL Express',
      is_active: true,
      credentials: { api_key: 'key', api_secret: 'secret', sender: { name: 'Alfa SA' } },
    });
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('CARRIER_CONN.UI.saved');
  });

  it('updates a carrier without sending the secrets it did not change', async () => {
    await click(root().querySelectorAll('[data-test="edit-carrier"]')[0] as HTMLElement);

    expect(body('[data-test="code"]')).toBeNull();
    expect((body('[data-test="cred-api_secret"]') as HTMLInputElement).value).toBe('');
    expect((body('[data-test="save-carrier"]') as HTMLButtonElement).disabled).toBe(false);

    await type(body('[data-test="name"]'), 'DHL Express CH');
    await click(body('[data-test="save-carrier"]'));

    expect(api.updateCarrier).toHaveBeenCalledWith('1', {
      name: 'DHL Express CH',
      is_active: true,
      contract_number: '123',
      credentials: { sender: { name: 'Alfa SA' } },
    });
  });

  it('shows the answer of the carrier when the connection test fails', async () => {
    api.testConnection.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'DHL refused the login of carrier [DHL].' } })),
    );

    await click(root().querySelectorAll('[data-test="test-carrier"]')[0] as HTMLElement);

    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('DHL refused the login');

    await click(root().querySelectorAll('[data-test="test-carrier"]')[0] as HTMLElement);

    expect(api.testConnection).toHaveBeenCalledTimes(2);
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('CARRIER_CONN.UI.test_ok');
  });

  it('quotes the rates of a carrier for a recipient', async () => {
    await click(root().querySelectorAll('[data-test="rates-carrier"]')[0] as HTMLElement);
    expect((body('[data-test="quote"]') as HTMLButtonElement).disabled).toBe(true);

    await type(body('input[name="r-name"]'), 'Rossi SA');
    await type(body('input[name="r-address"]'), 'Bahnhofstrasse 1');
    await type(body('input[name="r-zip"]'), '8001');
    await type(body('input[name="r-city"]'), 'Zurich');
    await click(body('[data-test="quote"]'));

    expect(api.quoteRates).toHaveBeenCalledWith('1', {
      recipient: { name: 'Rossi SA', address: 'Bahnhofstrasse 1', city: 'Zurich', postal_code: '8001', country: 'CH' },
      packages_count: 1,
      gross_weight_kg: 1,
    });
    expect(body('[data-test="rates-table"]')?.textContent).toContain('EXPRESS DOMESTIC');
    expect(body('[data-test="rates-table"]')?.textContent).toContain('25.50 CHF');
  });
});
