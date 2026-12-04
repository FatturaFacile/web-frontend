import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nCustomizerApiService } from '../../api/i18n-customizer-api.service';
import { AuthStore } from '../../auth/auth.store';
import { I18nService } from '../i18n.service';
import { TranslationInspectorService } from './translation-inspector.service';
import { TranslationRenderRegistry } from './translation-render-registry';

describe('TranslationInspectorService', () => {
  const roles = signal<string[]>(['admin']);
  let inspector: TranslationInspectorService;
  let button: HTMLButtonElement;

  const click = (init: MouseEventInit): MouseEvent => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
    button.dispatchEvent(event);
    return event;
  };
  const toggleShortcut = (): void => {
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        code: 'KeyI',
        altKey: true,
        shiftKey: true,
        cancelable: true,
      }),
    );
  };

  beforeEach(() => {
    roles.set(['admin']);
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStore, useValue: { activeRoles: roles } },
        {
          provide: I18nService,
          useValue: {
            dictionaryLocale: signal('it-CH'),
            loadedLanguages: () => [],
            revalidate: vi.fn(),
          },
        },
        {
          provide: I18nCustomizerApiService,
          useValue: {
            getBundleMetadata: () =>
              of({
                data: {
                  locale: 'it-CH',
                  version_hash: 'h',
                  metadata: { 'INVOICES.SAVE': { isOverridden: true, isFiscalProtected: false } },
                },
              }),
          },
        },
      ],
    });
    TestBed.inject(TranslationRenderRegistry).record('Salva', 'INVOICES.SAVE');
    inspector = TestBed.inject(TranslationInspectorService);
    inspector.attach();
    button = document.createElement('button');
    button.textContent = 'Salva';
    document.body.replaceChildren(button);
  });

  afterEach(() => inspector.detach());

  it('opens the editor on Alt + Shift + Click and swallows the click', () => {
    const action = vi.fn();
    button.addEventListener('click', action);
    const event = click({ altKey: true, shiftKey: true });
    expect(inspector.editorKey()).toBe('INVOICES.SAVE');
    expect(event.defaultPrevented).toBe(true);
    expect(action).not.toHaveBeenCalled();
  });

  it('leaves a plain click alone outside inspection mode', () => {
    const action = vi.fn();
    button.addEventListener('click', action);
    click({});
    expect(inspector.editorKey()).toBeNull();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('toggles inspection mode with Alt + Shift + I and intercepts every click while it is on', () => {
    toggleShortcut();
    expect(inspector.active()).toBe(true);
    click({});
    expect(inspector.editorKey()).toBe('INVOICES.SAVE');
    inspector.closeEditor();
    toggleShortcut();
    expect(inspector.active()).toBe(false);
  });

  it('does nothing for users without a translation role', () => {
    roles.set(['viewer']);
    toggleShortcut();
    click({ altKey: true, shiftKey: true });
    expect(inspector.active()).toBe(false);
    expect(inspector.editorKey()).toBeNull();
  });

  it('colours a customised text by its metadata', async () => {
    await inspector.refreshMetadata();
    expect(inspector.statusOf('INVOICES.SAVE')).toBe('overridden');
    expect(inspector.statusOf('OTHER.KEY')).toBe('default');
  });
});
