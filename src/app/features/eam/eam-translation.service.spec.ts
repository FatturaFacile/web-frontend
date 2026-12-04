import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18nService } from '@core/i18n/i18n.service';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EamApiService } from './eam-api.service';
import { EamCatalogService } from './eam-catalog.service';
import { EamTPipe, EamTranslationService, interpolate } from './eam-translation.service';
import { EAM_ENUM_NAMES } from './eam.models';
import { envelope, FAILURE_CODES } from './eam.testing';

describe('interpolate', () => {
  it('replaces the placeholders', () => {
    expect(interpolate('{count} assets, {name}', { count: 3, name: 'Press' })).toBe(
      '3 assets, Press',
    );
  });

  it('turns a missing or null parameter into an empty string', () => {
    expect(interpolate('A {x} B {y}', { x: null })).toBe('A  B ');
  });

  it('leaves a text without parameters untouched', () => {
    expect(interpolate('{raw}')).toBe('{raw}');
  });
});

describe('EamTranslationService', () => {
  const language = signal<'it' | 'en'>('it');
  const api = { getDictionary: vi.fn(), getCatalogs: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    language.set('it');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: EamApiService, useValue: api },
        { provide: I18nService, useValue: { currentLanguage: language } },
      ],
    });
  });

  const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  it('loads the dictionary of the locale once', async () => {
    api.getDictionary.mockReturnValue(
      envelope({ locale: 'it', texts: { 'EAM.UI.save': 'Salva' } }),
    );
    const service = TestBed.inject(EamTranslationService);

    await service.load('it');
    await service.load('it');
    await service.load('it');
    TestBed.tick();
    await flush();

    expect(api.getDictionary).toHaveBeenCalledTimes(1);
    expect(service.ready()).toBe(true);
    expect(service.t('EAM.UI.save')).toBe('Salva');
  });

  it('shares a load that is still running', async () => {
    api.getDictionary.mockReturnValue(envelope({ locale: 'it', texts: {} }));
    const service = TestBed.inject(EamTranslationService);

    await Promise.all([service.load('it'), service.load('it')]);

    expect(api.getDictionary.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it('loads again when the language changes', async () => {
    api.getDictionary.mockImplementation(() =>
      envelope({
        locale: language(),
        texts: { 'EAM.UI.save': language() === 'it' ? 'Salva' : 'Save' },
      }),
    );
    const service = TestBed.inject(EamTranslationService);
    await service.load('it');

    language.set('en');
    TestBed.tick();
    await flush();
    await flush();

    expect(api.getDictionary).toHaveBeenCalledTimes(2);
    expect(service.t('EAM.UI.save')).toBe('Save');
  });

  it('falls back to the key itself when it is unknown', async () => {
    api.getDictionary.mockReturnValue(
      envelope({ locale: 'it', texts: { 'EAM.UI.known': 'Noto' } }),
    );
    const service = TestBed.inject(EamTranslationService);
    await service.load('it');

    expect(service.t('EAM.UI.unknown')).toBe('EAM.UI.unknown');
    expect(service.has('EAM.UI.known')).toBe(true);
    expect(service.has('EAM.UI.unknown')).toBe(false);
  });

  it('interpolates the parameters of a text', async () => {
    api.getDictionary.mockReturnValue(
      envelope({ locale: 'it', texts: { 'EAM.UI.hello': 'Ciao {name}, {count} guasti' } }),
    );
    const service = TestBed.inject(EamTranslationService);
    await service.load('it');

    expect(service.t('EAM.UI.hello', { name: 'Anna', count: 2 })).toBe('Ciao Anna, 2 guasti');
  });

  it('keeps the keys visible and retries when the load fails', async () => {
    api.getDictionary.mockReturnValueOnce(throwError(() => new Error('offline')));
    const service = TestBed.inject(EamTranslationService);
    await service.load('it');

    expect(service.ready()).toBe(false);
    expect(service.t('EAM.UI.save')).toBe('EAM.UI.save');

    api.getDictionary.mockReturnValue(
      envelope({ locale: 'it', texts: { 'EAM.UI.save': 'Salva' } }),
    );
    await service.load('it');

    expect(service.t('EAM.UI.save')).toBe('Salva');
  });

  it('tolerates a dictionary without texts', async () => {
    api.getDictionary.mockReturnValue(envelope([]));
    const service = TestBed.inject(EamTranslationService);
    await service.load('it');

    expect(service.t('EAM.UI.x')).toBe('EAM.UI.x');
  });

  it('translates through the eamT pipe, which follows the dictionary when it arrives', async () => {
    api.getDictionary.mockReturnValue(
      envelope({ locale: 'it', texts: { 'EAM.UI.save': 'Salva' } }),
    );
    const service = TestBed.inject(EamTranslationService);
    const pipe = TestBed.runInInjectionContext(() => new EamTPipe());

    expect(pipe.transform('EAM.UI.save')).toBe('EAM.UI.save');
    await service.load('it');

    expect(pipe.transform('EAM.UI.save')).toBe('Salva');
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform('')).toBe('');
  });
});

describe('EamCatalogService', () => {
  const api = { getDictionary: vi.fn(), getCatalogs: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: EamApiService, useValue: api }] });
  });

  const catalogs = {
    failure_codes: FAILURE_CODES,
    checklist_templates: [
      {
        code: 'LOTO-CH',
        jurisdiction: 'CH_SUVA',
        kind: 'loto',
        title: 'LOTO SUVA',
        steps: [{ step: 1, text: 'Isolate' }],
      },
      {
        code: 'INS-IT',
        jurisdiction: 'IT_DLGS81',
        kind: 'inspection',
        title: 'Art. 71',
        steps: [],
      },
    ],
    jurisdictions: [
      { code: 'CH_SUVA', label: 'CH', regulation: 'SUVA / EKAS', authority_bodies: ['SUVA'] },
      { code: 'IT_DLGS81', label: 'IT', regulation: 'D.Lgs. 81/08', authority_bodies: ['INAIL'] },
    ],
    enums: { priority: [{ value: 'High', label: 'Alta' }] },
  };

  it('loads the catalogs once', async () => {
    api.getCatalogs.mockReturnValue(envelope(catalogs));
    const service = TestBed.inject(EamCatalogService);

    await Promise.all([service.load(), service.load()]);
    await service.load();

    expect(api.getCatalogs).toHaveBeenCalledTimes(1);
    expect(service.loaded()).toBe(true);
    expect(service.failureCodes()).toHaveLength(FAILURE_CODES.length);
  });

  it('labels the enumeration values and falls back to the raw value', async () => {
    api.getCatalogs.mockReturnValue(envelope(catalogs));
    const service = TestBed.inject(EamCatalogService);

    expect(service.enumLabel('priority', 'High')).toBe('High');
    await service.load();

    expect(service.enumLabel('priority', 'High')).toBe('Alta');
    expect(service.enumLabel('priority', 'Low')).toBe('Low');
    expect(service.enumLabel('priority', null)).toBe('');
    expect(service.enumOptions('assetStatus')).toEqual([]);
  });

  it('filters the templates by kind and jurisdiction and finds a jurisdiction', async () => {
    api.getCatalogs.mockReturnValue(envelope(catalogs));
    const service = TestBed.inject(EamCatalogService);
    await service.load();

    expect(service.templatesFor('loto').map((template) => template.code)).toEqual(['LOTO-CH']);
    expect(service.templatesFor('loto', 'IT_DLGS81')).toEqual([]);
    expect(service.templatesFor('inspection', 'IT_DLGS81')).toHaveLength(1);
    expect(service.jurisdiction('IT_DLGS81')?.authority_bodies).toEqual(['INAIL']);
    expect(service.equipmentClasses()).toHaveLength(2);
    expect(service.failureModes().map((code) => code.code)).toEqual(['FM-BRD', 'FM-LOO']);
    expect(service.mechanismFamilies()).toHaveLength(2);
    expect(service.mechanismsOf('FMC-MECHANICAL')).toHaveLength(2);
    expect(service.mechanismsOf(null)).toEqual([]);
    expect(service.failureCauses()).toHaveLength(2);
    expect(service.failureLabel('FM-BRD')).toBe('Breakdown');
    expect(service.failureLabel(null)).toBeNull();
  });

  it('survives a failing or empty response and retries', async () => {
    api.getCatalogs.mockReturnValueOnce(throwError(() => new Error('offline')));
    const service = TestBed.inject(EamCatalogService);
    await service.load();

    expect(service.loaded()).toBe(false);
    expect(service.failureCodes()).toEqual([]);

    api.getCatalogs.mockReturnValue(envelope([]));
    await service.load();

    expect(service.loaded()).toBe(true);
    expect(service.templates()).toEqual([]);
  });

  it('knows every enumeration the API serves', () => {
    expect(EAM_ENUM_NAMES).toHaveLength(12);
  });
});
