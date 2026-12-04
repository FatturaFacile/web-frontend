import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { QiCopqGroup } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CopqStore } from './copq.store';
import { QiErrorComponent } from './qi-error.component';
import { barPercent, isoDaysAgo, mergeOptions } from './quality-inspection.util';
import { ReferenceStore } from './reference.store';

/** One breakdown table: its title key, the key prefix of the row labels and the rows. */
interface BreakdownView {
  id: string;
  titleKey: string;
  /** `QI.V` for enumerations; null when the key itself is the label (a period, a product, a supplier). */
  labelPrefix: string | null;
  rows: QiCopqGroup[];
  max: number[];
}

/**
 * The COPQ dashboard: the cost of poor quality of a period with the open NCRs, the active 8D investigations, the first
 * pass yield and the quarantine stock value, and the breakdown by cost bucket, period, severity, source, disposition,
 * top products and top suppliers.
 */
@Component({
  selector: 'app-qi-copq',
  imports: [
    DecimalPipe,
    FormsModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    PageHeaderComponent,
    QiErrorComponent,
    TranslatePipe,
  ],
  providers: [CopqStore],
  styleUrl: './quality-inspection.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QI_COPQ' | translate"
      [subtitle]="'QI.HINT.copq' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field" for="qi-copq-from">
        <span>{{ 'QI.F.from' | translate }}</span>
        <input
          nz-input
          id="qi-copq-from"
          type="date"
          [ngModel]="from()"
          (ngModelChange)="from.set($event); reload()"
        />
      </label>
      <label class="field" for="qi-copq-to">
        <span>{{ 'QI.F.to' | translate }}</span>
        <input
          nz-input
          id="qi-copq-to"
          type="date"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); reload()"
        />
      </label>
      <label class="field wide" for="qi-copq-product">
        <span>{{ 'QI.F.product' | translate }}</span>
        <nz-select
          nzId="qi-copq-product"
          nzShowSearch
          nzServerSearch
          nzAllowClear
          [ngModel]="productId()"
          (ngModelChange)="productId.set($event); reload()"
          (nzOnSearch)="reference.searchProducts($event)"
        >
          @for (option of productChoices(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field wide" for="qi-copq-supplier">
        <span>{{ 'QI.F.supplier' | translate }}</span>
        <nz-select
          nzId="qi-copq-supplier"
          nzShowSearch
          nzServerSearch
          nzAllowClear
          [ngModel]="supplierId()"
          (ngModelChange)="supplierId.set($event); reload()"
          (nzOnSearch)="reference.searchSuppliers($event)"
        >
          @for (option of supplierChoices(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
    </div>

    <app-qi-error [errorKey]="store.error()"></app-qi-error>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.analytics(); as data) {
        <div class="kpi-grid" data-test="kpis">
          <div class="kpi">
            <div class="kpi-label">{{ 'QI.KPI.total_copq' | translate }}</div>
            <div class="kpi-value" data-test="total-copq">
              {{ data.kpis.total_copq | number: '1.2-2' }}
            </div>
          </div>
          <div class="kpi">
            <div class="kpi-label">{{ 'QI.KPI.open_ncrs' | translate }}</div>
            <div class="kpi-value" data-test="open-ncrs">{{ data.kpis.open_ncrs }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">{{ 'QI.KPI.active_8d' | translate }}</div>
            <div class="kpi-value" data-test="active-8d">{{ data.kpis.active_8d }}</div>
          </div>
          <div class="kpi">
            <div class="kpi-label">{{ 'QI.KPI.first_pass_yield' | translate }}</div>
            <div class="kpi-value" data-test="fpy">
              {{
                data.kpis.first_pass_yield_pct !== null
                  ? (data.kpis.first_pass_yield_pct | number: '1.0-2') + ' %'
                  : '–'
              }}
            </div>
            <div class="kpi-sub">
              {{ data.kpis.inspections_completed }} {{ 'QI.KPI.inspections_completed' | translate }}
            </div>
          </div>
          <div class="kpi">
            <div class="kpi-label">{{ 'QI.KPI.quarantine_value' | translate }}</div>
            <div class="kpi-value" data-test="quarantine-value">
              {{ data.kpis.quarantine_stock_value | number: '1.2-2' }}
            </div>
          </div>
        </div>

        <h4 class="section-title">{{ 'QI.S.copq_breakdown' | translate }}</h4>
        <div data-test="breakdown">
          @for (bucket of store.breakdown(); track bucket.key) {
            <div class="bar-row">
              <span>{{ 'QI.F.copq_' + bucket.key | translate }}</span>
              <div class="bar-track">
                <div class="bar" [style.width.%]="bucketPercent(bucket.value)"></div>
              </div>
              <span class="num">{{ bucket.value | number: '1.2-2' }}</span>
            </div>
          }
        </div>

        <div class="chart-grid">
          @for (view of views(); track view.id) {
            <section [attr.data-test]="'breakdown-' + view.id">
              <h4 class="section-title">{{ view.titleKey | translate }}</h4>
              @for (row of view.rows; track row.key) {
                <div class="bar-row">
                  @if (view.labelPrefix !== null) {
                    <span>{{ labelOf(view, row) | translate }}</span>
                  } @else {
                    <span>{{ labelOf(view, row) }}</span>
                  }
                  <div class="bar-track">
                    <div class="bar" [style.width.%]="percent(row.total_copq, view.max)"></div>
                  </div>
                  <span class="num">{{ row.total_copq | number: '1.2-2' }} · {{ row.count }}</span>
                </div>
              } @empty {
                <p class="muted">{{ 'QI.M.no_data' | translate }}</p>
              }
            </section>
          }
        </div>
      } @else if (!store.loading()) {
        <nz-empty [nzNotFoundContent]="'QI.M.no_data' | translate"></nz-empty>
      }
    </nz-spin>
  `,
})
export class CopqComponent implements OnInit {
  protected readonly store = inject(CopqStore);
  protected readonly reference = inject(ReferenceStore);

  protected readonly from = signal(isoDaysAgo(90));
  protected readonly to = signal('');
  protected readonly productId = signal<string | null>(null);
  protected readonly supplierId = signal<string | null>(null);

  protected readonly productChoices = computed(() =>
    mergeOptions(this.reference.productOptions(), this.reference.products(), [this.productId()]),
  );
  protected readonly supplierChoices = computed(() =>
    mergeOptions(this.reference.supplierOptions(), this.reference.suppliers(), [this.supplierId()]),
  );

  protected readonly views = computed<BreakdownView[]>(() => {
    const data = this.store.analytics();
    if (data === null) {
      return [];
    }
    const view = (
      id: string,
      titleKey: string,
      labelPrefix: string | null,
      rows: QiCopqGroup[],
    ): BreakdownView => ({
      id,
      titleKey,
      labelPrefix,
      rows,
      max: rows.map((row) => row.total_copq),
    });

    return [
      view('period', 'QI.S.by_period', null, data.by_period),
      view('severity', 'QI.S.by_severity', 'QI.V', data.by_severity),
      view('source', 'QI.S.by_source', 'QI.V', data.by_source_type),
      view('disposition', 'QI.S.by_disposition', 'QI.V', data.by_disposition),
      view('product', 'QI.S.top_products', null, data.by_product),
      view('supplier', 'QI.S.top_suppliers', null, data.by_supplier),
    ];
  });

  private readonly bucketMax = computed(() => this.store.breakdown().map((bucket) => bucket.value));

  ngOnInit(): void {
    void this.reference.searchProducts('');
    void this.reference.searchSuppliers('');
    void this.reload();
  }

  protected reload(): Promise<void> {
    const product = this.productId();
    const supplier = this.supplierId();
    const from = this.from();
    const to = this.to();

    return this.store
      .load({
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(product ? { product_id: product } : {}),
        ...(supplier ? { supplier_id: supplier } : {}),
      })
      .then(async () => {
        const data = this.store.analytics();
        await Promise.all([
          this.reference.ensureProducts((data?.by_product ?? []).map((row) => row.key)),
          this.reference.ensureSuppliers((data?.by_supplier ?? []).map((row) => row.key)),
        ]);
      });
  }

  protected percent(value: number, series: number[]): number {
    return barPercent(value, series);
  }

  protected bucketPercent(value: number): number {
    return barPercent(value, this.bucketMax());
  }

  /** The label of a breakdown row: a translated enumeration value, or the name of the product / supplier it stands for. */
  protected labelOf(view: BreakdownView, row: QiCopqGroup): string {
    if (view.labelPrefix !== null) {
      return `${view.labelPrefix}.${row.key}`;
    }
    if (view.id === 'product') {
      return this.reference.productLabel(row.key) || row.key;
    }
    if (view.id === 'supplier') {
      return this.reference.supplierLabel(row.key) || row.key;
    }

    return row.key;
  }
}
