import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { I18nCustomizerApiService } from '../../api/i18n-customizer-api.service';
import { AuthStore } from '../../auth/auth.store';
import { I18nService } from '../i18n.service';
import type { BundleMetadata, CustomizerLocale } from './customizer.models';
import { localeCodeOfDictionaryKey } from './customizer.models';
import { resolveTranslationKey, ResolvedTranslation } from './element-key-resolver';
import { TranslationRenderRegistry } from './translation-render-registry';

/** The roles that may customise the texts of the company (TranslationPolicy of the API). */
export const TRANSLATION_EDITOR_ROLES: readonly string[] = ['owner', 'admin', 'erp_consultant'];

export type InspectedStatus = 'default' | 'overridden' | 'protected';

/** The element under the mouse in inspection mode: where to draw the box, and what to say in the badge. */
export interface InspectedTarget {
  readonly key: string;
  readonly attribute: string | null;
  readonly status: InspectedStatus;
  readonly rect: {
    readonly top: number;
    readonly left: number;
    readonly width: number;
    readonly height: number;
  };
}

/**
 * The in-context visual translation editor: in inspection mode (toolbar pill, header button or Alt + Shift + I) every translatable
 * element is highlighted on hover with its key and its status, and a click opens the editor drawer; Alt + Shift + Click does the same
 * at any time. The click is intercepted (no navigation, no action of the element). Only the administrators of the company can use it.
 * Keys are found through the registry of rendered texts: the DOM is never instrumented.
 */
@Service()
export class TranslationInspectorService {
  private readonly document = inject(DOCUMENT);
  private readonly auth = inject(AuthStore);
  private readonly api = inject(I18nCustomizerApiService);
  private readonly i18n = inject(I18nService);
  private readonly registry = inject(TranslationRenderRegistry);

  /** True while the inspection mode is on. */
  readonly active = signal(false);
  /** The element under the mouse in inspection mode. */
  readonly hovered = signal<InspectedTarget | null>(null);
  /** The key open in the editor drawer; null when the drawer is closed. */
  readonly editorKey = signal<string | null>(null);
  /** The customised and protected texts of the company, for the status of the highlighted elements. */
  readonly metadata = signal<Readonly<Record<string, BundleMetadata>>>({});

  /** Only owners, administrators and ERP consultants can edit the texts. */
  readonly canEdit = computed(() =>
    this.auth.activeRoles().some((role) => TRANSLATION_EDITOR_ROLES.includes(role.toLowerCase())),
  );

  private attached = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.detach());
  }

  /** Starts listening to the document: the keyboard shortcut, the mouse and the intercepted clicks. */
  attach(): void {
    if (this.attached) {
      return;
    }
    this.attached = true;
    this.document.addEventListener('keydown', this.onKeydown, true);
    this.document.addEventListener('click', this.onClick, true);
    this.document.addEventListener('mousedown', this.onPointer, true);
    this.document.addEventListener('mouseup', this.onPointer, true);
    this.document.addEventListener('mousemove', this.onMouseMove, true);
    this.document.addEventListener('scroll', this.clearHover, true);
  }

  detach(): void {
    if (!this.attached) {
      return;
    }
    this.attached = false;
    this.document.removeEventListener('keydown', this.onKeydown, true);
    this.document.removeEventListener('click', this.onClick, true);
    this.document.removeEventListener('mousedown', this.onPointer, true);
    this.document.removeEventListener('mouseup', this.onPointer, true);
    this.document.removeEventListener('mousemove', this.onMouseMove, true);
    this.document.removeEventListener('scroll', this.clearHover, true);
  }

  toggle(): void {
    if (this.active()) {
      this.deactivate();
    } else {
      this.activate();
    }
  }

  activate(): void {
    if (!this.canEdit()) {
      return;
    }
    this.active.set(true);
    void this.refreshMetadata();
  }

  deactivate(): void {
    this.active.set(false);
    this.hovered.set(null);
  }

  openEditor(key: string): void {
    if (this.canEdit()) {
      this.editorKey.set(key);
    }
  }

  closeEditor(): void {
    this.editorKey.set(null);
  }

  /** Loads the customised and protected texts of the active locale; a failure only loses the colour of the badge. */
  async refreshMetadata(): Promise<void> {
    const locale = this.activeLocaleCode();
    if (locale === null) {
      return;
    }
    try {
      const response = await firstValueFrom(this.api.getBundleMetadata(locale));
      this.metadata.set(response.data.metadata ?? {});
    } catch {
      this.metadata.set({});
    }
  }

  /** After a save or a reset: the dictionaries in memory are revalidated by ETag (delta or 304), so the open page re-renders. */
  async revalidateLoadedDictionaries(): Promise<void> {
    const loaded = this.i18n.loadedLanguages();
    await Promise.all(loaded.map((lang) => this.i18n.revalidate(lang)));
  }

  statusOf(key: string): InspectedStatus {
    const entry = this.metadata()[key];
    if (entry?.isFiscalProtected) {
      return 'protected';
    }
    return entry?.isOverridden ? 'overridden' : 'default';
  }

  /** The customizer locale the interface is shown in; null for a plain language (no regional variant yet). */
  activeLocaleCode(): CustomizerLocale | null {
    return localeCodeOfDictionaryKey(this.i18n.dictionaryLocale());
  }

  /** The key behind an element of the page, for the click handler and the tests. */
  resolve(target: EventTarget | null): ResolvedTranslation | null {
    return target instanceof Element ? resolveTranslationKey(target, this.registry) : null;
  }

  private readonly onKeydown = (event: KeyboardEvent): void => {
    if (event.altKey && event.shiftKey && event.code === 'KeyI') {
      if (this.canEdit()) {
        event.preventDefault();
        event.stopPropagation();
        this.toggle();
      }
      return;
    }

    if (event.key === 'Escape' && this.active() && this.editorKey() === null) {
      this.deactivate();
    }
  };

  /** Whether a pointer event is for the editor: Alt + Shift at any time, any click in inspection mode. */
  private intercepts(event: MouseEvent): boolean {
    return this.canEdit() && ((event.altKey && event.shiftKey) || this.active());
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (!this.intercepts(event)) {
      return;
    }
    const resolved = this.resolve(event.target);
    if (resolved === null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    this.openEditor(resolved.key);
  };

  /** Mouse down and up of an intercepted element are swallowed too: NG-ZORRO opens menus and dropdowns on them. */
  private readonly onPointer = (event: MouseEvent): void => {
    if (this.intercepts(event) && this.resolve(event.target) !== null) {
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
  };

  private readonly onMouseMove = (event: MouseEvent): void => {
    if (!this.active() || !this.canEdit()) {
      return;
    }
    const resolved = this.resolve(event.target);
    if (resolved === null) {
      this.hovered.set(null);
      return;
    }
    const box = resolved.element.getBoundingClientRect();
    this.hovered.set({
      key: resolved.key,
      attribute: resolved.attribute,
      status: this.statusOf(resolved.key),
      rect: { top: box.top, left: box.left, width: box.width, height: box.height },
    });
  };

  private readonly clearHover = (): void => {
    if (this.hovered() !== null) {
      this.hovered.set(null);
    }
  };
}
