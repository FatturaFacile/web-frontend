import { ChangeDetectionStrategy, Component } from '@angular/core';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { SWISS_AUTHORITY_LEVELS } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SwissSchedulePanelComponent } from './swiss-schedule-panel.component';

const ORDER = [
  'estv_mwst',
  'federal_direct_tax_ifd',
  'cantonal_and_municipal_tax',
  'withholding_tax_verrechnungssteuer_35',
];

/**
 * Swiss tax installments (IFD, cantonal and municipal taxes, ESTV VAT, Verrechnungssteuer 35%): one tab per authority level with the paid advances against
 * the provisional tax accrual, the installment schedule, the QR-bill reader and the pain.001 payment order.
 */
@Component({
  selector: 'app-swiss-taxes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTabsModule, PageHeaderComponent, SwissSchedulePanelComponent, TranslatePipe],
  styleUrl: './tax-payments.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.TAXPAY_SWISS' | translate"
      [subtitle]="'TAXPAY.UI.swiss_hint' | translate"
    ></app-page-header>
    <nz-tabs data-test="swiss-tabs">
      @for (level of levels; track level) {
        <nz-tab [nzTitle]="'TAXPAY.V.authority.' + level | translate">
          <ng-template nz-tab>
            <app-swiss-schedule-panel [authority]="level" />
          </ng-template>
        </nz-tab>
      }
    </nz-tabs>
  `,
})
export class SwissTaxesComponent {
  protected readonly levels = [...SWISS_AUTHORITY_LEVELS].sort(
    (a, b) => ORDER.indexOf(a) - ORDER.indexOf(b),
  );
}
