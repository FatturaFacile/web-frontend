import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { TaxSimulatorPanelComponent } from './tax-simulator-panel.component';
import { TeSimulatorForm } from './tax-engine.util';

/** The tax rule simulator as a page of the tax engine. */
@Component({
  selector: 'app-tax-simulator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, TaxSimulatorPanelComponent, TranslatePipe],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.TAX_ENGINE_SIMULATOR' | translate"
      [subtitle]="'TAXENG.SIM.subtitle' | translate"
    ></app-page-header>
    <app-tax-simulator-panel></app-tax-simulator-panel>
  `,
})
export class TaxSimulatorPageComponent {}

/**
 * The simulator in a drawer, opened from an order or an invoice line ("why was this VAT code applied?"): the caller binds `open` and passes the facts
 * of the line in `prefill`; the simulation runs as soon as the drawer opens.
 */
@Component({
  selector: 'app-tax-simulator-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzDrawerModule, TaxSimulatorPanelComponent, TranslatePipe],
  template: `
    <nz-drawer
      data-test="simulator-drawer"
      [nzVisible]="open()"
      [nzWidth]="760"
      [nzTitle]="'TAXENG.SIM.drawerTitle' | translate"
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
        <app-tax-simulator-panel [prefill]="prefill()" [autoRun]="true"></app-tax-simulator-panel>
      </ng-container>
    </nz-drawer>
  `,
})
export class TaxSimulatorDrawerComponent {
  readonly open = model(false);
  readonly prefill = input<Partial<TeSimulatorForm> | null>(null);
}
