import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Clipboard } from '@angular/cdk/clipboard';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { I18nCustomizerApiService } from '@core/api/i18n-customizer-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import {
  CUSTOMIZER_LOCALES,
  CustomizerLocale,
  DictionaryEntry,
  OverrideInput,
} from '@core/i18n/customizer/customizer.models';
import {
  PlaceholderValidation,
  placeholderErrorKey,
  validatePlaceholders,
} from '@core/i18n/customizer/placeholder-validator';
import { TranslationInspectorService } from '@core/i18n/customizer/translation-inspector.service';
import { TranslatePipe } from '@shared/pipes/translate.pipe';

type Drafts = Readonly<Record<CustomizerLocale, string>>;

const MAX_LENGTH = 5000;

function emptyDrafts(): Drafts {
  return { 'it-CH': '', 'it-IT': '', 'de-CH': '', 'fr-CH': '', 'en-US': '' };
}

/**
 * The In-Context Translation Editor: a drawer with the technical key, the system text and one input per locale (it-CH, it-IT, de-CH,
 * fr-CH, en-US), the placeholders of the system text as clickable chips, the live placeholder validation (Save stays disabled while a
 * text is invalid) and the fiscal protection banner (statutory text: read only; fiscal label: needs an acknowledgement).
 * "Save and apply live" saves the changed locales and revalidates the dictionary, so the page re-renders at once.
 */
@Component({
  selector: 'app-translation-editor-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTabsModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzWidth]="560"
      nzPlacement="right"
      [nzTitle]="'I18N_CUSTOMIZER.DRAWER.TITLE' | translate"
      [nzMask]="false"
      [nzMaskClosable]="false"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        <div class="editor" data-translation-editor data-testid="translation-editor">
          @if (loading()) {
            <nz-spin nzSimple></nz-spin>
          } @else if (loadFailed()) {
            <nz-alert
              nzType="error"
              nzShowIcon
              [nzMessage]="'I18N_CUSTOMIZER.DRAWER.LOAD_ERROR' | translate"
            ></nz-alert>
          } @else if (entry(); as current) {
            <dl class="meta">
              <dt>{{ 'I18N_CUSTOMIZER.DRAWER.RESOURCE_KEY' | translate }}</dt>
              <dd>
                <code data-testid="resource-key">{{ current.resource_key }}</code>
                <button
                  nz-button
                  nzSize="small"
                  nzType="link"
                  type="button"
                  data-testid="copy-key"
                  (click)="copyKey(current.resource_key)"
                >
                  {{ 'I18N_CUSTOMIZER.DRAWER.COPY_KEY' | translate }}
                </button>
              </dd>
              <dt>{{ 'I18N_CUSTOMIZER.DRAWER.MODULE_SCOPE' | translate }}</dt>
              <dd>
                <nz-tag data-testid="module-scope">{{ current.module_scope }}</nz-tag>
              </dd>
            </dl>

            @if (current.protection_mode === 'BLOCK') {
              <nz-alert
                class="banner"
                data-testid="fiscal-block"
                nzType="error"
                nzShowIcon
                [nzMessage]="'I18N_CUSTOMIZER.FISCAL.BLOCK_TITLE' | translate"
                [nzDescription]="'I18N_CUSTOMIZER.FISCAL.BLOCK_BODY' | translate"
              ></nz-alert>
            } @else if (current.protection_mode === 'WARN') {
              <nz-alert
                class="banner"
                data-testid="fiscal-warn"
                nzType="warning"
                nzShowIcon
                [nzMessage]="'I18N_CUSTOMIZER.FISCAL.WARN_TITLE' | translate"
                [nzDescription]="'I18N_CUSTOMIZER.FISCAL.WARN_BODY' | translate"
              ></nz-alert>
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label
                nz-checkbox
                class="ack"
                data-testid="fiscal-ack"
                [ngModel]="acknowledged()"
                (ngModelChange)="acknowledged.set($event)"
              >
                {{ 'I18N_CUSTOMIZER.FISCAL.ACK_LABEL' | translate }}
              </label>
            }

            @if (current.placeholders.length > 0) {
              <section class="placeholders" data-testid="placeholders">
                <h4>{{ 'I18N_CUSTOMIZER.DRAWER.PLACEHOLDERS' | translate }}</h4>
                @for (placeholder of current.placeholders; track placeholder.token) {
                  <nz-tag
                    class="chip"
                    nzColor="blue"
                    role="button"
                    tabindex="0"
                    [attr.title]="
                      'I18N_CUSTOMIZER.DRAWER.INSERT_PLACEHOLDER'
                        | translate: { placeholder: placeholder.token }
                    "
                    (click)="insertPlaceholder(placeholder.token)"
                    (keydown.enter)="insertPlaceholder(placeholder.token)"
                  >
                    {{ placeholder.token }}
                  </nz-tag>
                }
              </section>
            }

            <nz-tabs
              [nzSelectedIndex]="activeIndex()"
              (nzSelectedIndexChange)="activeIndex.set($event)"
              data-testid="locale-tabs"
            >
              @for (locale of locales; track locale) {
                <nz-tab [nzTitle]="tabTitle(locale)">
                  <label class="field-label" [attr.for]="inputId(locale)">{{
                    'I18N_CUSTOMIZER.DRAWER.SYSTEM_DEFAULT' | translate
                  }}</label>
                  <p class="system" [attr.data-testid]="'system-' + locale">
                    {{ systemOf(locale) }}
                  </p>

                  <label class="field-label" [attr.for]="inputId(locale)">{{
                    'I18N_CUSTOMIZER.DRAWER.CUSTOM_VALUE' | translate
                  }}</label>
                  <textarea
                    nz-input
                    rows="4"
                    [id]="inputId(locale)"
                    [attr.data-testid]="'input-' + locale"
                    [attr.maxlength]="maxLength"
                    [placeholder]="'I18N_CUSTOMIZER.DRAWER.EMPTY_HINT' | translate"
                    [disabled]="current.protection_mode === 'BLOCK'"
                    [ngModel]="drafts()[locale]"
                    (ngModelChange)="setDraft(locale, $event)"
                    (focus)="activeIndex.set(locales.indexOf(locale))"
                  ></textarea>

                  @for (message of messagesOf(locale); track message) {
                    <p class="error" role="alert" [attr.data-testid]="'error-' + locale">
                      {{ message }}
                    </p>
                  }
                </nz-tab>
              }
            </nz-tabs>

            <div class="actions">
              <button
                nz-button
                nzType="primary"
                type="button"
                data-testid="save"
                [disabled]="!canSave()"
                [nzLoading]="saving()"
                (click)="save()"
              >
                {{ 'I18N_CUSTOMIZER.DRAWER.SAVE' | translate }}
              </button>
              <button
                nz-button
                nzDanger
                type="button"
                data-testid="reset"
                nz-popconfirm
                [nzPopconfirmTitle]="'I18N_CUSTOMIZER.DRAWER.RESET_CONFIRM' | translate"
                [nzOkText]="'I18N_CUSTOMIZER.DRAWER.CONFIRM_YES' | translate"
                [nzCancelText]="'I18N_CUSTOMIZER.DRAWER.CONFIRM_NO' | translate"
                (nzOnConfirm)="reset()"
                [disabled]="!current.is_overridden || saving()"
              >
                {{ 'I18N_CUSTOMIZER.DRAWER.RESET' | translate }}
              </button>
              <button nz-button type="button" data-testid="close" (click)="close()">
                {{ 'I18N_CUSTOMIZER.DRAWER.CLOSE' | translate }}
              </button>
            </div>
          }
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .editor {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .meta {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 12px;
      margin: 0;
    }
    .meta dt {
      color: var(--ant-color-text-secondary, #666);
    }
    .meta dd {
      margin: 0;
    }
    .banner {
      margin-top: 4px;
    }
    .placeholders h4 {
      margin: 0 0 6px;
    }
    .chip {
      cursor: pointer;
      font-family: monospace;
    }
    .field-label {
      display: block;
      margin: 8px 0 2px;
      font-weight: 600;
    }
    .system {
      margin: 0 0 8px;
      padding: 8px;
      border-radius: 6px;
      background: var(--ant-color-fill-quaternary, #fafafa);
      white-space: pre-wrap;
    }
    .error {
      margin: 4px 0 0;
      color: var(--ant-color-error, #cf1322);
    }
    .actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 8px;
    }
  `,
})
export class TranslationEditorDrawerComponent {
  private readonly inspector = inject(TranslationInspectorService);
  private readonly api = inject(I18nCustomizerApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);
  private readonly clipboard = inject(Clipboard);

  readonly locales = CUSTOMIZER_LOCALES;
  readonly maxLength = MAX_LENGTH;

  readonly open = computed(() => this.inspector.editorKey() !== null);
  readonly entry = signal<DictionaryEntry | null>(null);
  readonly drafts = signal<Drafts>(emptyDrafts());
  readonly loading = signal(false);
  readonly loadFailed = signal(false);
  readonly saving = signal(false);
  readonly acknowledged = signal(false);
  readonly activeIndex = signal(0);
  private readonly serverMessages = signal<Readonly<Partial<Record<CustomizerLocale, string>>>>({});

  /** The locales whose text differs from the stored one: what a save sends. */
  readonly dirtyLocales = computed<CustomizerLocale[]>(() => {
    const current = this.entry();
    if (current === null) {
      return [];
    }
    return this.locales.filter(
      (locale) => this.normalise(this.drafts()[locale]) !== this.storedOf(current, locale),
    );
  });

  /** The placeholder validation of every changed, non-empty text against the system text of its locale. */
  readonly validations = computed<
    Readonly<Partial<Record<CustomizerLocale, PlaceholderValidation>>>
  >(() => {
    const result: Partial<Record<CustomizerLocale, PlaceholderValidation>> = {};
    for (const locale of this.dirtyLocales()) {
      const draft = this.normalise(this.drafts()[locale]);
      if (draft !== '') {
        result[locale] = validatePlaceholders(this.systemOf(locale), draft);
      }
    }
    return result;
  });

  readonly canSave = computed(() => {
    const current = this.entry();
    if (
      current === null ||
      this.saving() ||
      current.protection_mode === 'BLOCK' ||
      this.dirtyLocales().length === 0
    ) {
      return false;
    }
    if (current.protection_mode === 'WARN' && !this.acknowledged()) {
      return false;
    }
    return Object.values(this.validations()).every((validation) => validation?.valid !== false);
  });

  constructor() {
    effect(() => {
      const key = this.inspector.editorKey();
      untracked(() => {
        if (key === null) {
          this.entry.set(null);
          return;
        }
        void this.load(key);
      });
    });
  }

  close(): void {
    this.inspector.closeEditor();
  }

  inputId(locale: CustomizerLocale): string {
    return `i18n-draft-${locale}`;
  }

  tabTitle(locale: CustomizerLocale): string {
    const overridden = this.entry()?.locales[locale]?.is_overridden === true;
    return overridden ? `${locale} •` : locale;
  }

  systemOf(locale: CustomizerLocale): string {
    return this.entry()?.locales[locale]?.system ?? '';
  }

  setDraft(locale: CustomizerLocale, value: string): void {
    this.drafts.update((drafts) => ({ ...drafts, [locale]: value }));
    this.serverMessages.update((messages) => ({ ...messages, [locale]: undefined }));
  }

  /** The inline errors of a locale: the placeholder validation (live) and the answer of the server. */
  messagesOf(locale: CustomizerLocale): string[] {
    const messages: string[] = [];
    const validation = this.validations()[locale];
    for (const error of validation?.errors ?? []) {
      messages.push(
        this.i18n.translate(placeholderErrorKey(error.code), {
          placeholder: error.placeholder ?? '',
        }),
      );
    }
    if (this.normalise(this.drafts()[locale]).length > MAX_LENGTH) {
      messages.push(
        this.i18n.translate('I18N_CUSTOMIZER.VALIDATION.TOO_LONG', { max: MAX_LENGTH }),
      );
    }
    const server = this.serverMessages()[locale];
    if (server) {
      messages.push(server);
    }
    return messages;
  }

  /** Inserts a placeholder of the system text into the text of the locale being edited, at the cursor. */
  insertPlaceholder(token: string): void {
    const locale = this.locales[this.activeIndex()] ?? this.locales[0];
    const textarea =
      typeof document === 'undefined'
        ? null
        : (document.getElementById(this.inputId(locale)) as HTMLTextAreaElement | null);
    const draft = this.drafts()[locale];
    const start = textarea?.selectionStart ?? draft.length;
    const end = textarea?.selectionEnd ?? draft.length;
    this.setDraft(locale, `${draft.slice(0, start)}${token}${draft.slice(end)}`);
  }

  copyKey(key: string): void {
    if (this.clipboard.copy(key)) {
      this.message.success(this.i18n.translate('I18N_CUSTOMIZER.DRAWER.COPIED'));
    }
  }

  /** Saves the changed locales (an empty text goes back to the system text) and applies them to the page at once. */
  async save(): Promise<void> {
    const current = this.entry();
    if (current === null || !this.canSave()) {
      return;
    }

    const overrides: OverrideInput[] = [];
    const resets: CustomizerLocale[] = [];

    for (const locale of this.dirtyLocales()) {
      const draft = this.normalise(this.drafts()[locale]);
      if (draft === '') {
        resets.push(locale);
      } else {
        overrides.push({ resource_key: current.resource_key, locale_code: locale, value: draft });
      }
    }

    this.saving.set(true);
    try {
      if (overrides.length > 0) {
        await firstValueFrom(this.api.saveOverrides(overrides, this.acknowledged()));
      }
      if (resets.length > 0) {
        await firstValueFrom(
          this.api.resetOverrides({ keys: [current.resource_key], locale_codes: resets }),
        );
      }
      await this.applyLive(current.resource_key);
      this.message.success(this.i18n.translate('I18N_CUSTOMIZER.DRAWER.SAVED'));
    } catch (error) {
      this.showServerError(error, overrides);
    } finally {
      this.saving.set(false);
    }
  }

  /** "Reset to system default": every locale of the key goes back to the system text and the page shows it at once. */
  async reset(): Promise<void> {
    const current = this.entry();
    if (current === null) {
      return;
    }

    this.saving.set(true);
    try {
      await firstValueFrom(this.api.resetOverrides({ keys: [current.resource_key] }));
      await this.applyLive(current.resource_key);
      this.message.success(this.i18n.translate('I18N_CUSTOMIZER.DRAWER.RESET_DONE'));
    } catch {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.DRAWER.SAVE_ERROR'));
    } finally {
      this.saving.set(false);
    }
  }

  private async applyLive(key: string): Promise<void> {
    // The loaded dictionaries are revalidated by ETag: a delta (or a 304) answers, and the open page re-renders from the signal.
    await this.inspector.revalidateLoadedDictionaries();
    void this.inspector.refreshMetadata();
    await this.load(key);
  }

  private async load(key: string): Promise<void> {
    this.loading.set(this.entry()?.resource_key !== key);
    this.loadFailed.set(false);
    this.acknowledged.set(false);
    try {
      const response = await firstValueFrom(this.api.getEntry(key));
      const found = response.data[0] ?? null;
      if (found === null) {
        throw new Error('Unknown key');
      }
      this.entry.set(found);
      this.drafts.set(this.draftsOf(found));
      this.serverMessages.set({});
    } catch {
      this.entry.set(null);
      this.loadFailed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private showServerError(error: unknown, overrides: readonly OverrideInput[]): void {
    const messages: Partial<Record<CustomizerLocale, string>> = {};
    if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500) {
      const rejected =
        (
          error.error as {
            rejected?: { locale_code: CustomizerLocale; reason: string | null }[];
          } | null
        )?.rejected ?? [];
      for (const row of rejected) {
        messages[row.locale_code] = this.i18n.translate(
          'I18N_CUSTOMIZER.VALIDATION.SERVER_REJECTED',
          {
            reason: this.i18n.translate(
              `I18N_CUSTOMIZER.REASON.${(row.reason ?? 'invalid_placeholders').toUpperCase()}`,
            ),
          },
        );
      }
    }
    this.serverMessages.set(messages);
    if (Object.keys(messages).length === 0 || overrides.length === 0) {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.DRAWER.SAVE_ERROR'));
    }
  }

  private draftsOf(entry: DictionaryEntry): Drafts {
    const drafts = { ...emptyDrafts() };
    for (const locale of this.locales) {
      drafts[locale] = this.storedOf(entry, locale);
    }
    return drafts;
  }

  /** The text of the company for a locale, empty when it uses the system text. */
  private storedOf(entry: DictionaryEntry, locale: CustomizerLocale): string {
    return entry.locales[locale]?.custom ?? '';
  }

  private normalise(text: string): string {
    return text.trim();
  }
}
