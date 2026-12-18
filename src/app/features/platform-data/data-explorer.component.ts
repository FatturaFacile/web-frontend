import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule, NzTableQueryParams } from 'ng-zorro-antd/table';
import { catchError, debounceTime, distinctUntilChanged, of, Subject, switchMap, tap } from 'rxjs';
import { PlatformScaleApiService } from '@core/api/platform-scale-api.service';
import type {
  ExportFormat,
  PlatformDataSource,
  PlatformRow,
} from '@core/models/platform-scale.model';
import { EXPORT_FORMATS } from '@core/models/platform-scale.model';
import { StreamDownloadService } from '@core/services/stream-download.service';
import { BackgroundTasksStore } from '@core/state/background-tasks.store';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { buildDataParams, nextSortState, SortState, sortOrderOf } from './platform-data.util';

const SEARCH_DEBOUNCE_MS = 300;
const IMPORTABLE = ['contacts', 'products'] as const;

/**
 * Data explorer (Mod 264): any dataset of the platform in a table that never loads more than one page. Paging, sorting, filtering and the
 * debounced search all run on the server, so a tenant with millions of rows opens as fast as an empty one. A dataset leaves the page in
 * two ways, neither of which blocks it: the background export (a queued task that shows up in the task center) and the direct download
 * (streamed by the server and saved by the browser as it arrives).
 */
@Component({
  selector: 'app-data-explorer',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    TranslatePipe,
  ],
  styles: `
    .toolbar {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    .toolbar .grow {
      flex: 1 1 240px;
      min-width: 200px;
    }
    .toolbar label {
      font-weight: 600;
    }
  `,
  template: `
    <h1 class="page-title">{{ 'PLATFORM_SCALE.TABLE.TITLE' | translate }}</h1>

    @if (loadFailed()) {
      <nz-alert
        nzType="error"
        nzShowIcon
        [nzMessage]="'PLATFORM_SCALE.TABLE.LOAD_ERROR' | translate"
      />
    }
    @if (actionFailed() !== null) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="actionFailed()! | translate" />
    }

    <div class="toolbar" role="search">
      <label for="explorer-resource">{{ 'PLATFORM_SCALE.TABLE.RESOURCE' | translate }}</label>
      <nz-select
        nzId="explorer-resource"
        style="min-width: 160px"
        [ngModel]="resource()"
        (ngModelChange)="selectResource($event)"
      >
        @for (source of sources(); track source.key) {
          <nz-option
            [nzValue]="source.key"
            [nzLabel]="'PLATFORM_SCALE.TABLE.SOURCE.' + source.key | translate"
          />
        }
      </nz-select>

      <input
        id="explorer-search"
        class="grow"
        nz-input
        type="search"
        autocomplete="off"
        [placeholder]="'PLATFORM_SCALE.TABLE.SEARCH' | translate"
        [attr.aria-label]="'PLATFORM_SCALE.TABLE.SEARCH' | translate"
        [ngModel]="searchText()"
        (ngModelChange)="onSearch($event)"
      />

      <label for="explorer-format">{{ 'PLATFORM_SCALE.TABLE.FORMAT' | translate }}</label>
      <nz-select nzId="explorer-format" style="width: 110px" [(ngModel)]="format">
        @for (item of formats; track item) {
          <nz-option [nzValue]="item" [nzLabel]="item.toUpperCase()" />
        }
      </nz-select>

      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="export-background"
        [disabled]="resource() === ''"
        (click)="exportInBackground()"
      >
        {{ 'PLATFORM_SCALE.TABLE.EXPORT' | translate }}
      </button>
      <button
        nz-button
        type="button"
        data-test="download-now"
        [nzLoading]="downloadPercent() !== null"
        [disabled]="resource() === ''"
        (click)="downloadNow()"
      >
        @if (downloadPercent() === null) {
          {{ 'PLATFORM_SCALE.TABLE.DOWNLOAD_NOW' | translate }}
        } @else {
          {{ 'PLATFORM_SCALE.TABLE.DOWNLOADING' | translate }}
        }
      </button>
      @if (importable()) {
        <button nz-button type="button" data-test="import-csv" (click)="fileInput.click()">
          {{ 'PLATFORM_SCALE.TABLE.IMPORT' | translate }}
        </button>
        <input
          #fileInput
          type="file"
          accept=".csv,text/csv"
          hidden
          [attr.aria-label]="'PLATFORM_SCALE.TABLE.IMPORT' | translate"
          (change)="importFile($event, fileInput)"
        />
      }
    </div>

    <nz-table
      #table
      nzSize="small"
      [nzData]="rows()"
      [nzFrontPagination]="false"
      [nzLoading]="loading()"
      [nzTotal]="total()"
      [nzPageIndex]="pageIndex()"
      [nzPageSize]="pageSize()"
      nzShowSizeChanger
      [nzPageSizeOptions]="[10, 25, 50, 100]"
      [nzShowTotal]="totalTemplate"
      (nzQueryParams)="onQueryParams($event)"
    >
      <thead>
        <tr>
          @for (column of columns(); track column) {
            <th
              [nzColumnKey]="column"
              [nzSortFn]="isSortable(column)"
              [nzSortOrder]="sortOrder(column)"
            >
              {{ 'PLATFORM_SCALE.TABLE.COLUMN.' + column | translate }}
            </th>
          }
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row['id']) {
          <tr>
            @for (column of columns(); track column) {
              <td>{{ cell(row, column) }}</td>
            }
          </tr>
        } @empty {
          @if (!loading()) {
            <tr>
              <td [attr.colspan]="columns().length || 1">
                {{ 'PLATFORM_SCALE.TABLE.EMPTY' | translate }}
              </td>
            </tr>
          }
        }
      </tbody>
    </nz-table>
    <ng-template #totalTemplate let-total>{{
      'PLATFORM_SCALE.TABLE.TOTAL' | translate: { total: total }
    }}</ng-template>
  `,
})
export class DataExplorerComponent implements OnInit {
  private readonly api = inject(PlatformScaleApiService);
  private readonly downloads = inject(StreamDownloadService);
  private readonly tasks = inject(BackgroundTasksStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly formats = EXPORT_FORMATS;
  protected format: ExportFormat = 'csv';

  protected readonly sources = signal<PlatformDataSource[]>([]);
  protected readonly resource = signal('');
  protected readonly rows = signal<PlatformRow[]>([]);
  protected readonly total = signal(0);
  protected readonly pageIndex = signal(1);
  protected readonly pageSize = signal(25);
  protected readonly sort = signal<SortState>({ key: null, direction: 'asc' });
  protected readonly searchText = signal('');
  protected readonly loading = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly actionFailed = signal<string | null>(null);
  protected readonly downloadPercent = signal<number | null>(null);

  protected readonly source = computed(() =>
    this.sources().find((item) => item.key === this.resource()),
  );
  protected readonly columns = computed(() => this.source()?.columns ?? []);
  protected readonly importable = computed(() =>
    (IMPORTABLE as readonly string[]).includes(this.resource()),
  );

  private readonly request$ = new Subject<void>();
  private readonly search$ = new Subject<string>();
  /** True until the table has emitted its first query: that emission is the first load and must not repeat it. */
  private awaitingFirstQuery = true;

  constructor() {
    this.request$
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.loadFailed.set(false);
        }),
        switchMap(() =>
          this.api
            .getData(
              this.resource(),
              buildDataParams({
                page: this.pageIndex(),
                perPage: this.pageSize(),
                sort: this.sort(),
                search: this.searchText(),
              }),
            )
            .pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((page) => {
        this.loading.set(false);
        if (page === null) {
          this.loadFailed.set(true);

          return;
        }
        this.rows.set(page.items);
        this.total.set(page.meta.total ?? 0);
      });

    // A debounced search: typing never fires one request per key, and only the last term is requested.
    this.search$
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((term) => {
        this.searchText.set(term);
        this.pageIndex.set(1);
        this.request$.next();
      });
  }

  ngOnInit(): void {
    this.api
      .getDataSources()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.sources.set(result.sources);
          if (result.sources.length > 0) {
            this.resource.set(result.sources[0].key);
            this.request$.next();
          }
        },
        error: () => this.loadFailed.set(true),
      });
  }

  protected selectResource(key: string): void {
    this.resource.set(key);
    this.sort.set({ key: null, direction: 'asc' });
    this.pageIndex.set(1);
    this.searchText.set('');
    this.request$.next();
  }

  protected onSearch(term: string): void {
    this.search$.next(term.trim());
  }

  protected onQueryParams(params: NzTableQueryParams): void {
    if (this.awaitingFirstQuery) {
      // The table announces its initial state once; the first load was started when the datasets arrived.
      this.awaitingFirstQuery = false;

      return;
    }
    const sort = nextSortState(params.sort);
    const changedSize = params.pageSize !== this.pageSize();
    const nextPage = changedSize ? 1 : params.pageIndex;
    const currentSort = this.sort();
    if (
      !changedSize &&
      nextPage === this.pageIndex() &&
      sort.key === currentSort.key &&
      sort.direction === currentSort.direction
    ) {
      return;
    }
    this.sort.set(sort);
    this.pageSize.set(params.pageSize);
    this.pageIndex.set(nextPage);
    if (this.resource() !== '') {
      this.request$.next();
    }
  }

  protected isSortable(column: string): boolean {
    return this.source()?.sortable.includes(column) ?? false;
  }

  protected sortOrder(column: string) {
    return sortOrderOf(this.sort(), column);
  }

  protected cell(row: PlatformRow, column: string): string {
    const value = row[column];
    if (value === null || value === undefined) {
      return '';
    }

    return typeof value === 'boolean' ? (value ? '✓' : '—') : String(value);
  }

  /** Queues the export; the task center shows its progress and the download when it is ready. */
  protected exportInBackground(): void {
    this.actionFailed.set(null);
    this.api
      .startExport(
        {
          resource: this.resource(),
          format: this.format,
          ...(this.searchText() !== '' ? { search: this.searchText() } : {}),
        },
        crypto.randomUUID(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (task) => {
          this.tasks.track(task);
          this.tasks.open();
        },
        error: () => this.actionFailed.set('PLATFORM_SCALE.TABLE.DOWNLOAD_ERROR'),
      });
  }

  /** Direct download: streamed by the server, saved by the browser as it arrives, with progress, without freezing the table. */
  protected downloadNow(): void {
    this.actionFailed.set(null);
    this.downloadPercent.set(0);
    const params: Record<string, string> = { format: this.format };
    if (this.searchText() !== '') {
      params['search'] = this.searchText();
    }
    this.downloads
      .download(this.api.streamPath(this.resource()), params, `${this.resource()}.${this.format}`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (progress) =>
          this.downloadPercent.set(progress.done ? null : (progress.percent ?? 0)),
        error: () => {
          this.downloadPercent.set(null);
          this.actionFailed.set('PLATFORM_SCALE.TABLE.DOWNLOAD_ERROR');
        },
        complete: () => this.downloadPercent.set(null),
      });
  }

  protected importFile(event: Event, input: HTMLInputElement): void {
    const file = (event.target as HTMLInputElement).files?.item(0) ?? null;
    const target = this.resource();
    if (file === null || !(IMPORTABLE as readonly string[]).includes(target)) {
      return;
    }
    this.actionFailed.set(null);
    this.api
      .startImport(target as (typeof IMPORTABLE)[number], file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (task) => {
          this.tasks.track(task);
          this.tasks.open();
        },
        error: () => this.actionFailed.set('PLATFORM_SCALE.TABLE.IMPORT_ERROR'),
      });
    // The same file can be chosen again afterwards.
    input.value = '';
  }
}
