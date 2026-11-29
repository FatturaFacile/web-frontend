import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CollectionStore } from './collection.store';
import { DAIRY_CHEESE_MODULE, DAIRY_CHEESE_SETTLE_MODULE } from './dairy-cheese.util';
import { IntakePanelComponent } from './intake-panel.component';
import { LabPanelComponent } from './lab-panel.component';
import { DairyLookupsStore } from './lookups.store';
import { PricingPanelComponent } from './pricing-panel.component';
import { RegistryPanelComponent } from './registry-panel.component';
import { SettlementsPanelComponent } from './settlements-panel.component';

/**
 * Milk collection and quality lab (Mod 298): the intake ledger with its quick-entry grid, the laboratory results and import
 * wizard, the quality pricing grids, the monthly settlements and the breeder and tank registry.
 */
@Component({
  selector: 'app-dairy-collection',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IntakePanelComponent,
    LabPanelComponent,
    PageHeaderComponent,
    PricingPanelComponent,
    RegistryPanelComponent,
    SettlementsPanelComponent,
    TranslatePipe,
    NzAlertModule,
    NzTabsModule,
  ],
  providers: [CollectionStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.DAIRY_COLLECTION' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="error | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'DAIRY.TAB.INTAKE' | translate">
        <app-dairy-intake-panel [canWrite]="canWrite"></app-dairy-intake-panel>
      </nz-tab>
      <nz-tab [nzTitle]="'DAIRY.TAB.LAB' | translate">
        <app-dairy-lab-panel [canWrite]="canWrite"></app-dairy-lab-panel>
      </nz-tab>
      <nz-tab [nzTitle]="'DAIRY.TAB.PRICING' | translate">
        <app-dairy-pricing-panel [canWrite]="canWrite"></app-dairy-pricing-panel>
      </nz-tab>
      <nz-tab [nzTitle]="'DAIRY.TAB.SETTLEMENTS' | translate">
        <app-dairy-settlements-panel
          [canWrite]="canSettle"
          [canSettle]="canSettle"
        ></app-dairy-settlements-panel>
      </nz-tab>
      <nz-tab [nzTitle]="'DAIRY.TAB.REGISTRY' | translate">
        <app-dairy-registry-panel [canWrite]="canWrite"></app-dairy-registry-panel>
      </nz-tab>
    </nz-tabs>
  `,
  styles: `
    .feedback {
      margin-bottom: 12px;
    }
  `,
})
export class CollectionComponent implements OnInit {
  readonly store = inject(CollectionStore);
  private readonly lookups = inject(DairyLookupsStore);
  private readonly permissions = inject(PermissionsService);

  readonly canWrite = this.permissions.canWrite(DAIRY_CHEESE_MODULE);
  readonly canSettle = this.permissions.canWrite(DAIRY_CHEESE_SETTLE_MODULE);

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.loadDeliveries(1);
    void this.store.loadTests();
    void this.store.loadGrids();
    void this.store.loadSettlements();
    void this.store.loadRegistry();
  }
}
