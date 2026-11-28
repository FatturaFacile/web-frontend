import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  I18nService,
  LocalizationApiService,
  PermissionsService,
  SUPPORTED_LOCALES,
  SupportedLocale,
  TranslationListMeta,
  TranslationRow,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { TranslationsImportModalComponent } from './translations-import-modal.component';

const SEARCH_DEBOUNCE_MS = 300;
const PAGE_SIZE = 50;

const EMPTY_META: TranslationListMeta = {
  total: 0,
  current_page: 1,
  per_page: PAGE_SIZE,
  last_page: 1,
  missing_count: 0,
  groups: [],
};

/**
 * Translation editor (settings/translations): the effective text of every key in one locale, filterable by group, by
 * missing keys and by search text, with inline editing of the tenant's overrides. Locked statutory keys cannot be edited.
 */
@Component({
  selector: 'app-translations-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzPaginationModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    TranslationsImportModalComponent,
  ],
  template: `
    <app-page-header
      [title]="'settings.translations.title' | translate"
      [subtitle]="'settings.translations.subtitle' | translate"
    ></app-page-header>

    <nz-card>
      <div class="toolbar">
        <nz-select
          class="locale"
          [ngModel]="locale()"
          (ngModelChange)="setLocale($event)"
          [attr.aria-label]="'settings.translations.filter.locale' | translate"
        >
          @for (code of locales; track code) {
            <nz-option [nzValue]="code" [nzLabel]="'common.locale.' + toKey(code) | translate"></nz-option>
          }
        </nz-select>

        <nz-select
          class="group"
          nzAllowClear
          [nzPlaceHolder]="'settings.translations.filter.group' | translate"
          [ngModel]="group()"
          (ngModelChange)="setGroup($event)"
          [attr.aria-label]="'settings.translations.filter.group' | translate"
        >
          @for (name of meta().groups; track name) {
            <nz-option [nzValue]="name" [nzLabel]="name"></nz-option>
          }
        </nz-select>

        <label class="missing-toggle">
          <nz-switch [ngModel]="missingOnly()" (ngModelChange)="setMissingOnly($event)" nzSize="small"></nz-switch>
          {{ 'settings.translations.filter.missing_only' | translate }}
        </label>

        <input
          nz-input
          class="search"
          type="search"
          [placeholder]="'settings.translations.filter.search' | translate"
          [attr.aria-label]="'settings.translations.filter.search' | translate"
          [ngModel]="search()"
          (ngModelChange)="onSearch($event)"
        />

        <nz-tag class="missing-counter" data-testid="missing-counter" [nzColor]="meta().missing_count > 0 ? 'orange' : 'green'">
          {{ 'settings.translations.missing_count' | translate: { count: meta().missing_count } }}
        </nz-tag>

        <span class="spacer"></span>
        <button nz-button type="button" data-testid="export-xlsx" (click)="exportFile('xlsx')">
          {{ 'settings.translations.export_xlsx' | translate }}
        </button>
        <button nz-button type="button" data-testid="export-csv" (click)="exportFile('csv')">
          {{ 'settings.translations.export_csv' | translate }}
        </button>
        @if (canWrite()) {
          <button nz-button nzType="primary" type="button" data-testid="import-open" (click)="importOpen.set(true)">
            {{ 'settings.translations.import_action' | translate }}
          </button>
        }
      </div>

      <nz-table
        #table
        nzVirtualScroll
        nzSize="small"
        [nzVirtualItemSize]="56"
        [nzVirtualMinBufferPx]="200"
        [nzVirtualMaxBufferPx]="400"
        [nzScroll]="{ y: '520px' }"
        [nzData]="rows()"
        [nzLoading]="loading()"
        [nzFrontPagination]="false"
        [nzShowPagination]="false"
      >
        <thead>
          <tr>
            <th nzWidth="30%">{{ 'settings.translations.column.key' | translate }}</th>
            <th>{{ 'settings.translations.column.value' | translate }}</th>
            <th nzWidth="170px">{{ 'settings.translations.column.status' | translate }}</th>
            <th nzWidth="150px"></th>
          </tr>
        </thead>
        <tbody>
          <ng-template nz-virtual-scroll let-row let-index="index">
            <tr [attr.data-key]="row.key">
              <td class="key">{{ row.key }}</td>
              <td>
                @if (editingKey() === row.key) {
                  <textarea
                    nz-input
                    rows="2"
                    class="inline-editor"
                    [attr.aria-label]="'settings.translations.column.value' | translate"
                    [ngModel]="draft()"
                    (ngModelChange)="draft.set($event)"
                  ></textarea>
                } @else {
                  <span [class.missing]="row.is_missing">{{ row.value ?? '' }}</span>
                }
              </td>
              <td>
                @if (row.is_locked) {
                  <nz-tag nzColor="red" data-testid="locked-badge">{{ 'settings.translations.locked' | translate }}</nz-tag>
                }
                @if (row.is_deprecated) {
                  <nz-tag>{{ 'settings.translations.deprecated' | translate }}</nz-tag>
                }
                @if (row.is_missing) {
                  <nz-tag nzColor="orange">{{ 'settings.translations.missing' | translate }}</nz-tag>
                } @else if (row.is_overridden) {
                  <nz-tag nzColor="blue">{{ 'settings.translations.overridden' | translate }}</nz-tag>
                }
              </td>
              <td class="actions">
                @if (editingKey() === row.key) {
                  <button nz-button nzSize="small" nzType="primary" type="button" data-testid="save-edit" [nzLoading]="saving()" (click)="saveEdit(row)">
                    {{ 'settings.translations.save' | translate }}
                  </button>
                  <button nz-button nzSize="small" type="button" data-testid="cancel-edit" (click)="cancelEdit()">
                    {{ 'settings.translations.cancel' | translate }}
                  </button>
                } @else if (canWrite()) {
                  <button nz-button nzSize="small" type="button" data-testid="start-edit" [disabled]="row.is_locked" (click)="startEdit(row)">
                    {{ 'settings.translations.edit' | translate }}
                  </button>
                }
              </td>
            </tr>
          </ng-template>
        </tbody>
      </nz-table>

      @if (!loading() && rows().length === 0) {
        <nz-empty [nzNotFoundContent]="'settings.translations.empty' | translate"></nz-empty>
      }

      <nz-pagination
        class="pager"
        [nzTotal]="meta().total"
        [nzPageIndex]="meta().current_page"
        [nzPageSize]="meta().per_page"
        (nzPageIndexChange)="goToPage($event)"
      ></nz-pagination>
    </nz-card>

    <app-translations-import-modal
      [open]="importOpen()"
      (closed)="importOpen.set(false)"
      (imported)="onImported()"
    ></app-translations-import-modal>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
    }
    .locale {
      width: 200px;
    }
    .group {
      width: 200px;
    }
    .search {
      width: 220px;
    }
    .spacer {
      flex: 1;
    }
    .key {
      font-family: var(--font-mono, monospace);
      word-break: break-all;
    }
    .missing {
      opacity: 0.6;
      font-style: italic;
    }
    .actions {
      display: flex;
      gap: 8px;
    }
    .inline-editor {
      width: 100%;
    }
    .pager {
      margin-top: 16px;
      text-align: right;
    }
  `,
})
export class TranslationsEditorComponent implements OnInit {
  private readonly api = inject(LocalizationApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly locales: readonly SupportedLocale[] = SUPPORTED_LOCALES;
  protected readonly canWrite = computed(() => this.permissions.canWrite('system'));

  protected readonly locale = signal<SupportedLocale>(this.i18n.locale());
  protected readonly group = signal<string | null>(null);
  protected readonly missingOnly = signal(false);
  protected readonly search = signal('');
  protected readonly page = signal(1);

  protected readonly rows = signal<TranslationRow[]>([]);
  protected readonly meta = signal<TranslationListMeta>(EMPTY_META);
  protected readonly loading = signal(false);

  protected readonly editingKey = signal<string | null>(null);
  protected readonly draft = signal('');
  protected readonly saving = signal(false);
  protected readonly importOpen = signal(false);

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.clearSearchTimer());
  }

  ngOnInit(): void {
    this.load();
  }

  protected toKey(locale: string): string {
    return locale.replace('-', '_');
  }

  protected setLocale(locale: SupportedLocale): void {
    this.locale.set(locale);
    this.resetAndLoad();
  }

  protected setGroup(group: string | null): void {
    this.group.set(group);
    this.resetAndLoad();
  }

  protected setMissingOnly(value: boolean): void {
    this.missingOnly.set(value);
    this.resetAndLoad();
  }

  /** Reloads once the user stops typing. */
  protected onSearch(text: string): void {
    this.search.set(text);
    this.clearSearchTimer();
    this.searchTimer = setTimeout(() => this.resetAndLoad(), SEARCH_DEBOUNCE_MS);
  }

  protected goToPage(page: number): void {
    if (page === this.page()) {
      return;
    }
    this.page.set(page);
    this.load();
  }

  protected startEdit(row: TranslationRow): void {
    if (row.is_locked) {
      return;
    }
    this.editingKey.set(row.key);
    this.draft.set(row.value ?? '');
  }

  protected cancelEdit(): void {
    this.editingKey.set(null);
    this.draft.set('');
  }

  protected saveEdit(row: TranslationRow): void {
    if (row.is_locked) {
      return;
    }
    // The route carries the group and the rest of the key: `invoicing.title.short` -> group `invoicing`, key `title.short`.
    const [group, ...rest] = row.key.split('.');
    this.saving.set(true);
    this.api.updateTranslation(group, rest.join('.'), this.locale(), this.draft()).subscribe({
      next: (res) => {
        this.rows.update((rows) => rows.map((current) => (current.key === row.key ? res.data : current)));
        this.saving.set(false);
        this.cancelEdit();
        this.message.success(this.i18n.translate('settings.translations.saved'));
        // The counter and a possible "missing only" filter depend on the saved value.
        this.load();
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        const key = error.status === 403 ? 'settings.translations.locked_error' : 'settings.translations.save_failed';
        this.message.error(this.i18n.translate(key));
      },
    });
  }

  protected exportFile(format: 'xlsx' | 'csv'): void {
    this.api.exportTranslations([this.locale()], format).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `translations.${format}`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.message.error(this.i18n.translate('settings.translations.export_failed')),
    });
  }

  protected onImported(): void {
    this.importOpen.set(false);
    this.load();
  }

  private resetAndLoad(): void {
    this.clearSearchTimer();
    this.page.set(1);
    this.cancelEdit();
    this.load();
  }

  private clearSearchTimer(): void {
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
  }

  private load(): void {
    this.loading.set(true);
    this.api
      .listTranslations({
        locale: this.locale(),
        group: this.group(),
        missing: this.missingOnly(),
        search: this.search().trim() || null,
        page: this.page(),
        per_page: PAGE_SIZE,
      })
      .subscribe({
        next: (res) => {
          this.rows.set(res.data);
          this.meta.set(res.meta);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.message.error(this.i18n.translate('settings.translations.load_failed'));
        },
      });
  }
}
