import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ManufacturingCostingStore } from './manufacturing-costing.store';

/**
 * Error banner of the module pages. The API detail is shown as sent; a circular bill of materials adds the item path that closes the cycle. A
 * translation key (the generic error) is translated.
 */
@Component({
  selector: 'app-mfc-error',
  imports: [NzAlertModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.error(); as error) {
      <nz-alert
        class="mfc-error"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="text(error)"
        (nzOnClose)="store.clearError()"
        data-testid="mfc-error"
      />
      @if (store.errorPath(); as path) {
        <nz-alert
          class="mfc-error"
          nzType="warning"
          nzShowIcon
          [nzMessage]="('manufacturing.costing.error.circular_path' | translate) + ': ' + path"
          data-testid="mfc-error-path"
        />
      }
    }
  `,
  styles: ['.mfc-error{display:block;margin-bottom:16px}'],
})
export class MfcErrorComponent {
  protected readonly store = inject(ManufacturingCostingStore);
  private readonly i18n = inject(TranslateService);

  protected text(error: string): string {
    return error.startsWith('manufacturing.costing.') ? this.i18n.translate(error) : error;
  }
}
