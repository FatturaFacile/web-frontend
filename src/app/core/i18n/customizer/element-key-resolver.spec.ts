import { beforeEach, describe, expect, it } from 'vitest';
import { resolveTranslationKey } from './element-key-resolver';
import { TranslationRenderRegistry } from './translation-render-registry';

describe('resolveTranslationKey', () => {
  let registry: TranslationRenderRegistry;
  let host: HTMLElement;

  beforeEach(() => {
    registry = new TranslationRenderRegistry();
    host = document.createElement('div');
    document.body.replaceChildren(host);
  });

  it('finds the key of the text of an element, ignoring indentation', () => {
    registry.record('Salva fattura', 'INVOICES.SAVE');
    host.innerHTML = '<button>\n   Salva   fattura\n</button>';
    expect(resolveTranslationKey(host.firstElementChild, registry)?.key).toBe('INVOICES.SAVE');
  });

  it('finds the key from a click that landed on an icon inside the translated element', () => {
    registry.record('Elimina', 'COMMON.DELETE');
    host.innerHTML = '<button>Elimina<i class="icon"></i></button>';
    const resolved = resolveTranslationKey(host.querySelector('i'), registry);
    expect(resolved?.key).toBe('COMMON.DELETE');
    expect(resolved?.element.tagName).toBe('BUTTON');
  });

  it('finds the key of a translated attribute', () => {
    registry.record('Cerca cliente', 'CRM.SEARCH');
    host.innerHTML = '<input placeholder="Cerca cliente" />';
    expect(resolveTranslationKey(host.firstElementChild, registry)).toMatchObject({
      key: 'CRM.SEARCH',
      attribute: 'placeholder',
    });
  });

  it('never resolves the editor interface itself', () => {
    registry.record('Salva', 'I18N_CUSTOMIZER.DRAWER.SAVE');
    host.innerHTML = '<div data-translation-editor><button>Salva</button></div>';
    expect(resolveTranslationKey(host.querySelector('button'), registry)).toBeNull();
  });

  it('returns null for text that was not produced by a translation', () => {
    host.innerHTML = '<p>Mario Rossi</p>';
    expect(resolveTranslationKey(host.firstElementChild, registry)).toBeNull();
  });
});
