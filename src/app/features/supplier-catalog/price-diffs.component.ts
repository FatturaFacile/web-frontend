import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SupplierCatalogPriceDiffStore } from './supplier-catalog.stores';

/**
 * Price diff alert centre: the price list imports with their changes. A banner flags the reports that hold increases above the alert threshold,
 * the table opens a report to review the changed articles and protect the margin of the promoted products.
 */
@Component({
  selector: 'app-price-diffs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, NzAlertModule, NzButtonModule, NzTableModule, NzTagModule, PageHeaderComponent, RouterLink, TranslatePipe],
  providers: [SupplierCatalogPriceDiffStore],
  styleUrl: './supplier-catalog.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.SUPCAT_PRICE_DIFFS' | translate" [subtitle]="'SUPCAT.UI.diffs.subtitle' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="error.message ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
    }
    @if (alerts() > 0) {
      <nz-alert
        class="feedback"
        data-test="alert-banner"
        nzType="warning"
        nzShowIcon
        [nzMessage]="'SUPCAT.UI.diffs.banner' | translate: { reports: alerts(), items: alertItems() }"
        [nzDescription]="'SUPCAT.UI.diffs.banner_hint' | translate"
      ></nz-alert>
    }

    <nz-table nzSize="small" data-test="reports" [nzData]="store.reports()" [nzLoading]="store.loading()" [nzFrontPagination]="false">
      <thead>
        <tr>
          <th>{{ 'SUPCAT.UI.col.supplier' | translate }}</th>
          <th>{{ 'SUPCAT.UI.imports.file' | translate }}</th>
          <th>{{ 'SUPCAT.UI.imports.created' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.compared' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.changed' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.above' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.new' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.promoted' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (report of store.reports(); track report.id) {
          <tr>
            <td>{{ report.supplier_name }}</td>
            <td>{{ report.import_file_name }}</td>
            <td class="nowrap">{{ report.generated_at ?? report.created_at | date: 'short' }}</td>
            <td class="num">{{ report.items_compared | number }}</td>
            <td class="num">{{ report.items_changed | number }}</td>
            <td class="num">
              @if (report.items_above_threshold > 0) {
                <nz-tag nzColor="red">{{ report.items_above_threshold | number }} &gt; {{ report.threshold_percent }}%</nz-tag>
              } @else {
                0
              }
            </td>
            <td class="num">{{ report.items_new | number }}</td>
            <td class="num">{{ report.promoted_impacted | number }}</td>
            <td><a nz-button nzType="link" [routerLink]="['/supplier-catalog/price-diffs', report.id]">{{ 'SUPCAT.UI.diffs.open' | translate }}</a></td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class PriceDiffsComponent implements OnInit {
  protected readonly store = inject(SupplierCatalogPriceDiffStore);

  protected readonly alerts = computed(() => this.store.reports().filter((report) => report.items_above_threshold > 0).length);
  protected readonly alertItems = computed(() => this.store.reports().reduce((total, report) => total + report.items_above_threshold, 0));

  ngOnInit(): void {
    void this.store.loadReports();
  }
}
