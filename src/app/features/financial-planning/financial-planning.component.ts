import { ChangeDetectionStrategy, Component, effect, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PermissionsService, SfpItemsKind } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ChartsPanelComponent } from './charts-panel.component';
import { DriverPanelComponent } from './driver-panel.component';
import { FinancialPlanningStore } from './financial-planning.store';
import { GovernancePanelComponent } from './governance-panel.component';
import { PlanCommandCenterComponent } from './plan-command-center.component';
import { PlanItemsDrawerComponent } from './plan-items-drawer.component';
import { StatementGridComponent } from './statement-grid.component';

export const SFP_MODULE = 'strategic_financial_planning';

const TAB_CHARTS = 3;

/**
 * Strategic financial planning (Mod 228): the command center on top, then the scenario and driver workbench, the three statements, the
 * governance and covenant early warning and the charts. The store is provided by the route.
 */
@Component({
  selector: 'app-financial-planning',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PageHeaderComponent,
    TranslatePipe,
    PlanCommandCenterComponent,
    DriverPanelComponent,
    StatementGridComponent,
    GovernancePanelComponent,
    ChartsPanelComponent,
    PlanItemsDrawerComponent,
    NzAlertModule,
    NzSpinModule,
    NzTabsModule,
  ],
  template: `
    <app-page-header [title]="'PAGE_TITLE.STRATEGIC_FINANCIAL_PLANNING' | translate"></app-page-header>
    <p class="subtitle">{{ 'sfp.subtitle' | translate }}</p>

    @if (store.error(); as key) {
      <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()" data-testid="sfp-error"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <app-sfp-command-center [readonly]="!canWrite" />

      @if (store.plan()) {
        <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="tab.set($event)" data-testid="sfp-tabs">
          <nz-tab [nzTitle]="'sfp.tab.workbench' | translate">
            <ng-template nz-tab>
              <app-sfp-driver-panel [readonly]="!canWrite" (openItems)="items.set($event)" />
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'sfp.tab.statements' | translate">
            <ng-template nz-tab><app-sfp-statement-grid /></ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'sfp.tab.governance' | translate">
            <ng-template nz-tab><app-sfp-governance-panel /></ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'sfp.tab.charts' | translate">
            <ng-template nz-tab><app-sfp-charts-panel /></ng-template>
          </nz-tab>
        </nz-tabs>
      }
    </nz-spin>

    <app-sfp-items-drawer [(kind)]="items" [readonly]="!canWrite" />
  `,
  styles: `
    .subtitle {
      opacity: 0.7;
      margin-bottom: 16px;
    }
  `,
})
export class FinancialPlanningComponent implements OnInit {
  protected readonly store = inject(FinancialPlanningStore);
  protected readonly canWrite = inject(PermissionsService).canWrite(SFP_MODULE);

  protected readonly tab = signal(0);
  protected readonly items = signal<SfpItemsKind | null>(null);

  constructor() {
    // "Compare all" shows the trajectories of every scenario.
    effect(() => {
      if (this.store.compareMode()) {
        this.tab.set(TAB_CHARTS);
      }
    });
  }

  ngOnInit(): void {
    void this.store.init();
  }
}
