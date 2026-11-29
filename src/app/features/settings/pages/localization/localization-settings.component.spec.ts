import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, LocalizationApiService, LocalizationSettings, PermissionsService } from '@core';
import { LocalizationSettingsComponent } from './localization-settings.component';

const apostrophe = String.fromCharCode(0x27);

const settings = (overrides: Partial<LocalizationSettings> = {}): LocalizationSettings => ({
  active_locales: ['de-CH', 'it-CH'],
  default_locale: 'de-CH',
  number_format: null,
  date_format: null,
  available_locales: [
    { code: 'it-CH', language: 'it', region: 'CH', currency: 'CHF', ng_zorro_locale: 'it_IT' },
    { code: 'de-CH', language: 'de', region: 'CH', currency: 'CHF', ng_zorro_locale: 'de_DE' },
    { code: 'fr-CH', language: 'fr', region: 'CH', currency: 'CHF', ng_zorro_locale: 'fr_FR' },
    { code: 'it-IT', language: 'it', region: 'IT', currency: 'EUR', ng_zorro_locale: 'it_IT' },
    { code: 'en', language: 'en', region: null, currency: 'CHF', ng_zorro_locale: 'en_US' },
  ],
  ...overrides,
});

interface SettingsInternals {
  activeLocales(): string[];
  defaultLocale(): string;
  valid(): boolean;
  previewAmount(): string;
  previewDate(): string;
  decimal: { set(value: string): void };
  thousands: { set(value: string): void };
  dateFormat: { set(value: string): void };
  toggleLocale(code: string, checked: boolean): void;
  save(): void;
}

describe('LocalizationSettingsComponent', () => {
  let api: { getSettings: ReturnType<typeof vi.fn>; updateSettings: ReturnType<typeof vi.fn> };
  let i18n: { translate: ReturnType<typeof vi.fn>; setFormatOverrides: ReturnType<typeof vi.fn> };
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = {
      getSettings: vi.fn().mockReturnValue(of({ success: true, message: 'ok', data: settings() })),
      updateSettings: vi.fn().mockImplementation((payload) => of({ success: true, message: 'ok', data: settings(payload) })),
    };
    i18n = { translate: vi.fn((key: string) => key), setFormatOverrides: vi.fn() };
    message = { success: vi.fn(), error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: LocalizationApiService, useValue: api },
        { provide: I18nService, useValue: i18n },
        { provide: NzMessageService, useValue: message },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(LocalizationSettingsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, page: fixture.componentInstance as unknown as SettingsInternals, root: fixture.nativeElement as HTMLElement };
  }

  it('loads the active locales, the default one and applies the format overrides to the pipes', async () => {
    const { page } = await render();

    expect(page.activeLocales()).toEqual(['de-CH', 'it-CH']);
    expect(page.defaultLocale()).toBe('de-CH');
    expect(i18n.setFormatOverrides).toHaveBeenCalledWith({ decimalSeparator: null, thousandsSeparator: null, dateFormat: null });
  });

  it('previews the regional defaults of the default locale', async () => {
    const { page } = await render();

    expect(page.previewAmount()).toBe(`CHF 1${apostrophe}234.50`);
    expect(page.previewDate()).toBe('31.12.2026');
  });

  it('previews the overrides the user picks', async () => {
    const { page } = await render();

    page.decimal.set(',');
    page.thousands.set('.');
    page.dateFormat.set('yyyy-MM-dd');

    expect(page.previewAmount()).toBe('CHF 1.234,50');
    expect(page.previewDate()).toBe('2026-12-31');
  });

  it('moves the default to another active locale when its locale is switched off', async () => {
    const { page } = await render();

    page.toggleLocale('de-CH', false);

    expect(page.activeLocales()).toEqual(['it-CH']);
    expect(page.defaultLocale()).toBe('it-CH');
  });

  it('cannot be saved without an active locale', async () => {
    const { page } = await render();

    page.toggleLocale('de-CH', false);
    page.toggleLocale('it-CH', false);
    page.save();

    expect(page.valid()).toBe(false);
    expect(api.updateSettings).not.toHaveBeenCalled();
  });

  it('saves the locales with null overrides when everything stays on the regional default', async () => {
    const { page } = await render();

    page.toggleLocale('fr-CH', true);
    page.save();

    expect(api.updateSettings).toHaveBeenCalledWith({
      active_locales: ['de-CH', 'it-CH', 'fr-CH'],
      default_locale: 'de-CH',
      number_format: null,
      date_format: null,
    });
    expect(message.success).toHaveBeenCalledWith('settings.localization.saved');
  });

  it('saves a number format with both separators and a date format override', async () => {
    const { page } = await render();

    page.decimal.set(',');
    page.dateFormat.set('dd/MM/yyyy');
    page.save();

    expect(api.updateSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        number_format: { decimal_separator: ',', thousands_separator: apostrophe },
        date_format: 'dd/MM/yyyy',
      }),
    );
  });
});
