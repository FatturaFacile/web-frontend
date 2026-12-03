import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { SupplierAreaDashboard, SupplierPortalAreaApiService } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PAYMENT_STATUSES, PROCESSING_STATUSES, statusStyle } from './supplier-area.utils';

/** Home page of the supplier portal: what waits for the supplier, at a glance. */
@Component({
  selector: 'app-area-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzCardModule, NzSpinModule, NzStatisticModule, NzTagModule, RouterLink, TranslatePipe],
  template: `
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    } @else if (data(); as d) {
      <div class="kpis">
        <nz-card><a routerLink="/supplier-portal-area/rfqs"><nz-statistic [nzValue]="d.open_rfqs" [nzTitle]="'SUPPLIER_AREA.KPI_OPEN_RFQS' | translate" /></a></nz-card>
        <nz-card><a routerLink="/supplier-portal-area/orders"><nz-statistic [nzValue]="d.orders_to_confirm" [nzTitle]="'SUPPLIER_AREA.KPI_ORDERS_TO_CONFIRM' | translate" /></a></nz-card>
        <nz-card><a routerLink="/supplier-portal-area/orders"><nz-statistic [nzValue]="d.amendments_pending" [nzTitle]="'SUPPLIER_AREA.KPI_AMENDMENTS_PENDING' | translate" /></a></nz-card>
        <nz-card><a routerLink="/supplier-portal-area/asns"><nz-statistic [nzValue]="d.asns_in_transit" [nzTitle]="'SUPPLIER_AREA.KPI_ASNS_IN_TRANSIT' | translate" /></a></nz-card>
        <nz-card><a routerLink="/supplier-portal-area/compliance"><nz-statistic [nzValue]="d.compliance.expiring + d.compliance.expired" [nzTitle]="'SUPPLIER_AREA.KPI_EXPIRING_DOCUMENTS' | translate" /></a></nz-card>
        <nz-card><a routerLink="/supplier-portal-area/compliance"><nz-statistic [nzValue]="d.compliance.missing" [nzTitle]="'SUPPLIER_AREA.KPI_MISSING_DOCUMENTS' | translate" /></a></nz-card>
      </div>
      <nz-card [nzTitle]="'SUPPLIER_AREA.KPI_INVOICES' | translate" class="invoices">
        @for (entry of payments(); track entry.status) {
          <nz-tag [nzColor]="entry.style.color">{{ entry.style.label | translate }}: {{ entry.count }}</nz-tag>
        }
        @for (entry of processing(); track entry.status) {
          <nz-tag [nzColor]="entry.style.color">{{ entry.style.label | translate }}: {{ entry.count }}</nz-tag>
        }
      </nz-card>
    } @else {
      <nz-spin />
    }
  `,
  styles: `
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }
  `,
})
export class AreaDashboardComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly data = signal<SupplierAreaDashboard | null>(null);
  readonly error = signal(false);
  readonly payments = computed(() => this.entries(this.data()?.invoices.by_payment_status ?? {}, PAYMENT_STATUSES));
  readonly processing = computed(() => this.entries(this.data()?.invoices.by_processing_status ?? {}, PROCESSING_STATUSES));

  ngOnInit(): void {
    this.api
      .getDashboard()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.data.set(res.data), error: () => this.error.set(true) });
  }

  private entries(counts: Record<string, number>, map: Parameters<typeof statusStyle>[0]) {
    return Object.entries(counts).map(([status, count]) => ({ status, count, style: statusStyle(map, status) }));
  }
}
