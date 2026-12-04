import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { catchError, debounceTime, distinctUntilChanged, of, Subject, switchMap } from 'rxjs';
import { SupItem, SupMatrixLine, SupOffer, SupStrategy, SupplierCatalogApiService } from '@core';
import { PageHeaderComponent, RadioControlDirective, TranslatePipe } from '@shared';
import { SupComparisonState, SupplierCatalogComparisonStore } from './supplier-catalog.stores';
import { allocationOf, allocationsOf, discountChain, feedbackOf, offerOf, parseMaterialLines, strategiesOf, SupFeedback } from './supplier-catalog.util';

/**
 * Multi-supplier best-buy comparator. Material lines come from the catalogue search, a pasted list, a quote, a bill of materials or a purchase
 * requisition; the matrix shows every supplier's net price, discount chain, minimum order quantity and lead time per line, highlights the best
 * price and the fastest offer, and the strategy cards price the lowest cost split, the fastest delivery and the single supplier consolidation.
 * A click on an offer overrides the choice of a line (manual strategy). The chosen allocation becomes draft purchase orders.
 */
@Component({
  selector: 'app-price-comparison',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzRadioModule,
    RadioControlDirective,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SupplierCatalogComparisonStore],
  styleUrl: './supplier-catalog.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.SUPCAT_COMPARISON' | translate" [subtitle]="'SUPCAT.UI.comparison.subtitle' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="error.message ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="f.type" nzShowIcon [nzMessage]="f.text ?? (f.key | translate)"></nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'SUPCAT.UI.comparison.tab_search' | translate">
        <nz-select
          style="width: 100%"
          nzShowSearch
          nzServerSearch
          nzAllowClear
          data-test="item-search"
          [ngModel]="null"
          [nzLoading]="searching()"
          [nzPlaceHolder]="'SUPCAT.UI.comparison.search_placeholder' | translate"
          (nzOnSearch)="typed$.next($event)"
          (ngModelChange)="addFromCatalog($event)"
        >
          @for (item of found(); track item.id) {
            <nz-option [nzValue]="item.id" [nzLabel]="(item.manufacturer_code ?? item.supplier_sku) + ' - ' + (item.short_description ?? '')"></nz-option>
          }
        </nz-select>
      </nz-tab>
      <nz-tab [nzTitle]="'SUPCAT.UI.comparison.tab_paste' | translate">
        <textarea nz-input rows="4" data-test="paste" [ngModel]="pasted()" (ngModelChange)="pasted.set($event)" [placeholder]="'SUPCAT.UI.comparison.paste_placeholder' | translate"></textarea>
        <button nz-button type="button" class="section-title" data-test="paste-add" [disabled]="pasted().trim() === ''" (click)="addPasted()">{{ 'SUPCAT.UI.comparison.paste_add' | translate }}</button>
      </nz-tab>
      <nz-tab [nzTitle]="'SUPCAT.UI.comparison.tab_documents' | translate">
        <div class="toolbar">
          <div class="field grow">
            <label for="supcat-price-comparison-1">{{ 'SUPCAT.UI.comparison.quote_id' | translate }}</label>
            <input id="supcat-price-comparison-1" nz-input data-test="quote-id" [ngModel]="source().quote_id ?? ''" (ngModelChange)="setSource({ quote_id: $event || null })" />
          </div>
          <div class="field grow">
            <label for="supcat-price-comparison-2">{{ 'SUPCAT.UI.comparison.bom_id' | translate }}</label>
            <input id="supcat-price-comparison-2" nz-input data-test="bom-id" [ngModel]="source().bom_id ?? ''" (ngModelChange)="setSource({ bom_id: $event || null })" />
          </div>
          <div class="field grow">
            <label for="supcat-price-comparison-3">{{ 'SUPCAT.UI.comparison.request_id' | translate }}</label>
            <input id="supcat-price-comparison-3" nz-input data-test="request-id" [ngModel]="source().purchase_request_id ?? ''" (ngModelChange)="setSource({ purchase_request_id: $event || null })" />
          </div>
          <div class="field">
            <label for="supcat-price-comparison-4">{{ 'SUPCAT.UI.comparison.multiplier' | translate }}</label>
            <nz-input-number nzId="supcat-price-comparison-4" [nzMin]="0.0001" [ngModel]="source().quantity ?? 1" (ngModelChange)="setSource({ quantity: $event })"></nz-input-number>
          </div>
        </div>
        <p class="hint">{{ 'SUPCAT.UI.comparison.documents_hint' | translate }}</p>
      </nz-tab>
    </nz-tabs>

    <nz-table nzSize="small" data-test="lines" class="section-title" [nzData]="store.lines()" [nzFrontPagination]="false" [nzShowPagination]="false">
      <thead>
        <tr>
          <th>{{ 'SUPCAT.UI.col.mpn' | translate }}</th>
          <th>{{ 'SUPCAT.UI.col.ean' | translate }}</th>
          <th>{{ 'SUPCAT.UI.col.description' | translate }}</th>
          <th>{{ 'SUPCAT.UI.comparison.quantity' | translate }}</th>
          <th>{{ 'SUPCAT.UI.comparison.max_lead' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (line of store.lines(); track $index) {
          <tr>
            <td>{{ line.manufacturer_code }}</td>
            <td>{{ line.ean_gtin }}</td>
            <td>{{ line.description }}</td>
            <td><nz-input-number [nzMin]="0.0001" [ngModel]="line.quantity" (ngModelChange)="store.updateLine($index, { quantity: $event ?? 1 })"></nz-input-number></td>
            <td><nz-input-number [nzMin]="0" [ngModel]="line.max_lead_time_days ?? null" (ngModelChange)="store.updateLine($index, { max_lead_time_days: $event })"></nz-input-number></td>
            <td><button nz-button nzType="link" nzDanger type="button" (click)="store.removeLine($index)">{{ 'SUPCAT.UI.delete' | translate }}</button></td>
          </tr>
        }
      </tbody>
    </nz-table>

    <div class="toolbar">
      <button nz-button nzType="primary" type="button" data-test="evaluate" [disabled]="!store.canEvaluate()" [nzLoading]="store.evaluating()" (click)="evaluate()">
        {{ 'SUPCAT.UI.comparison.evaluate' | translate }}
      </button>
      <button nz-button type="button" data-test="clear" (click)="clear()">{{ 'SUPCAT.UI.comparison.clear' | translate }}</button>
    </div>

    <nz-spin [nzSpinning]="store.evaluating()">
      @if (store.matrix(); as matrix) {
        @for (warning of matrix.warnings; track warning) {
          <nz-alert class="feedback" nzType="warning" nzShowIcon [nzMessage]="'SUPCAT.UI.comparison.warning' | translate: { detail: warning }"></nz-alert>
        }
        @if (matrix.unmatched.length > 0) {
          <nz-alert class="feedback" data-test="unmatched" nzType="warning" nzShowIcon [nzMessage]="'SUPCAT.UI.comparison.unmatched' | translate: { lines: matrix.unmatched.join(', ') }"></nz-alert>
        }

        <nz-radio-group class="summary-cards" data-test="strategies" [ngModel]="strategy()" (ngModelChange)="strategy.set($event)">
          @for (name of strategies(); track name) {
            @if (matrix.strategies[name]; as summary) {
              <label [attr.for]="'supcat-strategy-' + name" appRadioControl class="card" nz-radio [nzValue]="name" [class.selected]="strategy() === name" [attr.data-test]="'strategy-' + name">
                <div>
                  <strong>{{ 'SUPCAT.V.' + name | translate }}</strong>
                </div>
                <div class="total">{{ summary.total_net | currency: matrix.base_currency : 'symbol' : '1.2-2' }}</div>
                @if (summary.total_landed !== undefined && summary.total_landed !== summary.total_net) {
                  <div class="hint" data-test="landed-total">{{ 'SUPCAT.UI.comparison.landed_total' | translate }}: {{ summary.total_landed | currency: matrix.base_currency : 'symbol' : '1.2-2' }}</div>
                }
                <div class="hint">{{ 'SUPCAT.UI.comparison.savings_list' | translate }}: {{ summary.savings_vs_list | currency: matrix.base_currency : 'symbol' : '1.2-2' }}</div>
                <div class="hint">{{ 'SUPCAT.UI.comparison.savings_single' | translate }}: {{ summary.savings_vs_single | currency: matrix.base_currency : 'symbol' : '1.2-2' }}</div>
                @if (summary.longest_lead_time_days !== null) {
                  <div class="hint">{{ 'SUPCAT.UI.comparison.longest_lead' | translate: { count: summary.longest_lead_time_days } }}</div>
                }
                @if (summary.uncovered_lines > 0) {
                  <nz-tag nzColor="orange">{{ 'SUPCAT.UI.comparison.uncovered' | translate: { count: summary.uncovered_lines } }}</nz-tag>
                }
              </label>
            }
          }
        </nz-radio-group>

        <nz-table class="matrix" nzSize="small" data-test="matrix" [nzData]="matrix.lines" [nzFrontPagination]="false" [nzShowPagination]="false" [nzScroll]="{ x: matrix.suppliers.length * 190 + 360 + 'px' }">
          <thead>
            <tr>
              <th nzLeft>{{ 'SUPCAT.UI.comparison.material' | translate }}</th>
              <th class="num">{{ 'SUPCAT.UI.comparison.quantity' | translate }}</th>
              @for (supplier of matrix.suppliers; track supplier.id) {
                <th>{{ supplier.name }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (line of matrix.lines; track line.key) {
              <tr>
                <td nzLeft>
                  <div>{{ line.description ?? line.identity.manufacturer_code ?? line.identity.ean_gtin }}</div>
                  <div class="hint">{{ line.identity.manufacturer_code }} {{ line.identity.ean_gtin }}</div>
                </td>
                <td class="num">{{ line.quantity | number: '1.0-4' }}</td>
                @for (supplier of matrix.suppliers; track supplier.id) {
                  @if (offer(line, supplier.id); as o) {
                    <td
                      class="offer"
                      tabindex="0"
                      [class.best]="o.best_price"
                      [class.chosen]="chosen(line.key, o)"
                      [attr.data-test]="'offer-' + line.key + '-' + supplier.id"
                      (click)="choose(line, o)"
                      (keydown.enter)="choose(line, o)"
                    >
                      <div class="offer-line">
                        <span>{{ 'SUPCAT.UI.col.list_price' | translate }}</span
                        ><span>{{ o.list_unit | currency: matrix.base_currency : 'symbol' : '1.2-4' }}</span>
                      </div>
                      <div class="offer-line">
                        <span>{{ discount(o) }}</span
                        ><strong>{{ o.net_unit | currency: matrix.base_currency : 'symbol' : '1.2-4' }}</strong>
                      </div>
                      <div class="offer-line">
                        <span>{{ 'SUPCAT.UI.comparison.line_total' | translate }}</span
                        ><span>{{ o.total_net | currency: matrix.base_currency : 'symbol' : '1.2-2' }}</span>
                      </div>
                      <div>
                        @if (o.moq_penalty) {
                          <nz-tag nzColor="orange">{{ 'SUPCAT.UI.comparison.moq_warning' | translate: { quantity: o.effective_quantity ?? 0 } }}</nz-tag>
                        }
                        @if (o.lead_time_days !== null) {
                          <nz-tag [nzColor]="o.fastest ? 'green' : 'default'">{{ 'SUPCAT.UI.days' | translate: { count: o.lead_time_days } }}</nz-tag>
                        }
                        @if (o.best_price) {
                          <nz-tag nzColor="green">{{ 'SUPCAT.UI.comparison.best_price' | translate }}</nz-tag>
                        }
                        @if (o.duty_rate_percent) {
                          <nz-tag [nzColor]="o.preferential_applied ? 'green' : 'default'" data-test="duty">{{ 'SUPCAT.UI.comparison.duty' | translate: { rate: o.duty_rate_percent } }}</nz-tag>
                        }
                        @if (o.preferential_applied && !o.duty_rate_percent) {
                          <nz-tag nzColor="green" data-test="duty-free">{{ 'SUPCAT.UI.comparison.duty_free' | translate }}</nz-tag>
                        }
                        @if (o.origin_warning) {
                          <nz-tag nzColor="orange" data-test="origin-warning">{{ 'SUPCAT.UI.comparison.origin_warning' | translate }}</nz-tag>
                        }
                        @if (o.best_landed) {
                          <nz-tag nzColor="blue">{{ 'SUPCAT.UI.comparison.best_landed' | translate }}</nz-tag>
                        }
                        @if (o.excluded_by_lead_time) {
                          <nz-tag nzColor="red">{{ 'SUPCAT.UI.comparison.too_slow' | translate }}</nz-tag>
                        }
                      </div>
                    </td>
                  } @else {
                    <td class="hint">—</td>
                  }
                }
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="toolbar section-title">
          <button nz-button nzType="primary" nzSize="large" type="button" data-test="create-orders" [disabled]="allocations().length === 0" [nzLoading]="store.ordering()" (click)="createOrders()">
            {{ 'SUPCAT.UI.comparison.create_orders' | translate }}
          </button>
        </div>

        @if (store.orders().length > 0) {
          <nz-alert nzType="success" nzShowIcon data-test="orders-created" [nzMessage]="'SUPCAT.UI.comparison.orders_created' | translate: { count: store.orders().length }" [nzDescription]="ordersTpl"></nz-alert>
          <ng-template #ordersTpl>
            @for (order of store.orders(); track order.purchase_order_id) {
              <a [routerLink]="['/procurement/orders']"
                ><nz-tag nzColor="green">{{ order.po_number }} · {{ order.supplier_name }}</nz-tag></a
              >
            }
          </ng-template>
        }
      }
    </nz-spin>
  `,
})
export class PriceComparisonComponent implements OnInit {
  protected readonly store = inject(SupplierCatalogComparisonStore);
  private readonly api = inject(SupplierCatalogApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly feedback = signal<SupFeedback | null>(null);
  protected readonly strategy = signal<SupStrategy>('lowest_cost');
  protected readonly pasted = signal('');
  protected readonly found = signal<SupItem[]>([]);
  protected readonly searching = signal(false);
  protected readonly typed$ = new Subject<string>();

  protected readonly source = this.store.source;
  protected readonly strategies = computed(() => strategiesOf(this.store.matrix()));
  protected readonly summary = computed(() => this.store.matrix()?.strategies[this.strategy()]);
  protected readonly allocations = computed(() => allocationsOf(this.summary()));

  constructor() {
    this.typed$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((text) => {
          this.searching.set(true);
          return this.api.searchItems({ q: text, per_page: 20 }).pipe(catchError(() => of({ data: [] as SupItem[] })));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.found.set(result.data);
        this.searching.set(false);
      });
  }

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const quote = params.get('quote_id');
    const bom = params.get('bom_id');
    const request = params.get('purchase_request_id');
    const item = params.get('item');

    if (quote || bom || request) {
      this.store.setSource({ quote_id: quote, bom_id: bom, purchase_request_id: request });
    }

    if (item) {
      this.store.addLine({ item_id: item, quantity: 1 });
      void this.evaluate();
    }
  }

  protected offer(line: SupMatrixLine, supplierId: string): SupOffer | null {
    return offerOf(line, supplierId);
  }

  protected discount(offer: SupOffer): string {
    return discountChain(offer.discounts);
  }

  protected chosen(lineKey: string, offer: SupOffer): boolean {
    return allocationOf(this.summary(), lineKey)?.item_id === offer.item_id;
  }

  protected setSource(changes: Partial<SupComparisonState['source']>): void {
    this.store.setSource({ ...this.store.source(), ...changes });
  }

  protected addFromCatalog(id: string | null): void {
    const item = this.found().find((candidate) => candidate.id === id);

    if (item !== undefined) {
      this.store.addLine({
        item_id: item.id,
        ean_gtin: item.ean_gtin,
        manufacturer_code: item.manufacturer_code,
        manufacturer_name: item.manufacturer_name,
        description: item.short_description,
        quantity: Math.max(1, item.moq),
      });
    }
  }

  protected addPasted(): void {
    this.store.addLines(parseMaterialLines(this.pasted()));
    this.pasted.set('');
  }

  protected async evaluate(): Promise<void> {
    const outcome = await this.store.evaluate();
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, ''));
  }

  protected clear(): void {
    this.store.clear();
    this.feedback.set(null);
  }

  /** A click on an offer overrides the supplier of the line: the API prices the manual strategy and the screen switches to it. */
  protected async choose(line: SupMatrixLine, offer: SupOffer): Promise<void> {
    if (offer.excluded_by_lead_time) {
      return;
    }

    this.store.override(line.key, offer.supplier_id);
    await this.evaluate();
    this.strategy.set('manual');
  }

  protected async createOrders(): Promise<void> {
    const outcome = await this.store.createOrders(this.allocations());
    this.feedback.set(outcome.ok ? { type: 'success', key: 'SUPCAT.UI.comparison.orders_ready', text: null } : feedbackOf(outcome, ''));
  }
}
