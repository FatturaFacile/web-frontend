import {
  normaliseText,
  TRANSLATED_ATTRIBUTES,
  TranslationRenderRegistry,
} from './translation-render-registry';

/** What the editor needs about the translatable thing under the mouse. */
export interface ResolvedTranslation {
  /** The translation key behind the text. */
  readonly key: string;
  /** The element that shows the text: the one to highlight. */
  readonly element: Element;
  /** The attribute that holds the text (`placeholder`, `title`, ...), null when it is the text of the element itself. */
  readonly attribute: string | null;
}

/** How many ancestors of the target are looked at: a click usually lands on an icon or a span inside the translated element. */
const MAX_ANCESTORS = 5;

/** Elements the editor never inspects: its own interface. */
const IGNORED_SELECTOR =
  '[data-translation-editor], .ant-drawer, .ant-modal-root, .ant-message, .ant-notification';

/** The text an element shows by itself: its direct text nodes, without the text of its children. */
export function ownText(element: Element): string {
  let text = '';
  for (const node of Array.from(element.childNodes)) {
    if (node.nodeType === 3 /* TEXT_NODE */) {
      text += node.textContent ?? '';
    }
  }
  return normaliseText(text);
}

/**
 * Finds the translation key behind an element: the target and its nearest ancestors are checked for an attribute or a text the
 * registry knows. The attributes win over the text (a button with an icon and a `title`), the nearest element wins over its ancestors.
 */
export function resolveTranslationKey(
  target: Element | null,
  registry: TranslationRenderRegistry,
): ResolvedTranslation | null {
  let element: Element | null = target;

  for (let depth = 0; element !== null && depth <= MAX_ANCESTORS; depth++) {
    if (element.matches(IGNORED_SELECTOR) || element.closest(IGNORED_SELECTOR) !== null) {
      return null;
    }

    const text = ownText(element);
    const fromText = text === '' ? null : registry.resolve(text);

    if (fromText !== null) {
      return { key: fromText, element, attribute: null };
    }

    for (const attribute of TRANSLATED_ATTRIBUTES) {
      const value = element.getAttribute(attribute);
      const fromAttribute = value === null || value.trim() === '' ? null : registry.resolve(value);

      if (fromAttribute !== null) {
        return { key: fromAttribute, element, attribute };
      }
    }

    // A single text child inside a wrapper (`<button><span>Save</span></button>`): the wrapper is what is highlighted.
    if (text === '' && element.children.length === 1) {
      const inner = ownText(element.children[0]);
      const fromInner = inner === '' ? null : registry.resolve(inner);

      if (fromInner !== null) {
        return { key: fromInner, element, attribute: null };
      }
    }

    element = element.parentElement;
  }

  return null;
}
