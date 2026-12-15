import { Clipboard } from '@angular/cdk/clipboard';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EntriesResponse,
  I18nCustomizerApiService,
} from '@core/api/i18n-customizer-api.service';
import {
  CUSTOMIZER_LOCALES,
  CustomizerLocale,
  DictionaryEntry,
  EntryLocale,
  EntryPlaceholder,
  ProtectionMode,
  ResetOverridesResult,
  SaveOverridesResult,
} from '@core/i18n/customizer/customizer.models';
import { TranslationInspectorService } from '@core/i18n/customizer/translation-inspector.service';
import { I18nService } from '@core/i18n/i18n.service';
import { TranslationEditorDrawerComponent } from './translation-editor-drawer.component';

interface EntryOverrides {
  readonly resource_key?: string;
  readonly module_scope?: string;
  readonly is_fiscal_protected?: boolean;
  readonly protection_mode?: ProtectionMode | null;
  readonly protection_reason_key?: string | null;
  readonly placeholders?: readonly EntryPlaceholder[];
  readonly is_overridden?: boolean;
  readonly locales?: Readonly<Partial<Record<CustomizerLocale, EntryLocale>>>;
}

function makeLocale(system: string | null, custom: string | null = null): EntryLocale {
  return {
    system,
    custom,
    effective: custom ?? system,
    is_overridden: custom !== null,
    origin: custom !== null ? 'override' : 'system',
  };
}

function makeEntry(overrides: EntryOverrides = {}): DictionaryEntry {
  return {
    resource_key: overrides.resource_key ?? 'INVOICES.GREETING',
    module_scope: overrides.module_scope ?? 'sales',
    is_fiscal_protected: overrides.is_fiscal_protected ?? false,
    protection_mode: overrides.protection_mode ?? null,
    protection_reason_key: overrides.protection_reason_key ?? null,
    placeholders: overrides.placeholders ?? [
      { token: '{{name}}', name: 'name', style: 'mustache', type: 'mustache' },
    ],
    is_overridden: overrides.is_overridden ?? false,
    locales: overrides.locales ?? {
      'it-CH': makeLocale('Ciao {{name}}'),
      'it-IT': makeLocale('Salve {{name}}'),
      'de-CH': makeLocale('Hallo {{name}}'),
      'fr-CH': makeLocale('Bonjour {{name}}'),
      'en-US': makeLocale('Hello {{name}}'),
    },
  };
}

function makeEntriesResponse(data: DictionaryEntry[]): EntriesResponse {
  return {
    success: true,
    message: '',
    data,
    meta: {
      total: data.length,
      current_page: 1,
      per_page: 1,
      last_page: 1,
      modules: ['sales'],
      locales: [...CUSTOMIZER_LOCALES],
    },
  };
}

function makeSaveResponse(): { success: boolean; data: SaveOverridesResult } {
  return {
    success: true,
    data: {
      saved: 1,
      reset: 0,
      locales: ['it-CH'],
      keys: ['INVOICES.GREETING'],
      bundles: {},
    },
  };
}

function makeResetResponse(): { success: boolean; data: ResetOverridesResult } {
  return {
    success: true,
    data: {
      deleted: 1,
      locales: ['it-CH'],
      keys: ['INVOICES.GREETING'],
      bundles: {},
    },
  };
}

describe('TranslationEditorDrawerComponent', () => {
  let fixture: ComponentFixture<TranslationEditorDrawerComponent>;
  let component: TranslationEditorDrawerComponent;

  let editorKeySignal: ReturnType<typeof signal<string | null>>;
  let inspectorMock: {
    editorKey: ReturnType<typeof signal<string | null>>;
    closeEditor: ReturnType<typeof vi.fn>;
    revalidateLoadedDictionaries: ReturnType<typeof vi.fn>;
    refreshMetadata: ReturnType<typeof vi.fn>;
  };
  let apiMock: {
    getEntry: ReturnType<typeof vi.fn>;
    saveOverrides: ReturnType<typeof vi.fn>;
    resetOverrides: ReturnType<typeof vi.fn>;
  };
  let i18nMock: {
    translate: ReturnType<typeof vi.fn>;
  };
  let messageMock: {
    success: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };
  let clipboardMock: {
    copy: ReturnType<typeof vi.fn>;
  };

  async function flushEffects(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function openWithEntry(entry: DictionaryEntry = makeEntry()): Promise<void> {
    apiMock.getEntry.mockReturnValue(of(makeEntriesResponse([entry])));
    editorKeySignal.set(entry.resource_key);
    await flushEffects();
  }

  beforeEach(async () => {
    editorKeySignal = signal<string | null>(null);
    inspectorMock = {
      editorKey: editorKeySignal,
      closeEditor: vi.fn(() => editorKeySignal.set(null)),
      revalidateLoadedDictionaries: vi.fn().mockResolvedValue(undefined),
      refreshMetadata: vi.fn().mockResolvedValue(undefined),
    };
    apiMock = {
      getEntry: vi.fn().mockReturnValue(of(makeEntriesResponse([makeEntry()]))),
      saveOverrides: vi.fn().mockReturnValue(of(makeSaveResponse())),
      resetOverrides: vi.fn().mockReturnValue(of(makeResetResponse())),
    };
    i18nMock = {
      translate: vi.fn((key: string, params?: Record<string, string | number>) => {
        if (!params) {
          return key;
        }
        return `${key}:${JSON.stringify(params)}`;
      }),
    };
    messageMock = {
      success: vi.fn(),
      error: vi.fn(),
    };
    clipboardMock = {
      copy: vi.fn().mockReturnValue(true),
    };

    await TestBed.configureTestingModule({
      imports: [TranslationEditorDrawerComponent],
      providers: [
        { provide: TranslationInspectorService, useValue: inspectorMock },
        { provide: I18nCustomizerApiService, useValue: apiMock },
        { provide: I18nService, useValue: i18nMock },
        { provide: NzMessageService, useValue: messageMock },
        { provide: Clipboard, useValue: clipboardMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TranslationEditorDrawerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  describe('initial state and loading', () => {
    it('starts closed with null entry and empty drafts', () => {
      expect(component.open()).toBe(false);
      expect(component.entry()).toBeNull();
      expect(component.loading()).toBe(false);
      expect(component.loadFailed()).toBe(false);
      expect(component.dirtyLocales()).toEqual([]);
      expect(component.canSave()).toBe(false);
    });

    it('loads entry when editorKey becomes non-null and populates drafts', async () => {
      const entry = makeEntry({
        is_overridden: true,
        locales: {
          'it-CH': makeLocale('Ciao {{name}}', 'Buongiorno {{name}}'),
          'it-IT': makeLocale('Salve {{name}}'),
          'de-CH': makeLocale('Hallo {{name}}'),
          'fr-CH': makeLocale('Bonjour {{name}}'),
          'en-US': makeLocale('Hello {{name}}'),
        },
      });

      await openWithEntry(entry);

      expect(component.open()).toBe(true);
      expect(apiMock.getEntry).toHaveBeenCalledWith('INVOICES.GREETING');
      expect(component.entry()).toEqual(entry);
      expect(component.loading()).toBe(false);
      expect(component.loadFailed()).toBe(false);
      expect(component.drafts()['it-CH']).toBe('Buongiorno {{name}}');
      expect(component.drafts()['it-IT']).toBe('');
      expect(component.dirtyLocales()).toEqual([]);
    });

    it('sets loading true while fetching a new key and clears it on completion', async () => {
      const subject = new Subject<EntriesResponse>();
      apiMock.getEntry.mockReturnValue(subject.asObservable());

      editorKeySignal.set('INVOICES.LOADING');
      fixture.detectChanges();
      await Promise.resolve();

      expect(component.loading()).toBe(true);
      expect(document.querySelector('nz-spin')).not.toBeNull();

      subject.next(makeEntriesResponse([makeEntry({ resource_key: 'INVOICES.LOADING' })]));
      subject.complete();
      await flushEffects();

      expect(component.loading()).toBe(false);
      expect(component.entry()?.resource_key).toBe('INVOICES.LOADING');
    });

    it('sets loadFailed when getEntry returns an empty list', async () => {
      apiMock.getEntry.mockReturnValue(of(makeEntriesResponse([])));
      editorKeySignal.set('INVOICES.MISSING');
      await flushEffects();

      expect(component.entry()).toBeNull();
      expect(component.loadFailed()).toBe(true);
      expect(component.loading()).toBe(false);
      expect(document.querySelector('nz-alert[nztype="error"]')).not.toBeNull();
    });

    it('sets loadFailed when getEntry errors', async () => {
      apiMock.getEntry.mockReturnValue(throwError(() => new Error('Network error')));
      editorKeySignal.set('INVOICES.ERROR');
      await flushEffects();

      expect(component.entry()).toBeNull();
      expect(component.loadFailed()).toBe(true);
      expect(component.loading()).toBe(false);
    });

    it('clears entry when editorKey returns to null', async () => {
      await openWithEntry();
      expect(component.entry()).not.toBeNull();

      editorKeySignal.set(null);
      await flushEffects();

      expect(component.open()).toBe(false);
      expect(component.entry()).toBeNull();
    });
  });

  describe('template metadata, protection modes, and helpers', () => {
    it('delegates close() to inspector.closeEditor()', async () => {
      await openWithEntry();
      const closeBtn = document.querySelector('[data-testid="close"]') as HTMLButtonElement;
      closeBtn.click();
      expect(inspectorMock.closeEditor).toHaveBeenCalledTimes(1);
    });

    it('builds inputId, tabTitle, and systemOf accurately', async () => {
      const entry = makeEntry({
        locales: {
          'it-CH': makeLocale('Ciao {{name}}', 'Custom'),
          'it-IT': makeLocale(null),
        },
      });
      await openWithEntry(entry);

      expect(component.inputId('it-CH')).toBe('i18n-draft-it-CH');
      expect(component.tabTitle('it-CH')).toBe('it-CH •');
      expect(component.tabTitle('it-IT')).toBe('it-IT');
      expect(component.tabTitle('de-CH')).toBe('de-CH');
      expect(component.systemOf('it-CH')).toBe('Ciao {{name}}');
      expect(component.systemOf('it-IT')).toBe('');
      expect(component.systemOf('de-CH')).toBe('');
    });

    it('copies key and shows success message only when clipboard.copy returns true', async () => {
      await openWithEntry();

      clipboardMock.copy.mockReturnValueOnce(true);
      const copyBtn = document.querySelector('[data-testid="copy-key"]') as HTMLButtonElement;
      copyBtn.click();
      expect(clipboardMock.copy).toHaveBeenCalledWith('INVOICES.GREETING');
      expect(messageMock.success).toHaveBeenCalledWith('I18N_CUSTOMIZER.DRAWER.COPIED');

      clipboardMock.copy.mockReturnValueOnce(false);
      component.copyKey('INVOICES.GREETING');
      expect(messageMock.success).toHaveBeenCalledTimes(1);
    });

    it('renders fiscal block banner and disables saving when protection_mode is BLOCK', async () => {
      await openWithEntry(makeEntry({ protection_mode: 'BLOCK', is_fiscal_protected: true }));

      expect(document.querySelector('[data-testid="fiscal-block"]')).not.toBeNull();
      expect(document.querySelector('[data-testid="fiscal-warn"]')).toBeNull();

      component.setDraft('it-CH', 'Changed {{name}}');
      expect(component.canSave()).toBe(false);
    });

    it('requires acknowledgement when protection_mode is WARN before canSave becomes true', async () => {
      await openWithEntry(makeEntry({ protection_mode: 'WARN', is_fiscal_protected: true }));

      expect(document.querySelector('[data-testid="fiscal-warn"]')).not.toBeNull();
      expect(document.querySelector('[data-testid="fiscal-ack"]')).not.toBeNull();

      component.setDraft('it-CH', 'Changed {{name}}');
      expect(component.canSave()).toBe(false);

      component.acknowledged.set(true);
      expect(component.canSave()).toBe(true);
    });
  });

  describe('dirty detection, validation, and placeholder insertion', () => {
    it('trims whitespace when computing dirtyLocales and skips validation for empty drafts', async () => {
      const entry = makeEntry({
        is_overridden: true,
        locales: {
          'it-CH': makeLocale('Ciao {{name}}', 'Custom {{name}}'),
          'it-IT': makeLocale('Salve {{name}}'),
        },
      });
      await openWithEntry(entry);

      component.setDraft('it-CH', '  Custom {{name}}  ');
      component.setDraft('it-IT', '   ');
      expect(component.dirtyLocales()).toEqual([]);

      // Clearing an existing override to empty marks it dirty without placeholder validation errors
      component.setDraft('it-CH', '   ');
      expect(component.dirtyLocales()).toEqual(['it-CH']);
      expect(component.validations()['it-CH']).toBeUndefined();
      expect(component.canSave()).toBe(true);
    });

    it('reports missing placeholder, unbalanced braces, and max length errors in messagesOf', async () => {
      await openWithEntry();

      // Missing placeholder
      component.setDraft('it-CH', 'Ciao senza segnaposto');
      expect(component.canSave()).toBe(false);
      expect(component.messagesOf('it-CH')).toEqual([
        'I18N_CUSTOMIZER.VALIDATION.MISSING_PLACEHOLDER:{"placeholder":"{{name}}"}',
      ]);

      // Unbalanced braces (error.placeholder is null -> defaults to '')
      component.setDraft('it-CH', 'Ciao {{name');
      expect(component.messagesOf('it-CH')).toEqual([
        'I18N_CUSTOMIZER.VALIDATION.UNBALANCED_BRACES:{"placeholder":""}',
      ]);

      // Exceeds MAX_LENGTH (5000)
      const tooLong = `{{name}} ${'a'.repeat(5001)}`;
      component.setDraft('it-CH', tooLong);
      expect(component.messagesOf('it-CH')).toContain(
        'I18N_CUSTOMIZER.VALIDATION.TOO_LONG:{"max":5000}',
      );
    });

    it('inserts placeholder at textarea cursor position or appends when textarea is missing', async () => {
      await openWithEntry();

      // Active tab defaults to index 0 (it-CH)
      component.setDraft('it-CH', 'Ciao !');
      await flushEffects();

      const textarea = document.getElementById('i18n-draft-it-CH') as HTMLTextAreaElement;
      textarea.selectionStart = 5;
      textarea.selectionEnd = 5;

      component.insertPlaceholder('{{name}}');
      expect(component.drafts()['it-CH']).toBe('Ciao {{name}}!');

      // When activeIndex is out of range, falls back to locales[0] and appends if element missing
      component.activeIndex.set(99);
      const getByIdSpy = vi.spyOn(document, 'getElementById').mockReturnValueOnce(null);
      component.insertPlaceholder('{{extra}}');
      expect(component.drafts()['it-CH']).toBe('Ciao {{name}}!{{extra}}');
      getByIdSpy.mockRestore();
    });

    it('inserts placeholder when clicking a placeholder chip in the template', async () => {
      await openWithEntry();
      component.setDraft('it-CH', 'Saluti ');
      await flushEffects();

      const chip = document.querySelector('[data-testid="placeholders"] nz-tag') as HTMLElement;
      chip.click();
      expect(component.drafts()['it-CH']).toContain('{{name}}');
    });
  });

  describe('save()', () => {
    it('does nothing when entry is null or canSave is false', async () => {
      await component.save();
      expect(apiMock.saveOverrides).not.toHaveBeenCalled();

      await openWithEntry();
      await component.save();
      expect(apiMock.saveOverrides).not.toHaveBeenCalled();
    });

    it('saves modified overrides, revalidates, refreshes metadata, reloads entry, and shows success', async () => {
      await openWithEntry();
      component.setDraft('it-CH', '  Buongiorno {{name}}  ');
      await flushEffects();

      const saveBtn = document.querySelector('[data-testid="save"]') as HTMLButtonElement;
      saveBtn.click();
      await flushEffects();

      expect(apiMock.saveOverrides).toHaveBeenCalledWith(
        [{ resource_key: 'INVOICES.GREETING', locale_code: 'it-CH', value: 'Buongiorno {{name}}' }],
        false,
      );
      expect(apiMock.resetOverrides).not.toHaveBeenCalled();
      expect(inspectorMock.revalidateLoadedDictionaries).toHaveBeenCalledTimes(1);
      expect(inspectorMock.refreshMetadata).toHaveBeenCalledTimes(1);
      expect(apiMock.getEntry).toHaveBeenCalledTimes(2);
      expect(messageMock.success).toHaveBeenCalledWith('I18N_CUSTOMIZER.DRAWER.SAVED');
      expect(component.saving()).toBe(false);
    });

    it('calls resetOverrides when clearing an existing override to empty without calling saveOverrides', async () => {
      const entry = makeEntry({
        is_overridden: true,
        locales: {
          'it-CH': makeLocale('Ciao {{name}}', 'Custom {{name}}'),
        },
      });
      await openWithEntry(entry);

      component.setDraft('it-CH', '   ');
      await component.save();

      expect(apiMock.saveOverrides).not.toHaveBeenCalled();
      expect(apiMock.resetOverrides).toHaveBeenCalledWith({
        keys: ['INVOICES.GREETING'],
        locale_codes: ['it-CH'],
      });
      expect(messageMock.success).toHaveBeenCalledWith('I18N_CUSTOMIZER.DRAWER.SAVED');
    });

    it('calls both saveOverrides and resetOverrides when one locale is updated and another is cleared', async () => {
      const entry = makeEntry({
        is_overridden: true,
        locales: {
          'it-CH': makeLocale('Ciao {{name}}', 'Custom {{name}}'),
          'de-CH': makeLocale('Hallo {{name}}'),
        },
      });
      await openWithEntry(entry);

      component.setDraft('it-CH', '');
      component.setDraft('de-CH', 'Grüezi {{name}}');
      await component.save();

      expect(apiMock.saveOverrides).toHaveBeenCalledWith(
        [{ resource_key: 'INVOICES.GREETING', locale_code: 'de-CH', value: 'Grüezi {{name}}' }],
        false,
      );
      expect(apiMock.resetOverrides).toHaveBeenCalledWith({
        keys: ['INVOICES.GREETING'],
        locale_codes: ['it-CH'],
      });
    });

    it('maps 4xx rejected overrides to inline serverMessages and clears them on setDraft', async () => {
      await openWithEntry();
      component.setDraft('it-CH', 'Ciao {{name}}');
      component.setDraft('de-CH', 'Hallo {{name}}');

      const httpError = new HttpErrorResponse({
        status: 422,
        error: {
          rejected: [
            { locale_code: 'it-CH', reason: 'fiscal_blocked' },
            { locale_code: 'de-CH', reason: null },
          ],
        },
      });
      apiMock.saveOverrides.mockReturnValue(throwError(() => httpError));

      await component.save();

      expect(component.messagesOf('it-CH')).toContain(
        'I18N_CUSTOMIZER.VALIDATION.SERVER_REJECTED:{"reason":"I18N_CUSTOMIZER.REASON.FISCAL_BLOCKED"}',
      );
      expect(component.messagesOf('de-CH')).toContain(
        'I18N_CUSTOMIZER.VALIDATION.SERVER_REJECTED:{"reason":"I18N_CUSTOMIZER.REASON.INVALID_PLACEHOLDERS"}',
      );
      expect(messageMock.error).not.toHaveBeenCalled();
      expect(component.saving()).toBe(false);

      // Editing the draft clears the server message for that locale only
      component.setDraft('it-CH', 'Nuovo {{name}}');
      expect(component.messagesOf('it-CH')).toEqual([]);
      expect(component.messagesOf('de-CH').length).toBe(1);
    });

    it('shows toast error when 4xx response has no rejected rows or on 500 error', async () => {
      await openWithEntry();
      component.setDraft('it-CH', 'Ciao {{name}}');

      apiMock.saveOverrides.mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 400, error: null })),
      );
      await component.save();
      expect(messageMock.error).toHaveBeenCalledWith('I18N_CUSTOMIZER.DRAWER.SAVE_ERROR');

      apiMock.saveOverrides.mockReturnValueOnce(
        throwError(() => new HttpErrorResponse({ status: 500, error: { rejected: [] } })),
      );
      await component.save();
      expect(messageMock.error).toHaveBeenCalledTimes(2);
    });
  });

  describe('reset()', () => {
    it('does nothing when entry is null', async () => {
      await component.reset();
      expect(apiMock.resetOverrides).not.toHaveBeenCalled();
    });

    it('resets all locales for the current key, applies live, and shows success toast', async () => {
      await openWithEntry(makeEntry({ is_overridden: true }));

      await component.reset();

      expect(apiMock.resetOverrides).toHaveBeenCalledWith({ keys: ['INVOICES.GREETING'] });
      expect(inspectorMock.revalidateLoadedDictionaries).toHaveBeenCalledTimes(1);
      expect(inspectorMock.refreshMetadata).toHaveBeenCalledTimes(1);
      expect(apiMock.getEntry).toHaveBeenCalledTimes(2);
      expect(messageMock.success).toHaveBeenCalledWith('I18N_CUSTOMIZER.DRAWER.RESET_DONE');
      expect(component.saving()).toBe(false);
    });

    it('shows error toast when resetOverrides fails', async () => {
      await openWithEntry(makeEntry({ is_overridden: true }));
      apiMock.resetOverrides.mockReturnValueOnce(throwError(() => new Error('Server down')));

      await component.reset();

      expect(messageMock.error).toHaveBeenCalledWith('I18N_CUSTOMIZER.DRAWER.SAVE_ERROR');
      expect(component.saving()).toBe(false);
    });
  });
});
