import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { I18nService, PagoPaConfigPayload, PagoPaEbillApiService, PermissionsService } from '@core';
import { PagoPaConfigComponent } from './pagopa-config.component';
import { config, translateSpy, wrap } from './pagopa-ebill.testing';

/** Protected members of the page the specs drive (the template calls them on a click). */
interface Internals {
  startNew(): void;
  edit(item: ReturnType<typeof config>): void;
  addRule(): void;
  payload(): PagoPaConfigPayload;
  save(): Promise<void>;
  form: { patchValue(value: object): void };
}

describe('PagoPaConfigComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<PagoPaConfigComponent>;

  const root = () => fixture.nativeElement as HTMLElement;
  const page = () => fixture.componentInstance as unknown as Internals;

  beforeEach(async () => {
    api = {
      getPagoPaDictionary: vi.fn().mockReturnValue(wrap({ companies: [{ id: 'co-1', legal_name: 'Ente SpA' }] })),
      listConfigs: vi.fn().mockReturnValue(wrap([config()])),
      saveConfig: vi.fn().mockReturnValue(wrap(config())),
      testConfig: vi.fn().mockReturnValue(wrap({ ok: true, message: 'ok', latency_ms: 5 })),
    };
    TestBed.configureTestingModule({
      imports: [PagoPaConfigComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: PagoPaEbillApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
        { provide: PermissionsService, useValue: { canRead: () => true, canWrite: () => true } },
      ],
    });
    fixture = TestBed.createComponent(PagoPaConfigComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('lists the creditor institutions', () => {
    expect(root().querySelectorAll('[data-test="config-row"]')).toHaveLength(1);
    expect(root().textContent).toContain('Comune di Test');
  });

  it('keeps the stored secrets: an empty secret is left out of the payload', () => {
    page().edit(config());
    const payload = page().payload();
    expect(payload.api_key).toBeUndefined();
    expect(payload.mtls_private_key_pem).toBeUndefined();
    expect(payload.app_io_api_key).toBeUndefined();
    expect(payload.cbill_code).toBe('A1B2C');
    expect(payload.segregation_code).toBeNull();
  });

  it('sends a secret the user typed', () => {
    page().edit(config());
    page().form.patchValue({ api_key: 'secret-key' });
    expect(page().payload().api_key).toBe('secret-key');
  });

  it('normalises the IBAN of a split rule', () => {
    page().edit(config({ split_rules: [{ iban: 'it60 x054 2811 1010 0000 0123 456', label: 'Ente', kind: 'primary', percentage: 100 }] }));
    expect(page().payload().split_rules[0].iban).toBe('IT60X0542811101000000123456');
  });

  it('saves an edited configuration through the API', async () => {
    page().edit(config());
    fixture.detectChanges();
    await page().save();
    expect(api['saveConfig']).toHaveBeenCalledWith(expect.objectContaining({ creditor_fiscal_code: '80012345678' }), 'cfg-1');
  });

  it('limits the rules to five transfers', () => {
    page().startNew();
    fixture.detectChanges();
    for (let index = 0; index < 5; index += 1) {
      page().addRule();
    }
    fixture.detectChanges();
    const add = root().querySelector('[data-test="add-split"]') as HTMLButtonElement;
    expect(add.disabled).toBe(true);
  });
});
