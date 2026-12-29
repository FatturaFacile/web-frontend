import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import {
  EbillHubBiller,
  EbillHubBillerPayload,
  I18nService,
  PagoPaEbillApiService,
  PermissionsService,
} from '@core';
import { EbillBillersComponent } from './ebill-billers.component';
import { EbillHubStore } from './pagopa-ebill.stores';
import { translateSpy, wrap } from './pagopa-ebill.testing';

/** Protected members of the manager the specs drive (the template calls them on a click). */
interface Internals {
  edit(biller: EbillHubBiller): void;
  payload(): EbillHubBillerPayload;
  form: { patchValue(value: object): void; invalid: boolean };
}

function biller(changes: Partial<EbillHubBiller> = {}): EbillHubBiller {
  return {
    id: 'b-1',
    company_id: 'co-1',
    company_name: 'Muster SA',
    biller_id: '41100000000',
    biller_name: 'Muster SA',
    uid_che: 'CHE-123.456.789',
    vat_number_che: null,
    network_partner: 'six_paynet',
    provider: 'sandbox_simulator',
    api_base_url: null,
    has_certificate: true,
    has_private_key: true,
    certificate_expires_at: null,
    default_iban: null,
    default_qr_iban: 'CH4431999123000889012',
    standing_approval_enabled: true,
    fallback_channel: 'email_qr_bill',
    fallback_delay_hours: 48,
    active: true,
    ...changes,
  };
}

describe('EbillBillersComponent', () => {
  let fixture: ComponentFixture<EbillBillersComponent>;
  let store: InstanceType<typeof EbillHubStore>;

  const root = () => fixture.nativeElement as HTMLElement;
  const page = () => fixture.componentInstance as unknown as Internals;

  async function render(rows: EbillHubBiller[]): Promise<void> {
    const api = {
      listBillers: vi.fn().mockReturnValue(wrap(rows)),
      saveBiller: vi.fn().mockReturnValue(wrap(rows[0])),
      getEbillDictionary: vi.fn().mockReturnValue(wrap({ companies: [] })),
    };
    TestBed.configureTestingModule({
      imports: [EbillBillersComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        EbillHubStore,
        { provide: PagoPaEbillApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
        { provide: PermissionsService, useValue: { canRead: () => true, canWrite: () => true } },
      ],
    });
    store = TestBed.inject(EbillHubStore);
    await store.loadAll();
    fixture = TestBed.createComponent(EbillBillersComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => TestBed.resetTestingModule());

  it('lists one row per biller with the mTLS state', async () => {
    await render([biller(), biller({ id: 'b-2', has_private_key: false })]);
    expect(root().querySelectorAll('[data-test="biller-row"]')).toHaveLength(2);
    expect(root().querySelectorAll('[data-test="mtls-ok"]')).toHaveLength(1);
    expect(root().querySelectorAll('[data-test="mtls-missing"]')).toHaveLength(1);
  });

  it('warns about a certificate that expires soon or already expired', async () => {
    await render([biller({ certificate_expires_at: '2020-01-01' })]);
    expect(root().querySelector('[data-test="cert-expiry"]')).not.toBeNull();
  });

  it('leaves the stored secrets out of the payload', async () => {
    await render([biller()]);
    page().edit(biller());
    const payload = page().payload();
    expect(payload.client_secret).toBeUndefined();
    expect(payload.private_key_pem).toBeUndefined();
    expect(payload.vat_number_che).toBeNull();
    expect(payload.standing_approval_enabled).toBe(true);
    expect(payload.fallback_delay_hours).toBe(48);
  });

  it('refuses a UID that is not in the printed form', async () => {
    await render([biller()]);
    page().edit(biller());
    page().form.patchValue({ uid_che: '123456789' });
    expect(page().form.invalid).toBe(true);
  });
});
