import { Component, computed, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { IaSankeyNode, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { IaChartComponent } from './ia-chart.component';
import { IaPeriodBarComponent } from './ia-period-bar.component';
import { IndustrialAccountingStore } from './industrial-accounting.store';
import { sankeyChart } from './industrial-accounting.util';

/** Sankey of the cost flows: payables and imputed costs → structure and auxiliary centers → production centers and ABC pools → products → margin. */
@Component({
  selector: 'app-ia-cost-flows',
  imports: [
    IaChartComponent,
    IaPeriodBarComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
  ],
  template: `
    <app-page-header
      [title]="'ica.flows.title' | translate"
      [subtitle]="'ica.flows.subtitle' | translate"
    />
    <app-ia-period-bar (changed)="reload()" />

    @if (option(); as option) {
      <app-ia-chart [option]="option" [label]="'ica.flows.title' | translate" />
    } @else {
      <nz-alert
        nzType="warning"
        nzShowIcon
        [nzMessage]="'ica.flows.empty' | translate"
        data-testid="ia-flows-empty"
      />
    }
  `,
})
export class IaCostFlowsComponent implements OnInit {
  protected readonly store = inject(IndustrialAccountingStore);
  private readonly i18n = inject(TranslateService);

  protected readonly option = computed(() => {
    const sankey = this.store.sankey();

    return sankey === null || sankey.links.length === 0
      ? null
      : sankeyChart(sankey, (node) => this.label(node));
  });

  ngOnInit(): Promise<void> {
    return this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.loadSankey();
  }

  private label(node: IaSankeyNode): string {
    return node.kind === 'primary' || node.kind === 'margin'
      ? this.i18n.translate(`ica.flows.node.${node.label}`)
      : node.label;
  }
}
