import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { HttpErrorResponse } from '@angular/common/http';
import { I18nService, LocalizationApiService, TranslationImportAction, TranslationImportResult } from '@core';
import { TranslatePipe } from '@shared';

const ACTION_COLORS: Readonly<Record<TranslationImportAction, string>> = {
  create: 'green',
  update: 'blue',
  unchanged: 'default',
  rejected: 'red',
  blocked: 'volcano',
};

/**
 * Upload of an xlsx / csv of translations: the file is first sent as a dry run, the differences are shown row by row, and
 * only a clean preview can be confirmed (which sends the same file again, this time for real).
 */
@Component({
  selector: 'app-translations-import-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, NzModalModule, NzTableModule, NzTagModule, TranslatePipe],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'settings.translations.import.title' | translate"
      nzWidth="900px"
      [nzFooter]="footer"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        <p>{{ 'settings.translations.import.hint' | translate }}</p>
        <input
          #fileInput
          type="file"
          accept=".xlsx,.csv"
          [attr.aria-label]="'settings.translations.import.file' | translate"
          (change)="onFile($event)"
        />

        @if (result(); as preview) {
          <div class="summary" data-testid="import-summary">
            <nz-tag nzColor="green">{{ 'settings.translations.import.created' | translate: { count: preview.summary.created } }}</nz-tag>
            <nz-tag nzColor="blue">{{ 'settings.translations.import.updated' | translate: { count: preview.summary.updated } }}</nz-tag>
            <nz-tag>{{ 'settings.translations.import.unchanged' | translate: { count: preview.summary.unchanged } }}</nz-tag>
            <nz-tag nzColor="red">{{ 'settings.translations.import.rejected' | translate: { count: preview.summary.rejected } }}</nz-tag>
          </div>
          @if (preview.has_errors) {
            <nz-alert nzType="warning" nzShowIcon [nzMessage]="'settings.translations.import.has_errors' | translate"></nz-alert>
          }
          <nz-table #diff [nzData]="preview.rows" nzSize="small" [nzPageSize]="10">
            <thead>
              <tr>
                <th>{{ 'settings.translations.import.row' | translate }}</th>
                <th>{{ 'settings.translations.column.key' | translate }}</th>
                <th>{{ 'settings.translations.column.locale' | translate }}</th>
                <th>{{ 'settings.translations.import.old_value' | translate }}</th>
                <th>{{ 'settings.translations.import.new_value' | translate }}</th>
                <th>{{ 'settings.translations.import.action' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of diff.data; track row.row + row.key + row.locale) {
                <tr [attr.data-action]="row.action">
                  <td>{{ row.row }}</td>
                  <td>{{ row.key }}</td>
                  <td>{{ row.locale }}</td>
                  <td>{{ row.old_value }}</td>
                  <td>{{ row.new_value }}</td>
                  <td>
                    <nz-tag [nzColor]="color(row.action)">{{ 'settings.translations.import.action_' + row.action | translate }}</nz-tag>
                    @for (error of row.errors; track error) {
                      <div class="row-error">{{ error }}</div>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button nz-button type="button" (click)="close()">{{ 'settings.translations.import.cancel' | translate }}</button>
      <button nz-button nzType="primary" type="button" [disabled]="!canConfirm()" [nzLoading]="busy()" (click)="confirm()">
        {{ 'settings.translations.import.confirm' | translate }}
      </button>
    </ng-template>
  `,
  styles: `
    .summary {
      margin: 12px 0;
    }
    .row-error {
      color: var(--ant-error-color, #ff4d4f);
      font-size: 12px;
    }
  `,
})
export class TranslationsImportModalComponent {
  private readonly api = inject(LocalizationApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly open = input(false);
  readonly closed = output<void>();
  readonly imported = output<TranslationImportResult>();

  protected readonly file = signal<File | null>(null);
  protected readonly result = signal<TranslationImportResult | null>(null);
  protected readonly busy = signal(false);

  protected color(action: TranslationImportAction): string {
    return ACTION_COLORS[action];
  }

  /** A preview can be confirmed when it has no error and changes something. */
  protected canConfirm(): boolean {
    const preview = this.result();
    return !!preview && !preview.has_errors && preview.summary.created + preview.summary.updated > 0 && !this.busy();
  }

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    this.file.set(file);
    this.result.set(null);
    if (file) {
      this.preview(file);
    }
  }

  private preview(file: File): void {
    this.busy.set(true);
    this.api.importTranslations(file, true).subscribe({
      next: (res) => {
        this.result.set(res.data);
        this.busy.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.reportFailure(error);
      },
    });
  }

  protected confirm(): void {
    const file = this.file();
    if (!file || !this.canConfirm()) {
      return;
    }
    this.busy.set(true);
    this.api.importTranslations(file, false).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.message.success(this.i18n.translate('settings.translations.import.done'));
        this.imported.emit(res.data);
        this.reset();
      },
      error: (error: HttpErrorResponse) => {
        this.busy.set(false);
        this.reportFailure(error);
      },
    });
  }

  protected close(): void {
    this.reset();
    this.closed.emit();
  }

  private reset(): void {
    this.file.set(null);
    this.result.set(null);
  }

  /** 403: a locked key is in the file; 422: row errors (the preview of the 422 body is shown when it carries rows). */
  private reportFailure(error: HttpErrorResponse): void {
    const body = (error.error as { data?: TranslationImportResult } | null)?.data;
    if (error.status === 422 && body?.rows) {
      this.result.set(body);
      return;
    }
    const key = error.status === 403 ? 'settings.translations.import.locked' : 'settings.translations.import.failed';
    this.message.error(this.i18n.translate(key));
  }
}
