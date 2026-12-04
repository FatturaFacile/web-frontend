import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { DockSchedulingPublicApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { wrap } from '../dock-scheduling.testing';
import { DockPublicI18n, initialPublicLanguage, interpolate } from './dock-public-i18n';

describe('public dictionary helpers', () => {
  it('picks the first supported language of the browser and falls back to English', () => {
    expect(initialPublicLanguage(['pl-PL', 'en'])).toBe('pl');
    expect(initialPublicLanguage(['xx', 'ro-RO'])).toBe('ro');
    expect(initialPublicLanguage(['ja', 'zh'])).toBe('en');
    expect(initialPublicLanguage([])).toBe('en');
  });

  it('replaces the {name} placeholders and leaves unknown ones as written', () => {
    expect(interpolate('Late by {minutes} min', { minutes: 12 })).toBe('Late by 12 min');
    expect(interpolate('Bay {bay}', {})).toBe('Bay {bay}');
    expect(interpolate('Bay {bay}', { bay: null })).toBe('Bay {bay}');
    expect(interpolate('Plain')).toBe('Plain');
  });
});

describe('DockPublicI18n', () => {
  const api = { getDictionary: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: DockSchedulingPublicApiService, useValue: api }, DockPublicI18n],
    });
  });

  it('loads the dictionary of the scope in the language and resolves the texts', async () => {
    api.getDictionary.mockReturnValue(
      of(
        wrap({
          locale: 'de',
          scope: 'kiosk',
          version: 'v7',
          texts: {
            'DOCK_SCHEDULING.KIOSK.TITLE': 'Check-in am Tor',
            'X.LATE': '{minutes} Min. verspätet',
          },
        }),
      ),
    );
    const i18n = TestBed.inject(DockPublicI18n);

    expect(await i18n.load('kiosk', 'de')).toBe(true);

    expect(api.getDictionary).toHaveBeenCalledWith('de', 'kiosk');
    expect(i18n.locale()).toBe('de');
    expect(i18n.version()).toBe('v7');
    expect(i18n.ready()).toBe(true);
    expect(i18n.t('DOCK_SCHEDULING.KIOSK.TITLE')).toBe('Check-in am Tor');
    expect(i18n.t('X.LATE', { minutes: 5 })).toBe('5 Min. verspätet');
    expect(i18n.has('DOCK_SCHEDULING.KIOSK.TITLE')).toBe(true);
  });

  it('shows the key of a text the dictionary does not know', async () => {
    api.getDictionary.mockReturnValue(
      of(wrap({ locale: 'en', scope: 'portal', version: null, texts: {} })),
    );
    const i18n = TestBed.inject(DockPublicI18n);
    await i18n.load('portal', 'en');

    expect(i18n.t('DOCK_SCHEDULING.PORTAL.MISSING')).toBe('DOCK_SCHEDULING.PORTAL.MISSING');
  });

  it('switches the language within the same scope', async () => {
    api.getDictionary.mockReturnValue(
      of(wrap({ locale: 'ro', scope: 'portal', version: '1', texts: { K: 'Rezervare' } })),
    );
    const i18n = TestBed.inject(DockPublicI18n);
    await i18n.load('portal', 'en');

    await i18n.setLocale('ro');

    expect(api.getDictionary).toHaveBeenLastCalledWith('ro', 'portal');
    expect(i18n.locale()).toBe('ro');
    expect(i18n.t('K')).toBe('Rezervare');
  });

  it('flags a dictionary that cannot be loaded and keeps the language', async () => {
    api.getDictionary.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    const i18n = TestBed.inject(DockPublicI18n);
    const before = i18n.locale();

    expect(await i18n.load('portal', 'fr')).toBe(false);

    expect(i18n.failed()).toBe(true);
    expect(i18n.ready()).toBe(false);
    expect(i18n.locale()).toBe(before);
  });
});
