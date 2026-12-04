import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { MfcExportDataset, MfcExportFormat } from '@core';
import { TranslatePipe } from '@shared';
import { ManufacturingCostingStore } from './manufacturing-costing.store';
import { exportFilename, MFC_EXPORT_FORMATS, saveBlob } from './manufacturing-costing.util';

/** Export of a report dataset (variance analysis or WIP schedule) with the filters of the page, as CSV, Excel, PDF or JSON. */
@Component({
  selector: 'app-mfc-export-buttons',
  imports: [NzButtonModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (format of formats; track format) {
      <button
        nz-button
        [disabled]="disabled()"
        (click)="download(format)"
        [attr.data-testid]="'mfc-export-' + format"
      >
        {{ 'manufacturing.costing.export.' + format | translate }}
      </button>
    }
  `,
  styles: [':host{display:inline-flex;gap:8px;flex-wrap:wrap}'],
})
export class MfcExportButtonsComponent {
  private readonly store = inject(ManufacturingCostingStore);

  readonly dataset = input.required<MfcExportDataset>();
  readonly disabled = input<boolean>(false);

  protected readonly formats = MFC_EXPORT_FORMATS;

  protected async download(format: MfcExportFormat): Promise<void> {
    const blob = await this.store.exportReport(this.dataset(), format);

    if (blob !== null) {
      saveBlob(blob, exportFilename(this.dataset(), format, this.store.filters().standard ?? null));
    }
  }
}
