import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { finalize, Subscription } from 'rxjs';
import { ToolCamtApiService } from '@core/api/tool-camt-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { CamtMovement, CamtView } from '@core/models/tool-camt.model';
import {
  DateFormatPipe,
  AppMoneyPipe,
  downloadBlob,
  ExportButtonsComponent,
  ExportFormat,
  FileDropzoneComponent,
  PageHeaderComponent,
  RadioControlDirective,
  TranslatePipe,
} from '@shared';
import { apiErrorText } from '../../communication/communication-inbox.util';
import {
  CamtDirection,
  camtTotals,
  csvFileName,
  filterMovements,
  formatReference,
  groups,
} from './camt-state';

/** The largest upload the API accepts. */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

const DIRECTIONS: readonly { value: CamtDirection; key: string }[] = [
  { value: 'all', key: 'TOOLS.CAMT.FILTER_ALL' },
  { value: 'in', key: 'TOOLS.CAMT.FILTER_IN' },
  { value: 'out', key: 'TOOLS.CAMT.FILTER_OUT' },
];

/** Shows camt.052, camt.053 and camt.054 files. They are processed by the API and never stored. */
@Component({
  selector: 'app-camt-statement',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzGridModule,
    NzInputModule,
    NzRadioModule,
    NzSpinModule,
    NzTagModule,
    DateFormatPipe,
    AppMoneyPipe,
    ExportButtonsComponent,
    FileDropzoneComponent,
    PageHeaderComponent,
    RadioControlDirective,
    TranslatePipe,
  ],
  templateUrl: './camt-statement.component.html',
  styleUrl: '../tool-page.scss',
})
export class CamtStatementComponent {
  private readonly api = inject(ToolCamtApiService);
  private readonly i18n = inject(I18nService);
  private reading: Subscription | null = null;

  protected readonly accept = ['.xml', '.camt', '.zip'];
  protected readonly maxSize = MAX_UPLOAD_BYTES;
  protected readonly directions = DIRECTIONS;
  protected readonly exportFormats: readonly ExportFormat[] = ['csv'];

  private readonly files = signal<readonly File[]>([]);
  protected readonly view = signal<CamtView | null>(null);
  protected readonly loading = signal(false);
  /** The message of the API when the last files could not be read; the earlier ones stay on screen. */
  protected readonly error = signal<string | null>(null);
  protected readonly direction = signal<CamtDirection>('all');
  protected readonly search = signal('');
  protected readonly expanded = signal<number | null>(null);
  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly exportFailed = signal(false);

  protected readonly rows = computed(() =>
    filterMovements(
      this.view()?.movements ?? [],
      this.direction(),
      this.search(),
      this.i18n.locale(),
    ),
  );

  protected readonly totals = computed(() => camtTotals(this.rows()));

  protected readonly formatReference = formatReference;

  protected account(value: string): string {
    return groups(value, 4);
  }

  protected load(files: File[]): void {
    this.reading?.unsubscribe();
    this.error.set(null);
    this.loading.set(true);
    this.reading = this.api
      .read(files)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (response) => {
          this.files.set(files);
          this.view.set(response.data);
          this.direction.set('all');
          this.search.set('');
          this.expanded.set(null);
          this.exportFailed.set(false);
        },
        error: (error: unknown) => this.error.set(apiErrorText(error) ?? ''),
      });
  }

  protected close(): void {
    this.reading?.unsubscribe();
    this.files.set([]);
    this.view.set(null);
    this.error.set(null);
    this.search.set('');
    this.direction.set('all');
    this.expanded.set(null);
  }

  protected toggle(movement: CamtMovement): void {
    this.expanded.update((row) => (row === movement.row ? null : movement.row));
  }

  protected exportCsv(): void {
    const view = this.view();
    const rows = this.rows();
    if (view === null || rows.length === 0) {
      return;
    }
    this.exporting.set('csv');
    this.exportFailed.set(false);
    this.api
      .csv(
        this.files(),
        rows.map((movement) => movement.row),
      )
      .pipe(finalize(() => this.exporting.set(null)))
      .subscribe({
        next: (blob) => downloadBlob(blob, csvFileName(view.statements)),
        error: () => this.exportFailed.set(true),
      });
  }
}
