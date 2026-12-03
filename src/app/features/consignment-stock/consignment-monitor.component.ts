import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ConsignmentLotsPanelComponent } from './consignment-lots-panel.component';

/**
 * Monitor of the statutory one year limit of the call-off stock (Art. 50 DL 331/93): every lot position with the traffic light (green above 30 days,
 * amber within 30, red within 7 days or expired), the countdown and the DDT that started the term.
 */
@Component({
  selector: 'app-consignment-monitor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConsignmentLotsPanelComponent, PageHeaderComponent, TranslatePipe],
  styleUrl: './consignment-stock.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CONSIGNMENT_MONITOR' | translate"
      [subtitle]="'CONSIGNMENT.UI.monitor_hint' | translate"
    ></app-page-header>
    <app-consignment-lots-panel [showFilters]="true" />
  `,
})
export class ConsignmentMonitorComponent {}
