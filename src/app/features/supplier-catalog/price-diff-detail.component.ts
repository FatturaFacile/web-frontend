import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule, NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SupDiffFilters, SupDiffItem, SupMarginMode, SupMarginSummary } from '@core';
import { PageHeaderComponent, RadioControlDirective, TranslatePipe } from '@shared';
import { SupplierCatalogPriceDiffStore } from './supplier-catalog.stores';
import { canRecalculate, deltaColor, feedbackOf, SupFeedback } from './supplier-catalog.util';

/**
 * One price diff report: the changed articles with old and new net price, the increase, the quotes and bills of materials that use the product,
 * the current margin and the margin the product would have if its sale price stayed; the selected promoted products get their sale price
 * recalculated to keep the margin (or the markup), optionally also in the draft quotes.
 */
@Component({
  selector: 'app-price-diff-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzRadioModule,
    RadioControlDirective,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SupplierCatalogPriceDiffStore],
  styleUrl: './supplier-catalog.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.SUPCAT_PRICE_DIFF' | translate" [subtitle]="store.report()?.supplier_name ?? ''">
      <a nz-button header-actions routerLink="/supplier-catalog/price-diffs">{{ 'SUPCAT.UI.back' | translate }}</a>
      <button nz-button nzType="primary" type="button" header-actions data-test="recalculate" [disabled]="selectedIds().length === 0" (click)="modal.set(true)">
        {{ 'SUPCAT.UI.diffs.recalculate' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="error.message ?? ('SUPCAT.UI.error.unknown' | translate)"></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="f.type" nzShowIcon [nzMessage]="f.text ?? (f.key | translate: f.params ?? {})"></nz-alert>
    }

    @if (store.report(); as report) {
      <p class="hint">
        {{ 'SUPCAT.UI.diffs.summary' | translate: { changed: report.items_changed, above: report.items_above_threshold, threshold: report.threshold_percent } }}
      </p>
    }

    <div class="toolbar">
      <div class="field">
        <label for="supcat-price-diff-detail-1">{{ 'SUPCAT.UI.diffs.only_alerts' | translate }}</label>
        <div><nz-switch nzId="supcat-price-diff-detail-1" data-test="only-alerts" [ngModel]="store.filters().only_alerts ?? false" (ngModelChange)="filter({ only_alerts: $event })"></nz-switch></div>
      </div>
      <div class="field">
        <label for="supcat-price-diff-detail-2">{{ 'SUPCAT.UI.diffs.only_promoted' | translate }}</label>
        <div><nz-switch nzId="supcat-price-diff-detail-2" data-test="only-promoted" [ngModel]="store.filters().promoted === true" (ngModelChange)="filter({ promoted: $event ? true : '' })"></nz-switch></div>
      </div>
      <div class="field">
        <label for="supcat-price-diff-detail-3">{{ 'SUPCAT.UI.diffs.min_delta' | translate }}</label>
        <nz-input-number nzId="supcat-price-diff-detail-3" [ngModel]="store.filters().min_delta ?? null" (ngModelChange)="filter({ min_delta: $event })"></nz-input-number>
      </div>
      <div class="field grow">
        <label for="supcat-price-diff-detail-4">{{ 'SUPCAT.UI.discounts.search' | translate }}</label>
        <input id="supcat-price-diff-detail-4" nz-input data-test="search" [ngModel]="store.filters().search ?? ''" (ngModelChange)="filter({ search: $event })" />
      </div>
    </div>

    <nz-table
      nzSize="small"
      data-test="diff-items"
      [nzData]="store.items()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.itemsMeta()?.total ?? 0"
      [nzPageIndex]="store.filters().page ?? 1"
      [nzPageSize]="store.filters().per_page ?? 50"
      [nzScroll]="{ x: '1250px' }"
      (nzQueryParams)="onPage($event)"
    >
      <thead>
        <tr>
          <th nzWidth="48px"><label for="supcat-price-diff-detail-lbl-1" nzId="supcat-price-diff-detail-lbl-1" nz-checkbox data-test="select-all" [ngModel]="allSelected()" (ngModelChange)="toggleAll($event)" [attr.aria-label]="'SUPCAT.UI.diffs.select_all' | translate"></label></th>
          <th>{{ 'SUPCAT.UI.col.mpn' | translate }}</th>
          <th>{{ 'SUPCAT.UI.col.description' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.old_net' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.new_net' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.increase' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.quotes' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.boms' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.margin_now' | translate }}</th>
          <th class="num">{{ 'SUPCAT.UI.diffs.margin_projected' | translate }}</th>
          <th>{{ 'SUPCAT.UI.col.status' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (item of store.items(); track item.id) {
          <tr>
            <td><label [attr.for]="'supcat-diff-row-' + item.id" [nzId]="'supcat-diff-row-' + item.id" nz-checkbox [nzDisabled]="!recalculable(item)" [ngModel]="isSelected(item.id)" (ngModelChange)="toggle(item.id, $event)" [attr.aria-label]="item.supplier_sku"></label></td>
            <td class="nowrap">{{ item.manufacturer_code ?? item.supplier_sku }}</td>
            <td>{{ item.description }}</td>
            <td class="num">{{ item.old_net_price | currency: item.currency : 'symbol' : '1.2-4' }}</td>
            <td class="num">{{ item.new_net_price | currency: item.currency : 'symbol' : '1.2-4' }}</td>
            <td class="num">
              <nz-tag [nzColor]="color(item)">{{ item.delta_percent | number: '1.1-2' }}%</nz-tag>
            </td>
            <td class="num">{{ item.impacted_quotes_count }}</td>
            <td class="num">{{ item.impacted_boms_count }}</td>
            <td class="num">{{ item.current_margin_percent === null ? '' : (item.current_margin_percent | number: '1.1-2') + '%' }}</td>
            <td class="num">
              @if (item.projected_margin_percent !== null) {
                <span [style.color]="item.projected_margin_percent < (item.current_margin_percent ?? 0) ? '#cf1322' : 'inherit'">{{ item.projected_margin_percent | number: '1.1-2' }}%</span>
              }
            </td>
            <td>
              @if (item.recalculated_at) {
                <nz-tag nzColor="green">{{ 'SUPCAT.V.recalculated' | translate }}</nz-tag>
              } @else if (item.is_promoted_product) {
                <nz-tag nzColor="blue">{{ 'SUPCAT.V.promoted' | translate }}</nz-tag>
              } @else {
                <nz-tag>{{ 'SUPCAT.V.virtual' | translate }}</nz-tag>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal [nzVisible]="modal()" [nzTitle]="'SUPCAT.UI.diffs.modal_title' | translate" [nzOkText]="'SUPCAT.UI.diffs.modal_ok' | translate" [nzCancelText]="'SUPCAT.UI.cancel' | translate" [nzOkLoading]="store.recalculating()" (nzOnOk)="confirm()" (nzOnCancel)="modal.set(false)">
      <ng-container *nzModalContent>
        <p>{{ 'SUPCAT.UI.diffs.modal_body' | translate: { count: selectedIds().length } }}</p>
        <nz-radio-group data-test="mode" [ngModel]="mode()" (ngModelChange)="mode.set($event)">
          <label appRadioControl for="supcat-diff-mode-margin" nz-radio nzValue="margin">{{ 'SUPCAT.UI.diffs.mode_margin' | translate }}</label>
          <label appRadioControl for="supcat-diff-mode-amount" nz-radio nzValue="amount">{{ 'SUPCAT.UI.diffs.mode_amount' | translate }}</label>
        </nz-radio-group>
        <p class="section-title"><label for="supcat-price-diff-detail-lbl-5" nzId="supcat-price-diff-detail-lbl-5" nz-checkbox data-test="update-quotes" [ngModel]="updateQuotes()" (ngModelChange)="updateQuotes.set($event)">{{ 'SUPCAT.UI.diffs.update_quotes' | translate }}</label></p>
      </ng-container>
    </nz-modal>
  `,
})
export class PriceDiffDetailComponent implements OnInit {
  protected readonly store = inject(SupplierCatalogPriceDiffStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly feedback = signal<SupFeedback | null>(null);
  protected readonly modal = signal(false);
  protected readonly mode = signal<SupMarginMode>('margin');
  protected readonly updateQuotes = signal(false);
  private readonly selected = signal<ReadonlySet<string>>(new Set());

  protected readonly selectedIds = computed(() => [...this.selected()]);
  protected readonly allSelected = computed(() => {
    const rows = this.store.items().filter((item) => canRecalculate(item));
    return rows.length > 0 && rows.every((item) => this.selected().has(item.id));
  });

  private reportId = '';

  ngOnInit(): void {
    this.reportId = this.route.snapshot.paramMap.get('id') ?? '';
    void this.store.loadDetail(this.reportId);
  }

  protected recalculable(item: SupDiffItem): boolean {
    return canRecalculate(item);
  }

  protected color(item: SupDiffItem): string {
    const color = deltaColor(item.delta_percent, this.store.report()?.threshold_percent ?? 5);
    return { error: 'red', warning: 'orange', success: 'green', default: 'default' }[color];
  }

  protected isSelected(id: string): boolean {
    return this.selected().has(id);
  }

  protected toggle(id: string, checked: boolean): void {
    const next = new Set(this.selected());
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    this.selected.set(next);
  }

  protected toggleAll(checked: boolean): void {
    this.selected.set(new Set(checked ? this.store.items().filter((item) => canRecalculate(item)).map((item) => item.id) : []));
  }

  protected filter(changes: Partial<SupDiffFilters>): void {
    this.selected.set(new Set());
    void this.store.setFilters(this.reportId, changes);
  }

  protected onPage(params: NzTableQueryParams): void {
    const filters = this.store.filters();

    if (params.pageIndex !== (filters.page ?? 1) || params.pageSize !== (filters.per_page ?? 50)) {
      void this.store.setFilters(this.reportId, { page: params.pageIndex, per_page: params.pageSize });
    }
  }

  protected async confirm(): Promise<void> {
    const outcome = await this.store.recalculate(this.reportId, {
      item_ids: this.selectedIds(),
      mode: this.mode(),
      update_draft_quotes: this.updateQuotes(),
    });
    this.modal.set(false);
    this.selected.set(new Set());

    const summary: SupMarginSummary | null = outcome.summary;
    this.feedback.set(
      outcome.ok && summary !== null
        ? { type: 'success', key: 'SUPCAT.UI.diffs.recalculated', text: null, params: { count: summary.recalculated, quotes: summary.quotes_updated, skipped: summary.skipped.length } }
        : feedbackOf(outcome, ''),
    );
  }
}
