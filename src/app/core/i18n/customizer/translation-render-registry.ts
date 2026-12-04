import { Service } from '@angular/core';

/** Above this many texts the registry starts again: the screen on display is rendered again within a change detection. */
const MAX_ENTRIES = 40000;

/** The attributes of an element that carry text the translate pipe produced. */
export const TRANSLATED_ATTRIBUTES = [
  'placeholder',
  'title',
  'aria-label',
  'alt',
  'nztitle',
  'nzplaceholder',
  'label',
] as const;

/**
 * Provenance of the rendered texts: every text the translation service hands to a template is registered with its key, so the visual
 * editor can find the key behind the text under the mouse without touching the DOM (no wrapper element, no marker characters, so flex and
 * grid boxes, NG-ZORRO buttons, table headers and menu items render exactly as before). The interpolated text of a key with parameters
 * is registered as rendered ("3 fatture"), which is what the DOM holds.
 */
@Service()
export class TranslationRenderRegistry {
  private readonly keysByText = new Map<string, string>();

  record(text: string, key: string): void {
    if (text === '' || text === key) {
      return;
    }
    if (this.keysByText.size >= MAX_ENTRIES) {
      this.keysByText.clear();
    }
    this.keysByText.set(normaliseText(text), key);
  }

  /** The key a rendered text was produced from, or null. */
  resolve(text: string): string | null {
    return this.keysByText.get(normaliseText(text)) ?? null;
  }

  get size(): number {
    return this.keysByText.size;
  }

  clear(): void {
    this.keysByText.clear();
  }
}

/** Whitespace of the DOM (indentation, line breaks) is not part of a translation. */
export function normaliseText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
