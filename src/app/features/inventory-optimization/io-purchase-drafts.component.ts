import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, untracked } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TranslatePipe } from '@shared';
import { ConsortiumStore } from './io-consortium.store';
import { InventoryOptimizationStore } from './io.store';

/** Tab "Buy": the suggested purchase quantities the transfers do not cover, turned into one purchase requisition draft. */
@Component({
  selector: 'app-io-purchase-drafts',
  imports: [DecimalPipe, NzButtonModule, NzCheckboxModule, NzTableModule, TranslatePipe],
  styleUrl: './io.scss',
  template: `
    <h3 class="section-title">{{ 'MEIO.UI.cons.buy.title' | translate }}</h3>
    <p class="hint">{{ 'MEIO.UI.cons.buy.hint' | translate }}</p>

    <div class="toolbar">
      <span class="hint" data-test="buy-total">
        {{
          'MEIO.UI.cons.buy.selected'
            | translate
              : {
                  count: store.selectedCalculationIds().length,
                  quantity: (store.buyQuantity() | number: '1.0-2') ?? '',
                }
        }}
      </span>
      <div class="spacer"></div>
      <button
        nz-button
        nzType="primary"
        data-test="create-drafts"
        [disabled]="store.selectedCalculationIds().length === 0 || store.busy()"
        (click)="create()"
      >
        <i class="fa-solid fa-cart-shopping" aria-hidden="true"></i>
        {{ 'MEIO.UI.cons.buy.create' | translate }}
      </button>
    </div>

    <nz-table
      nzSize="small"
      [nzData]="store.buyCandidates()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
    >
      <thead>
        <tr>
          <th nzWidth="48px">
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              nz-checkbox
              data-test="buy-select-all"
              [nzChecked]="allSelected()"
              (nzCheckedChange)="store.selectAllCalculations($event)"
              [attr.aria-label]="'MEIO.UI.cons.buy.selectAll' | translate"
            ></label>
          </th>
          <th>{{ 'MEIO.UI.common.name' | translate }}</th>
          <th>{{ 'MEIO.UI.common.warehouse' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.cons.buy.quantity' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of store.buyCandidates(); track row.id) {
          <tr data-test="buy-row">
            <td>
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label
                nz-checkbox
                [nzChecked]="store.selectedCalculationIds().includes(row.id)"
                (nzCheckedChange)="store.toggleCalculation(row.id, $event)"
                [attr.aria-label]="row.sku"
              ></label>
            </td>
            <td>{{ row.sku }} {{ row.name }}</td>
            <td>{{ row.warehouse_name }}</td>
            <td class="num">{{ row.suggested_po_qty | number: '1.0-2' }}</td>
          </tr>
        } @empty {
          <tr>
            <td colspan="4" class="hint" data-test="buy-empty">
              {{ 'MEIO.UI.cons.buy.empty' | translate }}
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    @if (store.drafts().length > 0) {
      <h3 class="section-title">{{ 'MEIO.UI.cons.buy.history' | translate }}</h3>
      <nz-table nzSize="small" [nzData]="store.drafts()" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MEIO.UI.common.name' | translate }}</th>
            <th>{{ 'MEIO.UI.common.warehouse' | translate }}</th>
            <th class="num">{{ 'MEIO.UI.cons.buy.quantity' | translate }}</th>
            <th>{{ 'MEIO.UI.cons.buy.requisition' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of store.drafts(); track row.id) {
            <tr data-test="draft-row">
              <td>{{ row.sku }} {{ row.name }}</td>
              <td>{{ row.warehouse_name }}</td>
              <td class="num">{{ row.quantity | number: '1.0-2' }}</td>
              <td>{{ row.purchase_requisition_number }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    }
  `,
})
export class IoPurchaseDraftsComponent {
  protected readonly store = inject(ConsortiumStore);
  private readonly workspace = inject(InventoryOptimizationStore);

  protected readonly allSelected = computed(
    () =>
      this.store.buyCandidates().length > 0 &&
      this.store.selectedCalculationIds().length === this.store.buyCandidates().length,
  );

  constructor() {
    effect(() => {
      const warehouseId = this.workspace.warehouseId();
      untracked(() => void this.store.loadBuyCandidates(warehouseId));
    });
  }

  protected create(): void {
    void this.store.createDrafts(this.workspace.warehouseId());
  }
}
