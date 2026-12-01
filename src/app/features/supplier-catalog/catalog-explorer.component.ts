import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule, NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzFormatEmitEvent, NzTreeModule, NzTreeNodeOptions } from 'ng-zorro-antd/tree';
import { debounceTime, distinctUntilChanged, Subject } from 'rxjs';
import { SupItem } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CatalogItemDrawerComponent } from './catalog-item-drawer.component';
import { SupplierCatalogExplorerStore, SupplierCatalogLookupStore } from './supplier-catalog.stores';
import { discountChain, feedbackOf, SupFeedback } from './supplier-catalog.util';

/**
 * Virtual supplier catalogue explorer: a debounced search over millions of staged articles (EAN / GTIN, part number, description), ETIM class,
 * merchandise group and supplier facets, price range, and the side drawer with the technical attributes and the competing offers.
 */
@Component({
  selector: 'app-catalog-explorer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CatalogItemDrawerComponent,
    CurrencyPipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCollapseModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    NzTreeModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SupplierCatalogExplorerStore],
  styleUrl: './supplier-catalog.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.SUPCAT_CATALOG' | translate" [subtitle]="'SUPCAT.UI.catalog.subtitle' | translate">
      <a nz-button nzType="primary" routerLink="/supplier-catalog/imports" header-actions data-test="new-import">
        {{ 'SUPCAT.UI.catalog.import' | translate }}
      </a>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="error.message ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="f.type" nzShowIcon [nzMessage]="f.text ?? (f.key | translate)"></nz-alert>
    }

    <div class="toolbar">
      <div class="grow">
        <nz-input-group nzSearch>
          <input
            nz-input
            data-test="search"
            [ngModel]="query()"
            (ngModelChange)="onQuery($event)"
            [placeholder]="'SUPCAT.UI.catalog.search_placeholder' | translate"
            [attr.aria-label]="'SUPCAT.UI.catalog.search_placeholder' | translate"
          />
        </nz-input-group>
      </div>
      @if (store.hasFilters()) {
        <button nz-button type="button" data-test="reset" (click)="reset()">{{ 'SUPCAT.UI.catalog.reset' | translate }}</button>
      }
    </div>

    <div class="explorer">
      <aside class="facets" [attr.aria-label]="'SUPCAT.UI.catalog.filters' | translate">
        <nz-collapse nzGhost>
          <nz-collapse-panel [nzHeader]="'SUPCAT.UI.facet.supplier' | translate" [nzActive]="true">
            <nz-select
              class="facet-select"
              style="width: 100%"
              nzMode="multiple"
              nzAllowClear
              data-test="supplier-filter"
              [ngModel]="store.filters().supplier_id ?? []"
              (ngModelChange)="store.search({ supplier_id: $event })"
              [nzPlaceHolder]="'SUPCAT.UI.facet.supplier_placeholder' | translate"
            >
              @for (supplier of store.facets().suppliers; track supplier.id) {
                <nz-option [nzValue]="supplier.id" [nzLabel]="supplier.name + ' (' + supplier.count + ')'"></nz-option>
              }
            </nz-select>
          </nz-collapse-panel>
          <nz-collapse-panel [nzHeader]="'SUPCAT.UI.facet.etim' | translate" [nzActive]="true">
            <nz-tree
              data-test="etim-tree"
              [nzData]="etimNodes()"
              [nzSelectedKeys]="selectedEtim()"
              (nzClick)="onEtim($event)"
            ></nz-tree>
          </nz-collapse-panel>
          <nz-collapse-panel [nzHeader]="'SUPCAT.UI.facet.group' | translate">
            <nz-tree [nzData]="groupNodes()" [nzSelectedKeys]="selectedGroup()" (nzClick)="onGroup($event)"></nz-tree>
          </nz-collapse-panel>
          <nz-collapse-panel [nzHeader]="'SUPCAT.UI.facet.price' | translate">
            <div class="range">
              <nz-input-number [ngModel]="store.filters().price_min ?? null" (ngModelChange)="store.search({ price_min: $event })" [nzMin]="0" [nzPlaceHolder]="'SUPCAT.UI.facet.price_min' | translate"></nz-input-number>
              <nz-input-number [ngModel]="store.filters().price_max ?? null" (ngModelChange)="store.search({ price_max: $event })" [nzMin]="0" [nzPlaceHolder]="'SUPCAT.UI.facet.price_max' | translate"></nz-input-number>
            </div>
          </nz-collapse-panel>
          <nz-collapse-panel [nzHeader]="'SUPCAT.UI.facet.status' | translate">
            <nz-select
              style="width: 100%"
              nzAllowClear
              data-test="promoted-filter"
              [ngModel]="promotedFilter()"
              (ngModelChange)="onPromoted($event)"
              [nzPlaceHolder]="'SUPCAT.UI.facet.status_placeholder' | translate"
            >
              <nz-option nzValue="virtual" [nzLabel]="'SUPCAT.V.virtual' | translate"></nz-option>
              <nz-option nzValue="promoted" [nzLabel]="'SUPCAT.V.promoted' | translate"></nz-option>
            </nz-select>
          </nz-collapse-panel>
        </nz-collapse>
      </aside>

      <section>
        <nz-table
          nzSize="small"
          nzShowSizeChanger
          data-test="items"
          [nzFrontPagination]="false"
          [nzData]="store.items()"
          [nzLoading]="store.loading()"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.filters().page ?? 1"
          [nzPageSize]="store.filters().per_page ?? 25"
          [nzScroll]="{ x: '1180px' }"
          (nzQueryParams)="onQuery$($event)"
        >
          <thead>
            <tr>
              <th>{{ 'SUPCAT.UI.col.supplier' | translate }}</th>
              <th>{{ 'SUPCAT.UI.col.mpn' | translate }}</th>
              <th>{{ 'SUPCAT.UI.col.ean' | translate }}</th>
              <th>{{ 'SUPCAT.UI.col.description' | translate }}</th>
              <th>{{ 'SUPCAT.UI.col.etim' | translate }}</th>
              <th class="num">{{ 'SUPCAT.UI.col.list_price' | translate }}</th>
              <th>{{ 'SUPCAT.UI.col.discount' | translate }}</th>
              <th class="num">{{ 'SUPCAT.UI.col.net_price' | translate }}</th>
              <th class="num">{{ 'SUPCAT.UI.col.moq' | translate }}</th>
              <th class="num">{{ 'SUPCAT.UI.col.lead_time' | translate }}</th>
              <th>{{ 'SUPCAT.UI.col.status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (item of store.items(); track item.id) {
              <tr class="clickable" tabindex="0" (click)="open(item)" (keydown.enter)="open(item)">
                <td>{{ item.supplier_name }}</td>
                <td class="nowrap">{{ item.manufacturer_code }}</td>
                <td class="nowrap">{{ item.ean_gtin }}</td>
                <td>{{ item.short_description }}</td>
                <td>
                  @if (item.etim_class_code) {
                    <nz-tag nzColor="blue">{{ item.etim_class_code }}</nz-tag>
                  }
                </td>
                <td class="num">{{ item.unit_list_price | currency: item.currency : 'symbol' : '1.2-4' }}</td>
                <td class="nowrap">{{ chain(item) }}</td>
                <td class="num">
                  <strong>{{ item.net_price | currency: item.currency : 'symbol' : '1.2-4' }}</strong>
                </td>
                <td class="num">{{ item.moq | number: '1.0-3' }}</td>
                <td class="num">{{ item.lead_time_days ?? '' }}</td>
                <td>
                  @if (item.is_promoted) {
                    <nz-tag nzColor="green">{{ 'SUPCAT.V.promoted' | translate }}</nz-tag>
                  } @else {
                    <nz-tag>{{ 'SUPCAT.V.virtual' | translate }}</nz-tag>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (store.meta()?.total_capped) {
          <p class="hint" data-test="capped">{{ 'SUPCAT.UI.catalog.capped' | translate: { count: store.meta()?.total ?? 0 } }}</p>
        }
      </section>
    </div>

    <app-catalog-item-drawer
      [visible]="store.detail() !== null || store.detailLoading()"
      [detail]="store.detail()"
      [loading]="store.detailLoading()"
      [promoting]="promoting()"
      (closed)="store.closeItem()"
      (promote)="promote()"
      (compare)="compare()"
    />
  `,
})
export class CatalogExplorerComponent implements OnInit {
  protected readonly store = inject(SupplierCatalogExplorerStore);
  private readonly lookups = inject(SupplierCatalogLookupStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly query = signal('');
  protected readonly feedback = signal<SupFeedback | null>(null);
  protected readonly promoting = signal(false);
  private readonly typed$ = new Subject<string>();

  protected readonly etimNodes = computed<NzTreeNodeOptions[]>(() =>
    this.store.facets().etim_classes.map((facet) => ({ title: `${facet.code} (${facet.count})`, key: facet.code, isLeaf: true })),
  );
  protected readonly groupNodes = computed<NzTreeNodeOptions[]>(() =>
    this.store.facets().merchandise_groups.map((facet) => ({ title: `${facet.code} (${facet.count})`, key: facet.code, isLeaf: true })),
  );
  protected readonly selectedEtim = computed(() => (this.store.filters().etim_class ? [this.store.filters().etim_class as string] : []));
  protected readonly selectedGroup = computed(() => (this.store.filters().merchandise_group ? [this.store.filters().merchandise_group as string] : []));
  protected readonly promotedFilter = computed(() => {
    const promoted = this.store.filters().promoted;
    return promoted === true ? 'promoted' : promoted === false ? 'virtual' : null;
  });

  constructor() {
    this.typed$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe((text) => {
      void this.store.search({ q: text });
    });
  }

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.refresh();
  }

  protected onQuery(text: string): void {
    this.query.set(text);
    this.typed$.next(text.trim());
  }

  protected reset(): void {
    this.query.set('');
    void this.store.reset();
  }

  protected onEtim(event: NzFormatEmitEvent): void {
    const key = event.node?.key ?? null;
    void this.store.search({ etim_class: key === this.store.filters().etim_class ? undefined : (key ?? undefined) });
  }

  protected onGroup(event: NzFormatEmitEvent): void {
    const key = event.node?.key ?? null;
    void this.store.search({ merchandise_group: key === this.store.filters().merchandise_group ? undefined : (key ?? undefined) });
  }

  protected onPromoted(value: 'promoted' | 'virtual' | null): void {
    void this.store.search({ promoted: value === null ? '' : value === 'promoted' });
  }

  protected onQuery$(params: NzTableQueryParams): void {
    const { pageIndex, pageSize } = params;
    const filters = this.store.filters();

    if (pageIndex !== (filters.page ?? 1) || pageSize !== (filters.per_page ?? 25)) {
      void this.store.goToPage(pageSize !== (filters.per_page ?? 25) ? 1 : pageIndex, pageSize);
    }
  }

  protected chain(item: SupItem): string {
    return discountChain(item.discounts);
  }

  protected open(item: SupItem): void {
    void this.store.openItem(item.id);
  }

  protected async promote(): Promise<void> {
    const detail = this.store.detail();

    if (detail === null) {
      return;
    }

    this.promoting.set(true);
    const outcome = await this.store.promote(detail.id);
    this.promoting.set(false);
    this.feedback.set(feedbackOf(outcome, outcome.result?.created === false ? 'SUPCAT.UI.drawer.linked' : 'SUPCAT.UI.drawer.promoted'));
  }

  protected compare(): void {
    const detail = this.store.detail();

    if (detail !== null) {
      void this.router.navigate(['/supplier-catalog/comparison'], { queryParams: { item: detail.id } });
    }
  }
}
