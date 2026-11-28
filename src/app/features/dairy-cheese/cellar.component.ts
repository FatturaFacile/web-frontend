import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { DairyCheeseApiService, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CarePanelComponent } from './care-panel.component';
import { CellarStore } from './cellar.store';
import { attempt } from './dairy-cheese.http';
import { DAIRY_CHEESE_MODULE, TargetOption } from './dairy-cheese.util';
import { CurvesPanelComponent } from './curves-panel.component';
import { DairyLookupsStore } from './lookups.store';
import { RackMapPanelComponent } from './rack-map-panel.component';
import { WheelsPanelComponent } from './wheels-panel.component';

/**
 * Aging cellar and visual rack map (Mod 298): the rack map of the rooms, the dual-unit wheel inventory with grading, branding and
 * sale weighing, the care scheduler and the weight loss curves.
 */
@Component({
  selector: 'app-dairy-cellar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CarePanelComponent,
    CurvesPanelComponent,
    PageHeaderComponent,
    RackMapPanelComponent,
    TranslatePipe,
    WheelsPanelComponent,
    NzAlertModule,
    NzTabsModule,
  ],
  providers: [CellarStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.DAIRY_CELLAR' | translate"></app-page-header>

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
      <nz-tab [nzTitle]="'DAIRY.TAB.RACK_MAP' | translate">
        <app-dairy-rack-map-panel
          [canWrite]="canWrite"
          [batchOptions]="batchOptions()"
        ></app-dairy-rack-map-panel>
      </nz-tab>
      <nz-tab [nzTitle]="'DAIRY.TAB.WHEELS' | translate">
        <app-dairy-wheels-panel [canWrite]="canWrite"></app-dairy-wheels-panel>
      </nz-tab>
      <nz-tab [nzTitle]="'DAIRY.TAB.CARE' | translate">
        <app-dairy-care-panel
          [canWrite]="canWrite"
          [batchOptions]="batchOptions()"
        ></app-dairy-care-panel>
      </nz-tab>
      <nz-tab [nzTitle]="'DAIRY.TAB.CURVES' | translate">
        <app-dairy-curves-panel [canWrite]="canWrite"></app-dairy-curves-panel>
      </nz-tab>
    </nz-tabs>
  `,
  styles: `
    .feedback {
      margin-bottom: 12px;
    }
  `,
})
export class CellarComponent implements OnInit {
  readonly store = inject(CellarStore);
  private readonly api = inject(DairyCheeseApiService);
  private readonly lookups = inject(DairyLookupsStore);

  readonly canWrite = inject(PermissionsService).canWrite(DAIRY_CHEESE_MODULE);
  protected readonly batchOptions = signal<TargetOption[]>([]);

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.loadRacks();
    void this.store.loadWheels(1);
    void this.store.loadCare();
    void this.store.loadCurves();
    void this.loadBatches();
  }

  private async loadBatches(): Promise<void> {
    const result = await attempt(this.api.listVatBatches());
    this.batchOptions.set(
      (result.data ?? []).map((batch) => ({
        id: batch.id,
        label: `${batch.code} · ${batch.vat_number}`,
      })),
    );
  }
}
