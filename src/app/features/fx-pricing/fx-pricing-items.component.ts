import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzPopoverModule } from 'ng-zorro-antd/popover';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { FxpGenerateSummary, FxpPriceListItem, InventoryApiService, ProductItem } from '@core';
import { TranslatePipe } from '@shared';
import {
  FxMarginBreakdownComponent,
  FxPricingFeedbackComponent,
} from './fx-pricing-shared.components';
import { FxPricingDetailStore } from './fx-pricing.stores';
import {
  blankToNull,
  feedbackOf,
  FxpFeedback,
  marginColor,
  numberOrNull,
  percentText,
  plainDecimal,
  rateText,
} from './fx-pricing.util';

/**
 * Items of a currency price list: raw against rounded price, inline editing of the price and of the minimum margin (a changed price
 * becomes a manual override that the repricing can preserve), the live margin with its conversion breakdown, generation and removal.
 */
@Component({
  selector: 'app-fx-price-list-items',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    FxMarginBreakdownComponent,
    FxPricingFeedbackComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzPopoverModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './fx-pricing.scss',
  template: `
    <app-fx-pricing-feedback [feedback]="feedback()"></app-fx-pricing-feedback>
    @if (summary(); as result) {
      <nz-alert
        class="feedback"
        nzType="success"
        nzShowIcon
        data-test="generate-summary"
        [nzMessage]="'FXP.UI.items.generated' | translate"
        [nzDescription]="
          'FXP.UI.items.generatedText'
            | translate
              : {
                  created: result.created,
                  updated: result.updated,
                  skipped: result.skipped_overrides,
                  withoutBase: result.without_base,
                }
        "
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field grow" for="fxp-items-q">
        <span>{{ 'FXP.UI.btn.search' | translate }}</span>
        <input
          nz-input
          id="fxp-items-q"
          [placeholder]="'FXP.UI.hint.searchItems' | translate"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="search()"
        />
      </label>
      <label class="field inline" for="fxp-items-overrides">
        <nz-switch
          nzId="fxp-items-overrides"
          data-test="overrides-only"
          [ngModel]="overridesOnly()"
          (ngModelChange)="overridesOnly.set($event); search()"
        ></nz-switch>
        <span>{{ 'FXP.UI.items.overridesOnly' | translate }}</span>
      </label>
      <button nz-button (click)="search()" data-test="items-search">
        {{ 'FXP.UI.btn.search' | translate }}
      </button>
      <span class="spacer"></span>
      @if (canWrite()) {
        <button nz-button data-test="open-generate" (click)="openGenerate()">
          {{ 'FXP.UI.items.generate' | translate }}
        </button>
        <button nz-button nzType="primary" data-test="open-add" (click)="openAdd()">
          {{ 'FXP.UI.items.add' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.itemsLoading() || store.busy()">
      <nz-table
        #table
        nzSize="small"
        nzFrontPagination="false"
        [nzData]="store.items()"
        [nzTotal]="store.itemsMeta()?.total ?? 0"
        [nzPageSize]="store.itemsMeta()?.per_page ?? 25"
        [nzPageIndex]="store.itemsMeta()?.current_page ?? 1"
        [nzScroll]="{ x: '1040px' }"
        (nzPageIndexChange)="page($event)"
        [nzNoResult]="'FXP.UI.empty.items' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'FXP.UI.col.product' | translate }}</th>
            <th class="amount">{{ 'FXP.UI.col.rawPrice' | translate }}</th>
            <th class="amount">{{ 'FXP.UI.col.roundedPrice' | translate }}</th>
            <th class="amount">{{ 'FXP.UI.col.minMargin' | translate }}</th>
            <th>{{ 'FXP.UI.col.margin' | translate }}</th>
            <th>{{ 'FXP.UI.col.lastSync' | translate }}</th>
            <th>{{ 'FXP.UI.col.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (item of table.data; track item.id) {
            <tr
              data-test="item-row"
              [class.row-breached]="item.margin?.margin_status === 'BREACHED'"
              [class.row-override]="item.is_manual_override"
            >
              <td>
                <strong>{{ item.sku }}</strong>
                <div class="hint">{{ item.product_name }}</div>
              </td>
              <td class="amount" data-test="raw-price">{{ plain(item.calculated_raw_price) }}</td>
              <td class="amount">
                @if (editId() === item.id) {
                  <nz-input-number
                    class="price-input"
                    data-test="edit-price"
                    [attr.aria-label]="'FXP.UI.col.roundedPrice' | translate"
                    [nzMin]="0"
                    [nzStep]="0.05"
                    [ngModel]="editPrice()"
                    (ngModelChange)="editPrice.set($event)"
                  ></nz-input-number>
                } @else {
                  <span class="price-cell">
                    <strong data-test="unit-price">{{ plain(item.unit_price) }}</strong>
                    @if (item.is_manual_override) {
                      <nz-tag nzColor="gold" data-test="override-tag">{{
                        'FXP.UI.items.manualOverride' | translate
                      }}</nz-tag>
                    }
                  </span>
                }
              </td>
              <td class="amount">
                @if (editId() === item.id) {
                  <nz-input-number
                    class="price-input"
                    data-test="edit-margin"
                    [attr.aria-label]="'FXP.UI.col.minMargin' | translate"
                    [nzMin]="0"
                    [nzMax]="99.9999"
                    [nzStep]="0.5"
                    [ngModel]="editMargin()"
                    (ngModelChange)="editMargin.set($event)"
                  ></nz-input-number>
                } @else {
                  {{ item.min_margin_override_pct ? percent(item.min_margin_override_pct) : '—' }}
                }
              </td>
              <td>
                @if (item.margin; as margin) {
                  <button
                    type="button"
                    class="margin-trigger"
                    data-test="margin-trigger"
                    nz-popover
                    nzPopoverTrigger="click"
                    [nzPopoverTitle]="'FXP.UI.guard.breakdownTitle' | translate"
                    [nzPopoverContent]="breakdown"
                    [attr.aria-label]="'FXP.UI.guard.breakdownTitle' | translate"
                  >
                    <nz-tag [nzColor]="color(margin.margin_status)">
                      @if (margin.margin_status === 'UNAVAILABLE') {
                        {{ 'FXP.V.MARGIN_STATUS.UNAVAILABLE' | translate }}
                      } @else {
                        {{ percent(margin.calculated_margin_pct) }}
                      }
                    </nz-tag>
                  </button>
                  <ng-template #breakdown>
                    <app-fx-margin-breakdown [margin]="margin"></app-fx-margin-breakdown>
                  </ng-template>
                }
              </td>
              <td>
                {{ rate(item.last_synced_fx_rate) }}
                <div class="hint">
                  {{ item.last_synced_at ? item.last_synced_at.slice(0, 10) : '' }}
                </div>
              </td>
              <td>
                @if (canWrite()) {
                  <div class="row-actions">
                    @if (editId() === item.id) {
                      <button
                        nz-button
                        nzSize="small"
                        nzType="primary"
                        data-test="save-item"
                        [disabled]="!canSaveEdit(item)"
                        (click)="saveEdit(item)"
                      >
                        {{ 'FXP.UI.btn.save' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        data-test="cancel-edit"
                        (click)="cancelEdit()"
                      >
                        {{ 'FXP.UI.btn.cancel' | translate }}
                      </button>
                    } @else {
                      <button
                        nz-button
                        nzSize="small"
                        data-test="edit-item"
                        (click)="startEdit(item)"
                      >
                        {{ 'FXP.UI.btn.edit' | translate }}
                      </button>
                      @if (item.is_manual_override) {
                        <button
                          nz-button
                          nzSize="small"
                          data-test="reset-override"
                          nz-popconfirm
                          [nzPopconfirmTitle]="'FXP.UI.items.resetConfirm' | translate"
                          (nzOnConfirm)="reset(item)"
                        >
                          {{ 'FXP.UI.items.resetOverride' | translate }}
                        </button>
                      }
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        data-test="delete-item"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'FXP.UI.items.deleteConfirm' | translate"
                        (nzOnConfirm)="remove(item)"
                      >
                        {{ 'FXP.UI.btn.delete' | translate }}
                      </button>
                    }
                  </div>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="addOpen()"
      [nzTitle]="'FXP.UI.items.add' | translate"
      [nzOkText]="'FXP.UI.btn.save' | translate"
      [nzCancelText]="'FXP.UI.btn.cancel' | translate"
      [nzOkDisabled]="!canAdd()"
      [nzOkLoading]="store.busy()"
      [nzMaskClosable]="false"
      (nzOnCancel)="addOpen.set(false)"
      (nzOnOk)="add()"
    >
      <ng-container *nzModalContent>
        <app-fx-pricing-feedback [feedback]="addError()"></app-fx-pricing-feedback>
        <div class="form-grid single">
          <label class="field" for="fxp-add-product">
            <span>{{ 'FXP.UI.col.product' | translate }} *</span>
            <nz-select
              nzId="fxp-add-product"
              nzShowSearch
              nzServerSearch
              data-test="add-product"
              [ngModel]="addProductId()"
              (ngModelChange)="addProductId.set($event ?? null)"
              (nzOnSearch)="searchProducts($event)"
            >
              @for (product of products(); track product.id) {
                <nz-option
                  [nzValue]="product.id"
                  [nzLabel]="product.sku + ' — ' + product.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="fxp-add-price">
            <span>{{ 'FXP.UI.col.roundedPrice' | translate }} *</span>
            <nz-input-number
              nzId="fxp-add-price"
              data-test="add-price"
              [nzMin]="0"
              [nzStep]="0.05"
              [ngModel]="addPrice()"
              (ngModelChange)="addPrice.set($event)"
            ></nz-input-number>
          </label>
          <label class="field" for="fxp-add-margin">
            <span>{{ 'FXP.UI.col.minMargin' | translate }} (%)</span>
            <nz-input-number
              nzId="fxp-add-margin"
              [nzMin]="0"
              [nzMax]="99.9999"
              [nzStep]="0.5"
              [ngModel]="addMargin()"
              (ngModelChange)="addMargin.set($event)"
            ></nz-input-number>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="generateOpen()"
      [nzTitle]="'FXP.UI.items.generate' | translate"
      [nzOkText]="'FXP.UI.items.generateRun' | translate"
      [nzCancelText]="'FXP.UI.btn.cancel' | translate"
      [nzOkLoading]="store.busy()"
      [nzMaskClosable]="false"
      (nzOnCancel)="generateOpen.set(false)"
      (nzOnOk)="generate()"
    >
      <ng-container *nzModalContent>
        <p>{{ 'FXP.UI.items.generateText' | translate }}</p>
        <label class="field inline" for="fxp-generate-overwrite">
          <nz-switch
            nzId="fxp-generate-overwrite"
            data-test="generate-overwrite"
            [ngModel]="overwrite()"
            (ngModelChange)="overwrite.set($event)"
          ></nz-switch>
          <span>{{ 'FXP.UI.items.overwriteOverrides' | translate }}</span>
        </label>
        <span class="hint">{{ 'FXP.UI.items.overwriteHint' | translate }}</span>
      </ng-container>
    </nz-modal>
  `,
})
export class FxPriceListItemsComponent {
  protected readonly store = inject(FxPricingDetailStore);
  private readonly inventory = inject(InventoryApiService);

  readonly canWrite = input<boolean>(true);

  protected readonly query = signal('');
  protected readonly overridesOnly = signal(false);
  protected readonly feedback = signal<FxpFeedback | null>(null);
  protected readonly summary = signal<FxpGenerateSummary | null>(null);

  protected readonly editId = signal<string | null>(null);
  protected readonly editPrice = signal<number | null>(null);
  protected readonly editMargin = signal<number | null>(null);

  protected readonly addOpen = signal(false);
  protected readonly addProductId = signal<string | null>(null);
  protected readonly addPrice = signal<number | null>(null);
  protected readonly addMargin = signal<number | null>(null);
  protected readonly addError = signal<FxpFeedback | null>(null);
  protected readonly products = signal<ProductItem[]>([]);

  protected readonly generateOpen = signal(false);
  protected readonly overwrite = signal(false);

  protected readonly canAdd = computed(
    () => this.addProductId() !== null && (this.addPrice() ?? 0) > 0,
  );

  protected search(): Promise<void> {
    return this.store.loadItems({
      per_page: this.store.itemFilters().per_page ?? 25,
      ...(blankToNull(this.query()) ? { search: blankToNull(this.query()) as string } : {}),
      ...(this.overridesOnly() ? { overrides_only: true } : {}),
    });
  }

  protected page(page: number): Promise<void> {
    return this.store.loadItems({ ...this.store.itemFilters(), page });
  }

  // --- Inline editing ---

  protected startEdit(item: FxpPriceListItem): void {
    this.editId.set(item.id);
    this.editPrice.set(numberOrNull(item.unit_price));
    this.editMargin.set(numberOrNull(item.min_margin_override_pct));
  }

  protected cancelEdit(): void {
    this.editId.set(null);
  }

  /** The price must be above zero and something must have changed. */
  protected canSaveEdit(item: FxpPriceListItem): boolean {
    return (this.editPrice() ?? 0) > 0 && (this.priceChanged(item) || this.marginChanged(item));
  }

  private priceChanged(item: FxpPriceListItem): boolean {
    return this.editPrice() !== numberOrNull(item.unit_price);
  }

  private marginChanged(item: FxpPriceListItem): boolean {
    return this.editMargin() !== numberOrNull(item.min_margin_override_pct);
  }

  protected async saveEdit(item: FxpPriceListItem): Promise<void> {
    const price = this.editPrice();
    if (price === null) {
      return;
    }
    const outcome = await this.store.updateItem(item.id, {
      ...(this.priceChanged(item) ? { unit_price: price } : {}),
      ...(this.marginChanged(item) ? { min_margin_override_pct: this.editMargin() } : {}),
    });
    this.feedback.set(feedbackOf(outcome, 'FXP.UI.feedback.itemSaved'));
    if (outcome.ok) {
      this.editId.set(null);
    }
  }

  protected async reset(item: FxpPriceListItem): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.resetOverride(item.id), 'FXP.UI.feedback.overrideReset'),
    );
  }

  protected async remove(item: FxpPriceListItem): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.deleteItem(item.id), 'FXP.UI.feedback.itemDeleted'),
    );
  }

  // --- Add a product ---

  protected openAdd(): void {
    this.addProductId.set(null);
    this.addPrice.set(null);
    this.addMargin.set(null);
    this.addError.set(null);
    this.addOpen.set(true);
    void this.searchProducts('');
  }

  protected async searchProducts(term: string): Promise<void> {
    try {
      const page = await firstValueFrom(this.inventory.getProducts({ search: term, per_page: 20 }));
      this.products.set(page.data);
    } catch {
      this.products.set([]);
    }
  }

  protected async add(): Promise<void> {
    const productId = this.addProductId();
    const price = this.addPrice();
    if (productId === null || price === null) {
      return;
    }
    const outcome = await this.store.addItem({
      product_id: productId,
      unit_price: price,
      ...(this.addMargin() !== null ? { min_margin_override_pct: this.addMargin() } : {}),
    });
    if (!outcome.ok) {
      this.addError.set(feedbackOf(outcome, 'FXP.UI.feedback.itemSaved'));
      return;
    }
    this.addOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'FXP.UI.feedback.itemSaved'));
  }

  // --- Generation from the base price list or the cost ---

  protected openGenerate(): void {
    this.overwrite.set(false);
    this.generateOpen.set(true);
  }

  protected async generate(): Promise<void> {
    const result = await this.store.generate({ overwrite_overrides: this.overwrite() });
    this.generateOpen.set(false);
    this.summary.set(result.summary);
    this.feedback.set(result.ok ? null : feedbackOf(result, 'FXP.UI.feedback.generated'));
  }

  // --- Display ---

  protected plain(value: string | null): string {
    return plainDecimal(value, 2);
  }

  protected percent(value: string | null): string {
    return percentText(value);
  }

  protected rate(value: string | null): string {
    return rateText(value);
  }

  protected color(status: Parameters<typeof marginColor>[0]): string {
    return marginColor(status);
  }
}
