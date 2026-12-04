import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SUPPLIER_AREA_PATH } from '../../core/supplier-area.config';
import { SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { PortalDashboard } from '../../domain/portal-extras.model';
import { SupplierStateComponent } from '../../ui/supplier-ui.components';

interface Kpi {
  labelKey: string;
  value: number;
  path: string;
  alert: boolean;
}

/**
 * `/supplier-area/home`: what waits for the supplier: requests to quote, orders to confirm, counter-proposals and shipments,
 * documents that expire or are missing, and its invoices by payment status.
 */
@Component({
  selector: 'app-supplier-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzCardModule, NzStatisticModule, RouterLink, SupplierTranslatePipe, SupplierStateComponent],
  template: `
    <h1>{{ 'SUPPLIER_SELF.HOME.TITLE' | st }}</h1>
    <app-supplier-state [loading]="loading()" [error]="error()" (retry)="load()">
      @if (dashboard(); as data) {
        <section class="kpis">
          @for (kpi of kpis(); track kpi.labelKey) {
            <a [routerLink]="kpi.path" class="kpi-link">
              <nz-card [class.alert]="kpi.alert">
                <nz-statistic [nzValue]="kpi.value" [nzTitle]="kpi.labelKey | st" />
              </nz-card>
            </a>
          }
        </section>
        <nz-card [nzTitle]="'SUPPLIER_SELF.HOME.INVOICES' | st">
          <p>{{ 'SUPPLIER_SELF.HOME.INVOICES_TOTAL' | st: { count: data.invoices.total } }}</p>
          <ul class="statuses">
            @for (entry of paymentStatuses(); track entry[0]) {
              <li>{{ 'SUPPLIER_SELF.INVOICE.PAYMENT.' + entry[0] | st }}: {{ entry[1] }}</li>
            }
          </ul>
        </nz-card>
      }
    </app-supplier-state>
  `,
  styles: `
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .kpi-link {
      color: inherit;
    }
    .alert {
      border-color: #ff4d4f;
    }
    .statuses {
      margin: 0;
      padding-left: 18px;
    }
  `,
})
export class SupplierHomePageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly errors = inject(SupplierErrorFormatter);

  protected readonly dashboard = signal<PortalDashboard | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly kpis = computed<Kpi[]>(() => {
    const data = this.dashboard();
    if (data === null) {
      return [];
    }
    const base = SUPPLIER_AREA_PATH;

    return [
      { labelKey: 'SUPPLIER_SELF.HOME.OPEN_RFQS', value: data.open_rfqs, path: `${base}/rfqs`, alert: data.open_rfqs > 0 },
      { labelKey: 'SUPPLIER_SELF.HOME.ORDERS_TO_CONFIRM', value: data.orders_to_confirm, path: `${base}/orders`, alert: data.orders_to_confirm > 0 },
      { labelKey: 'SUPPLIER_SELF.HOME.PROPOSALS_PENDING', value: data.change_proposals_pending, path: `${base}/proposals`, alert: false },
      { labelKey: 'SUPPLIER_SELF.HOME.ASNS_IN_TRANSIT', value: data.asns_in_transit, path: `${base}/asns`, alert: false },
      { labelKey: 'SUPPLIER_SELF.HOME.DOCS_EXPIRING', value: data.compliance.expiring + data.compliance.expired, path: `${base}/compliance`, alert: data.compliance.expired > 0 },
      { labelKey: 'SUPPLIER_SELF.HOME.DOCS_MISSING', value: data.compliance.missing, path: `${base}/compliance`, alert: data.compliance.missing > 0 },
    ];
  });

  protected readonly paymentStatuses = computed(() => Object.entries(this.dashboard()?.invoices.by_payment_status ?? {}));

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.dashboard().subscribe({
      next: (data) => {
        this.dashboard.set(data);
        this.loading.set(false);
      },
      error: (cause: unknown) => {
        this.error.set(this.errors.message(cause));
        this.loading.set(false);
      },
    });
  }
}
