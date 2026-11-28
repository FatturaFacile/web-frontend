import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EwDashboardStore } from './eyewear.stores';

/** Overview of the eyewear vertical: the catalogue figures, the lots and the work in progress at every external workshop. */
@Component({
  selector: 'app-eyewear-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EwDashboardStore],
  styleUrl: './eyewear.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EYEWEAR_DASHBOARD' | translate"
      [subtitle]="'eyewear.section.dashboardSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <span class="spacer"></span>
      <a nz-button routerLink="../collection">{{ 'NAV.EYEWEAR_COLLECTION' | translate }}</a>
      <a nz-button routerLink="../lots">{{ 'NAV.EYEWEAR_LOTS' | translate }}</a>
      <a nz-button routerLink="../bags">{{ 'NAV.EYEWEAR_BAGS' | translate }}</a>
      <a nz-button nzType="primary" routerLink="../trade-fair">{{
        'NAV.EYEWEAR_TRADE_FAIR' | translate
      }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.stats(); as stats) {
        <div class="kpi-grid">
          <nz-statistic
            data-test="kpi-models"
            [nzTitle]="'eyewear.kpi.models' | translate"
            [nzValue]="stats.models"
          ></nz-statistic>
          <nz-statistic
            data-test="kpi-variants"
            [nzTitle]="'eyewear.kpi.variants' | translate"
            [nzValue]="stats.variants"
          ></nz-statistic>
          <nz-statistic
            data-test="kpi-ready"
            [nzTitle]="'eyewear.kpi.readyVariants' | translate"
            [nzValue]="stats.ready_variants"
          ></nz-statistic>
          <nz-statistic
            data-test="kpi-production"
            [nzTitle]="'eyewear.kpi.inProductionVariants' | translate"
            [nzValue]="stats.in_production_variants"
          ></nz-statistic>
          <nz-statistic
            data-test="kpi-lots"
            [nzTitle]="'eyewear.kpi.openLots' | translate"
            [nzValue]="stats.open_lots"
          ></nz-statistic>
          <nz-statistic
            data-test="kpi-pieces"
            [nzTitle]="'eyewear.kpi.piecesInProgress' | translate"
            [nzValue]="stats.pieces_in_progress"
          ></nz-statistic>
          <nz-statistic
            data-test="kpi-bags"
            [nzTitle]="'eyewear.kpi.openBags' | translate"
            [nzValue]="stats.open_bags"
          ></nz-statistic>
          <nz-statistic
            data-test="kpi-consignment"
            [nzTitle]="'eyewear.kpi.framesInConsignment' | translate"
            [nzValue]="stats.frames_in_consignment"
          ></nz-statistic>
          <nz-statistic
            data-test="kpi-orders"
            [nzTitle]="'eyewear.kpi.orders' | translate"
            [nzValue]="stats.orders"
          ></nz-statistic>
          <nz-statistic
            data-test="kpi-documents"
            [nzTitle]="'eyewear.kpi.complianceRecords' | translate"
            [nzValue]="stats.compliance_records"
          ></nz-statistic>
        </div>

        @if (stats.over_scrap_stages > 0) {
          <nz-alert
            class="feedback"
            data-test="scrap-banner"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'eyewear.alert.overScrap' | translate: { count: stats.over_scrap_stages }"
          ></nz-alert>
        }
      }

      <h3 class="section-title">{{ 'eyewear.section.workInProgress' | translate }}</h3>
      <nz-table #table [nzData]="store.wip()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'eyewear.column.workshop' | translate }}</th>
            <th>{{ 'eyewear.column.pieces' | translate }}</th>
            <th>{{ 'eyewear.column.stages' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.subcontractor_id) {
            <tr data-test="wip-row">
              <td>{{ row.subcontractor_name ?? ('eyewear.label.inHouse' | translate) }}</td>
              <td>{{ row.pieces }}</td>
              <td>
                @for (stage of row.stages; track stage.lot_id + stage.stage) {
                  <nz-tag nzColor="blue">
                    {{ stage.lot_reference }} · {{ 'eyewear.stage.' + stage.stage | translate }} ·
                    {{ stage.quantity }}
                  </nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>
  `,
})
export class EyewearDashboardComponent implements OnInit {
  protected readonly store = inject(EwDashboardStore);

  ngOnInit(): Promise<void> {
    return this.store.load();
  }
}
