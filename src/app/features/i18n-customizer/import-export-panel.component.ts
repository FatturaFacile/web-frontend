import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { firstValueFrom } from 'rxjs';
import { I18nCustomizerApiService } from '@core/api/i18n-customizer-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import {
  ExportFormat,
  ExportScope,
  TranslationImportReport,
  RejectedOverride,
} from '@core/i18n/customizer/customizer.models';
import { TranslationInspectorService } from '@core/i18n/customizer/translation-inspector.service';
import { TranslatePipe } from '@shared/pipes/translate.pipe';

/**
 * Exchange with translation agencies and the other clients: export (JSON, XLIFF or CSV; the customised texts or the whole dictionary)
 * and import with a dry-run preview. The preview splits the rows into valid, warnings (fiscal labels that need the acknowledgement)
 * and rejected (with the reason); nothing is written until the import is confirmed.
 */
@Component({
  selector: 'app-import-export-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NgTemplateOutlet,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    TranslatePipe,
  ],
  template: `
    <nz-card
      [nzTitle]="'I18N_CUSTOMIZER.EXCHANGE.EXPORT_TITLE' | translate"
      style="margin-bottom: 16px"
    >
      <div style="display: flex; flex-wrap: wrap; gap: 12px; align-items: center">
        <span>{{ 'I18N_CUSTOMIZER.EXCHANGE.FORMAT' | translate }}</span>
        <nz-select style="width: 120px" [ngModel]="format()" (ngModelChange)="format.set($event)">
          @for (item of formats; track item) {
            <nz-option [nzValue]="item" [nzLabel]="item.toUpperCase()" />
          }
        </nz-select>
        <span>{{ 'I18N_CUSTOMIZER.EXCHANGE.SCOPE' | translate }}</span>
        <nz-select style="width: 220px" [ngModel]="scope()" (ngModelChange)="scope.set($event)">
          <nz-option
            nzValue="overrides"
            [nzLabel]="'I18N_CUSTOMIZER.EXCHANGE.SCOPE_OVERRIDES' | translate"
          />
          <nz-option nzValue="all" [nzLabel]="'I18N_CUSTOMIZER.EXCHANGE.SCOPE_ALL' | translate" />
        </nz-select>
        <button nz-button nzType="primary" [nzLoading]="exporting()" (click)="export()">
          {{ 'I18N_CUSTOMIZER.EXCHANGE.EXPORT_BUTTON' | translate }}
        </button>
      </div>
    </nz-card>

    <nz-card [nzTitle]="'I18N_CUSTOMIZER.EXCHANGE.IMPORT_TITLE' | translate">
      <p>{{ 'I18N_CUSTOMIZER.EXCHANGE.UPLOAD_HINT' | translate }}</p>
      <input type="file" accept=".json,.xlf,.xliff,.csv" (change)="pick($event)" />
      <div style="margin: 12px 0; display: flex; flex-wrap: wrap; gap: 12px; align-items: center">
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-checkbox [ngModel]="acknowledge()" (ngModelChange)="acknowledge.set($event)">
          {{ 'I18N_CUSTOMIZER.EXCHANGE.ACK_FISCAL' | translate }}
        </label>
        <button
          nz-button
          [disabled]="file() === null"
          [nzLoading]="importing()"
          (click)="run(true)"
        >
          {{ 'I18N_CUSTOMIZER.EXCHANGE.PREVIEW' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          [disabled]="!canCommit()"
          [nzLoading]="importing()"
          (click)="run(false)"
        >
          {{ 'I18N_CUSTOMIZER.EXCHANGE.COMMIT' | translate }}
        </button>
      </div>

      @if (report(); as result) {
        <p>
          {{
            'I18N_CUSTOMIZER.EXCHANGE.SUMMARY'
              | translate
                : {
                    total: result.summary.total,
                    valid: result.summary.valid,
                    warnings: result.summary.warnings,
                    rejected: result.summary.rejected,
                  }
          }}
        </p>
        <nz-tabs>
          <nz-tab
            [nzTitle]="
              ('I18N_CUSTOMIZER.EXCHANGE.TAB_VALID' | translate) + ' (' + result.valid.length + ')'
            "
          >
            <ng-container *ngTemplateOutlet="rowsTpl; context: { rows: result.valid }" />
          </nz-tab>
          <nz-tab
            [nzTitle]="
              ('I18N_CUSTOMIZER.EXCHANGE.TAB_WARNINGS' | translate) +
              ' (' +
              result.warnings.length +
              ')'
            "
          >
            <ng-container *ngTemplateOutlet="rowsTpl; context: { rows: result.warnings }" />
          </nz-tab>
          <nz-tab
            [nzTitle]="
              ('I18N_CUSTOMIZER.EXCHANGE.TAB_REJECTED' | translate) +
              ' (' +
              result.rejected.length +
              ')'
            "
          >
            <ng-container *ngTemplateOutlet="rowsTpl; context: { rows: result.rejected }" />
          </nz-tab>
        </nz-tabs>
      }
    </nz-card>

    <ng-template #rowsTpl let-rows="rows">
      <nz-table #table [nzData]="rows" nzSize="small" [nzPageSize]="10">
        <thead>
          <tr>
            <th>{{ 'I18N_CUSTOMIZER.ADMIN.COL_KEY' | translate }}</th>
            <th>{{ 'I18N_CUSTOMIZER.EXCHANGE.COL_LOCALE' | translate }}</th>
            <th>{{ 'I18N_CUSTOMIZER.EXCHANGE.COL_VALUE' | translate }}</th>
            <th>{{ 'I18N_CUSTOMIZER.EXCHANGE.COL_REASON' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.resource_key + row.locale_code) {
            <tr>
              <td>
                <code>{{ row.resource_key }}</code>
              </td>
              <td>{{ row.locale_code }}</td>
              <td>{{ row.value }}</td>
              <td>{{ reasonOf(row) }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </ng-template>
  `,
})
export class ImportExportPanelComponent {
  private readonly api = inject(I18nCustomizerApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);
  private readonly inspector = inject(TranslationInspectorService);

  readonly formats: readonly ExportFormat[] = ['json', 'xliff', 'csv'];
  readonly format = signal<ExportFormat>('json');
  readonly scope = signal<ExportScope>('overrides');
  readonly exporting = signal(false);
  readonly importing = signal(false);
  readonly file = signal<File | null>(null);
  readonly acknowledge = signal(false);
  readonly report = signal<TranslationImportReport | null>(null);

  /** Only a clean dry run can be committed: the user always sees what will be written first. */
  readonly canCommit = computed(() => {
    const result = this.report();
    return (
      this.file() !== null &&
      result !== null &&
      result.dry_run &&
      result.summary.valid + result.summary.warnings > 0
    );
  });

  async export(): Promise<void> {
    this.exporting.set(true);
    try {
      const blob = await firstValueFrom(
        this.api.exportFile({ format: this.format(), scope: this.scope() }),
      );
      const extension = this.format() === 'xliff' ? 'xlf' : this.format();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `translations.${extension}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.EXCHANGE.EXPORT_ERROR'));
    } finally {
      this.exporting.set(false);
    }
  }

  pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files?.item(0) ?? null);
    this.report.set(null);
  }

  async run(dryRun: boolean): Promise<void> {
    const file = this.file();
    if (file === null) {
      return;
    }
    this.importing.set(true);
    try {
      const response = await firstValueFrom(
        this.api.importFile(file, { dryRun, acknowledgeFiscalWarning: this.acknowledge() }),
      );
      this.report.set(response.data);
      if (!dryRun) {
        this.message.success(
          this.i18n.translate('I18N_CUSTOMIZER.EXCHANGE.IMPORTED', {
            applied: response.data.summary.applied,
          }),
        );
        await this.inspector.revalidateLoadedDictionaries();
        await this.inspector.refreshMetadata();
      }
    } catch {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.EXCHANGE.IMPORT_ERROR'));
    } finally {
      this.importing.set(false);
    }
  }

  reasonOf(row: RejectedOverride): string {
    return row.reason
      ? this.i18n.translate(`I18N_CUSTOMIZER.REASON.${row.reason.toUpperCase()}`)
      : '';
  }
}
