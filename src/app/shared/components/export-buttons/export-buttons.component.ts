import { Component, input, output } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { TranslatePipe } from '../../pipes/translate.pipe';

export type ExportFormat = 'pdf' | 'csv' | 'xlsx' | 'xml' | 'json' | 'png' | 'svg' | 'vcf';

export const EXPORT_LABEL_KEYS: Record<ExportFormat, string> = {
  pdf: 'TOOLS.COMMON.EXPORT_PDF',
  csv: 'TOOLS.COMMON.EXPORT_CSV',
  xlsx: 'TOOLS.COMMON.EXPORT_XLSX',
  xml: 'TOOLS.COMMON.EXPORT_XML',
  json: 'TOOLS.COMMON.EXPORT_JSON',
  png: 'TOOLS.COMMON.EXPORT_PNG',
  svg: 'TOOLS.COMMON.EXPORT_SVG',
  vcf: 'TOOLS.COMMON.EXPORT_VCF',
};

/** One button per export format of a tool; the tool does the export and reports it through `busy`. */
@Component({
  selector: 'app-export-buttons',
  imports: [NzButtonModule, TranslatePipe],
  template: `
    <div role="group" class="group" [attr.aria-label]="'TOOLS.COMMON.EXPORT_GROUP' | translate">
      @for (format of formats(); track format) {
        <button
          nz-button
          type="button"
          [attr.data-format]="format"
          [nzLoading]="busy() === format"
          [disabled]="disabled() || busy() !== null"
          (click)="exportRequested.emit(format)"
        >
          {{ labelKeys[format] | translate }}
        </button>
      }
    </div>
  `,
  styles: `
    .group {
      display: flex;
      flex-wrap: wrap;
      gap: var(--ff-space-2);
    }
  `,
})
export class ExportButtonsComponent {
  readonly formats = input.required<readonly ExportFormat[]>();
  /** The format being exported: its button spins and all of them wait. */
  readonly busy = input<ExportFormat | null>(null);
  readonly disabled = input(false);

  readonly exportRequested = output<ExportFormat>();

  protected readonly labelKeys = EXPORT_LABEL_KEYS;
}
