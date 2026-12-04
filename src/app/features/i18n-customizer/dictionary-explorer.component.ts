import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { I18nCustomizerApiService } from '@core/api/i18n-customizer-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import {
  CUSTOMIZER_LOCALES,
  CustomizerLocale,
  DictionaryEntry,
  EntriesMeta,
  EntryLocale,
} from '@core/i18n/customizer/customizer.models';
import {
  PlaceholderValidation,
  placeholderErrorKey,
  validatePlaceholders,
} from '@core/i18n/customizer/placeholder-validator';
import { TranslationInspectorService } from '@core/i18n/customizer/translation-inspector.service';
import { TranslatePipe } from '@shared/pipes/translate.pipe';

/**
 * Dictionary explorer: every key of the dictionary with the text of the chosen locale, filterable by module, locale, "customised
 * only" and "fiscally protected only". A text is edited in place (the placeholders are validated as you type); keys, modules or the
 * whole company can be reset to the system texts. Statutory texts are read only; fiscal labels are edited from the drawer, where the
 * acknowledgement is asked.
 */
@Component({
  selector: 'app-dictionary-explorer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzPaginationModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <div
      class="filters"
      style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px"
    >
      <input
        nz-input
        style="width: 260px"
        [placeholder]="'I18N_CUSTOMIZER.ADMIN.SEARCH' | translate"
        [ngModel]="search()"
        (ngModelChange)="search.set($event)"
        (keydown.enter)="reload(1)"
      />
      <nz-select
        style="width: 200px"
        [ngModel]="module()"
        (ngModelChange)="module.set($event ?? ''); reload(1)"
        nzAllowClear
        [nzPlaceHolder]="'I18N_CUSTOMIZER.ADMIN.FILTER_MODULE' | translate"
      >
        @for (name of meta()?.modules ?? []; track name) {
          <nz-option [nzValue]="name" [nzLabel]="name" />
        }
      </nz-select>
      <nz-select
        style="width: 120px"
        [ngModel]="locale()"
        (ngModelChange)="locale.set($event); reload(1)"
        [nzPlaceHolder]="'I18N_CUSTOMIZER.ADMIN.FILTER_LOCALE' | translate"
      >
        @for (code of locales; track code) {
          <nz-option [nzValue]="code" [nzLabel]="code" />
        }
      </nz-select>
      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
      <label
        nz-checkbox
        [ngModel]="overriddenOnly()"
        (ngModelChange)="overriddenOnly.set($event); reload(1)"
      >
        {{ 'I18N_CUSTOMIZER.ADMIN.FILTER_OVERRIDDEN' | translate }}
      </label>
      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
      <label
        nz-checkbox
        [ngModel]="fiscalOnly()"
        (ngModelChange)="fiscalOnly.set($event); reload(1)"
      >
        {{ 'I18N_CUSTOMIZER.ADMIN.FILTER_FISCAL' | translate }}
      </label>
      <span style="flex: 1"></span>
      @if (module()) {
        <button
          nz-button
          nzDanger
          nz-popconfirm
          [nzPopconfirmTitle]="'I18N_CUSTOMIZER.ADMIN.RESET_MODULE_CONFIRM' | translate"
          (nzOnConfirm)="resetModule()"
        >
          {{ 'I18N_CUSTOMIZER.ADMIN.RESET_MODULE' | translate }}
        </button>
      }
      <button
        nz-button
        nzDanger
        nz-popconfirm
        [nzPopconfirmTitle]="'I18N_CUSTOMIZER.ADMIN.RESET_ALL_CONFIRM' | translate"
        (nzOnConfirm)="resetAll()"
      >
        {{ 'I18N_CUSTOMIZER.ADMIN.RESET_ALL' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="loading()">
      <nz-table
        #table
        [nzData]="entries()"
        [nzShowPagination]="false"
        nzSize="small"
        [nzNoResult]="'I18N_CUSTOMIZER.ADMIN.EMPTY' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'I18N_CUSTOMIZER.ADMIN.COL_KEY' | translate }}</th>
            <th>{{ 'I18N_CUSTOMIZER.ADMIN.COL_MODULE' | translate }}</th>
            <th>{{ locale() }}</th>
            <th>{{ 'I18N_CUSTOMIZER.ADMIN.COL_STATUS' | translate }}</th>
            <th>{{ 'I18N_CUSTOMIZER.ADMIN.COL_ACTIONS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (entry of table.data; track entry.resource_key) {
            <tr>
              <td>
                <code>{{ entry.resource_key }}</code>
              </td>
              <td>{{ entry.module_scope }}</td>
              <td style="min-width: 320px">
                @if (editing() === entry.resource_key) {
                  <input nz-input [ngModel]="draft()" (ngModelChange)="draft.set($event)" />
                  @for (message of draftErrors(entry); track message) {
                    <div style="color: var(--ant-color-error, #ff4d4f); font-size: 12px">
                      {{ message }}
                    </div>
                  }
                } @else {
                  {{ effectiveOf(entry) }}
                }
              </td>
              <td>
                <nz-tag [nzColor]="statusColor(entry)">{{ statusKey(entry) | translate }}</nz-tag>
                @if (entry.is_fiscal_protected) {
                  <nz-tag nzColor="red">
                    {{
                      (entry.protection_mode === 'BLOCK'
                        ? 'I18N_CUSTOMIZER.ADMIN.PROTECTED_BLOCK'
                        : 'I18N_CUSTOMIZER.ADMIN.PROTECTED_WARN'
                      ) | translate
                    }}
                  </nz-tag>
                }
              </td>
              <td>
                @if (editing() === entry.resource_key) {
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="small"
                    [disabled]="!canSave(entry)"
                    (click)="saveRow(entry)"
                  >
                    {{ 'I18N_CUSTOMIZER.ADMIN.SAVE_ROW' | translate }}
                  </button>
                  <button nz-button nzSize="small" (click)="editing.set(null)">
                    {{ 'I18N_CUSTOMIZER.DRAWER.CLOSE' | translate }}
                  </button>
                } @else {
                  <button nz-button nzSize="small" (click)="startEdit(entry)">
                    {{ 'I18N_CUSTOMIZER.ADMIN.EDIT' | translate }}
                  </button>
                  @if (entry.is_overridden) {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'I18N_CUSTOMIZER.ADMIN.RESET_KEY_CONFIRM' | translate"
                      (nzOnConfirm)="resetKey(entry)"
                    >
                      {{ 'I18N_CUSTOMIZER.ADMIN.RESET_KEY' | translate }}
                    </button>
                  }
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    @if (meta(); as paging) {
      <div
        style="display: flex; justify-content: space-between; align-items: center; margin-top: 12px"
      >
        <span>{{ 'I18N_CUSTOMIZER.ADMIN.TOTAL' | translate: { total: paging.total } }}</span>
        <nz-pagination
          [nzPageIndex]="paging.current_page"
          [nzPageSize]="paging.per_page"
          [nzTotal]="paging.total"
          (nzPageIndexChange)="reload($event)"
        />
      </div>
    }
  `,
})
export class DictionaryExplorerComponent implements OnInit {
  private readonly api = inject(I18nCustomizerApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);
  private readonly inspector = inject(TranslationInspectorService);

  readonly locales = CUSTOMIZER_LOCALES;
  readonly entries = signal<readonly DictionaryEntry[]>([]);
  readonly meta = signal<EntriesMeta | null>(null);
  readonly loading = signal(false);
  readonly search = signal('');
  readonly module = signal('');
  readonly locale = signal<CustomizerLocale>(this.inspector.activeLocaleCode() ?? 'en-US');
  readonly overriddenOnly = signal(false);
  readonly fiscalOnly = signal(false);
  readonly editing = signal<string | null>(null);
  readonly draft = signal('');

  private readonly pageSize = 25;
  readonly hasFilters = computed(
    () =>
      this.search() !== '' || this.module() !== '' || this.overriddenOnly() || this.fiscalOnly(),
  );

  ngOnInit(): void {
    void this.reload(1);
  }

  async reload(page: number): Promise<void> {
    this.loading.set(true);
    try {
      const response = await firstValueFrom(
        this.api.listEntries({
          search: this.search(),
          module_scope: this.module(),
          locale: this.locale(),
          overridden_only: this.overriddenOnly(),
          fiscal_protected: this.fiscalOnly(),
          page,
          per_page: this.pageSize,
        }),
      );
      this.entries.set(response.data);
      this.meta.set(response.meta);
    } catch {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.ADMIN.LOAD_ERROR'));
    } finally {
      this.loading.set(false);
    }
  }

  localeEntry(entry: DictionaryEntry): EntryLocale | undefined {
    return entry.locales[this.locale()];
  }

  effectiveOf(entry: DictionaryEntry): string {
    return this.localeEntry(entry)?.effective ?? '';
  }

  statusKey(entry: DictionaryEntry): string {
    switch (this.localeEntry(entry)?.origin) {
      case 'override':
        return 'I18N_CUSTOMIZER.ADMIN.STATUS_OVERRIDE';
      case 'preset':
        return 'I18N_CUSTOMIZER.ADMIN.STATUS_PRESET';
      case 'legacy':
        return 'I18N_CUSTOMIZER.ADMIN.STATUS_LEGACY';
      default:
        return 'I18N_CUSTOMIZER.ADMIN.STATUS_SYSTEM';
    }
  }

  statusColor(entry: DictionaryEntry): string {
    const origin = this.localeEntry(entry)?.origin;
    return origin === 'override' ? 'orange' : origin === 'preset' ? 'blue' : 'default';
  }

  startEdit(entry: DictionaryEntry): void {
    if (entry.is_fiscal_protected) {
      // Protected texts (read only or with an acknowledgement) are edited from the drawer, which carries the fiscal banner.
      this.inspector.openEditor(entry.resource_key);
      return;
    }
    this.draft.set(this.effectiveOf(entry));
    this.editing.set(entry.resource_key);
  }

  private validation(entry: DictionaryEntry): PlaceholderValidation {
    return validatePlaceholders(this.localeEntry(entry)?.system ?? '', this.draft());
  }

  draftErrors(entry: DictionaryEntry): string[] {
    return this.validation(entry).errors.map((error) =>
      this.i18n.translate(placeholderErrorKey(error.code), {
        placeholder: error.placeholder ?? '',
      }),
    );
  }

  canSave(entry: DictionaryEntry): boolean {
    return this.validation(entry).valid && this.draft() !== this.effectiveOf(entry);
  }

  async saveRow(entry: DictionaryEntry): Promise<void> {
    try {
      await firstValueFrom(
        this.api.saveOverrides(
          [{ resource_key: entry.resource_key, locale_code: this.locale(), value: this.draft() }],
          false,
        ),
      );
      this.message.success(this.i18n.translate('I18N_CUSTOMIZER.ADMIN.SAVED'));
      this.editing.set(null);
      await this.afterChange();
    } catch {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.ADMIN.SAVE_ERROR'));
    }
  }

  resetKey(entry: DictionaryEntry): Promise<void> {
    return this.reset({ keys: [entry.resource_key], locale_codes: [this.locale()] });
  }

  resetModule(): Promise<void> {
    return this.reset({ module_scope: this.module() });
  }

  resetAll(): Promise<void> {
    return this.reset({ all: true });
  }

  private async reset(
    request: Parameters<I18nCustomizerApiService['resetOverrides']>[0],
  ): Promise<void> {
    try {
      await firstValueFrom(this.api.resetOverrides(request));
      this.message.success(this.i18n.translate('I18N_CUSTOMIZER.ADMIN.RESET_DONE'));
      await this.afterChange();
    } catch {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.ADMIN.SAVE_ERROR'));
    }
  }

  /** The page shows the new texts at once: the dictionaries are revalidated, then the table is reloaded. */
  private async afterChange(): Promise<void> {
    await this.inspector.revalidateLoadedDictionaries();
    await this.inspector.refreshMetadata();
    await this.reload(this.meta()?.current_page ?? 1);
  }
}
