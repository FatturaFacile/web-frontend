import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ConsLot, ConsLotPayload, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ConsAmountPipe } from './cons-amount.pipe';
import { GroupConsolidationStore } from './group-consolidation.store';
import { CONS_MODULE, enumKey, lotPreview } from './group-consolidation.util';

function emptyLot(): ConsLotPayload {
  return {
    kind: 'inventory',
    seller_node_id: '',
    buyer_node_id: '',
    item_reference: '',
    lot_reference: null,
    original_quantity: '0',
    remaining_quantity: '0',
    unit_transfer_price: '0',
    remaining_value: null,
    seller_margin_pct: '0',
    seller_carrying_value: null,
    useful_life_years: null,
    years_elapsed: null,
    buyer_tax_rate_pct: '0',
  };
}

function payloadOfLot(lot: ConsLot): ConsLotPayload {
  return {
    kind: lot.kind,
    seller_node_id: lot.seller_node_id,
    buyer_node_id: lot.buyer_node_id,
    item_reference: lot.item_reference,
    lot_reference: lot.lot_reference,
    original_quantity: lot.original_quantity,
    remaining_quantity: lot.remaining_quantity,
    unit_transfer_price: lot.unit_transfer_price,
    remaining_value: lot.kind === 'fixed_asset' ? lot.remaining_value : null,
    seller_margin_pct: lot.seller_margin_pct,
    seller_carrying_value: lot.seller_carrying_value,
    useful_life_years: lot.useful_life_years,
    years_elapsed: lot.years_elapsed,
    buyer_tax_rate_pct: lot.buyer_tax_rate_pct,
  };
}

/** Inspector of the unrealized profit in intercompany inventory and fixed assets: the lots, the margin, the profit eliminated and the deferred tax asset booked. */
@Component({
  selector: 'app-cons-upi',
  imports: [
    FormsModule,
    ConsAmountPipe,
    TranslatePipe,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="cons-head">
      <h3>{{ 'CONS.UI.UPI_TITLE' | translate }}</h3>
      <div class="actions">
        <button
          nz-button
          (click)="store.calculateLots()"
          [nzLoading]="store.loading()"
          data-testid="cons-upi-calculate"
        >
          {{ 'CONS.UI.UPI_CALCULATE' | translate }}
        </button>
        @if (editable()) {
          <button
            nz-button
            [nzLoading]="store.saving()"
            (click)="importLots()"
            data-testid="cons-lot-import"
          >
            {{ 'RES.A.import_intragroup_lots' | translate }}
          </button>
          <button nz-button nzType="primary" (click)="create()" data-testid="cons-lot-new">
            {{ 'CONS.UI.UPI_NEW_LOT' | translate }}
          </button>
        }
      </div>
    </div>
    @if (store.calculation(); as calc) {
      <div class="cons-kpis" data-testid="cons-upi-totals">
        <span
          >{{ 'CONS.UI.UPI_INVENTORY' | translate }}:
          <strong>{{ calc.totals.inventory_upi | consAmount }}</strong></span
        >
        <span
          >{{ 'CONS.UI.UPI_FIXED_ASSETS' | translate }}:
          <strong>{{ calc.totals.fixed_asset_upi | consAmount }}</strong></span
        >
        <span
          >{{ 'CONS.UI.UPI_DEPRECIATION' | translate }}:
          <strong>{{ calc.totals.depreciation_adjustment | consAmount }}</strong></span
        >
        <span
          >{{ 'CONS.UI.RESULT_UPI' | translate }}:
          <strong>{{ calc.totals.upi | consAmount }}</strong></span
        >
        <span
          >{{ 'CONS.UI.RESULT_DTA' | translate }}:
          <strong>{{ calc.totals.dta | consAmount }}</strong></span
        >
      </div>
    }
    <nz-table
      [nzData]="lots()"
      [nzShowPagination]="false"
      nzSize="small"
      data-testid="cons-lots-table"
    >
      <thead>
        <tr>
          <th>{{ 'CONS.UI.COL_LOT_KIND' | translate }}</th>
          <th>{{ 'CONS.UI.COL_ITEM' | translate }}</th>
          <th>{{ 'CONS.UI.COL_SELLER' | translate }}</th>
          <th>{{ 'CONS.UI.COL_BUYER' | translate }}</th>
          <th class="num">{{ 'CONS.UI.COL_REMAINING_VALUE' | translate }}</th>
          <th class="num">{{ 'CONS.UI.COL_MARGIN' | translate }}</th>
          <th class="num">{{ 'CONS.UI.RESULT_UPI' | translate }}</th>
          <th class="num">{{ 'CONS.UI.COL_TAX_RATE' | translate }}</th>
          <th class="num">{{ 'CONS.UI.RESULT_DTA' | translate }}</th>
          <th>{{ 'CONS.UI.COL_SOURCE' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (lot of lots(); track lot.id) {
          <tr data-testid="cons-lot-row">
            <td>{{ kindKey(lot.kind) | translate }}</td>
            <td>
              {{ lot.item_reference }}
              @if (lot.lot_reference) {
                <small>({{ lot.lot_reference }})</small>
              }
            </td>
            <td>{{ lot.seller_name }}</td>
            <td>{{ lot.buyer_name }}</td>
            <td class="num">{{ lot.remaining_value | consAmount }}</td>
            <td class="num">{{ lot.seller_margin_pct | consAmount }} %</td>
            <td class="num">{{ lot.upi_amount | consAmount }}</td>
            <td class="num">{{ lot.buyer_tax_rate_pct | consAmount }} %</td>
            <td class="num">{{ lot.dta_amount | consAmount }}</td>
            <td>
              <nz-tag>{{ 'CONS.UI.LOT_SOURCE_' + lot.source.toUpperCase() | translate }}</nz-tag>
            </td>
            <td class="actions">
              @if (editable()) {
                <button nz-button nzSize="small" (click)="edit(lot)" data-testid="cons-lot-edit">
                  {{ 'CONS.UI.EDIT' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  (click)="confirmDelete(lot)"
                  data-testid="cons-lot-delete"
                >
                  {{ 'CONS.UI.DELETE' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="form() !== null"
      [nzTitle]="'CONS.UI.UPI_LOT_FORM' | translate"
      [nzOkText]="'CONS.UI.SAVE' | translate"
      [nzCancelText]="'CONS.UI.CANCEL' | translate"
      [nzOkDisabled]="!valid()"
      [nzOkLoading]="store.saving()"
      [nzWidth]="640"
      (nzOnOk)="save()"
      (nzOnCancel)="form.set(null)"
    >
      <ng-container *nzModalContent>
        @if (form(); as current) {
          <div class="cons-form" data-testid="cons-lot-form">
            <label for="cons-l-kind">{{ 'CONS.UI.COL_LOT_KIND' | translate }}</label>
            <nz-select
              nzId="cons-l-kind"
              [ngModel]="current.kind"
              (ngModelChange)="patch({ kind: $event })"
            >
              @for (option of store.dictionary()?.lot_kinds ?? []; track option.value) {
                <nz-option [nzValue]="option.value" [nzLabel]="option.label_key | translate" />
              }
            </nz-select>
            <label for="cons-l-seller">{{ 'CONS.UI.COL_SELLER' | translate }}</label>
            <nz-select
              nzId="cons-l-seller"
              [ngModel]="current.seller_node_id"
              (ngModelChange)="patch({ seller_node_id: $event })"
            >
              @for (node of store.nodes(); track node.id) {
                <nz-option [nzValue]="node.id" [nzLabel]="node.name" />
              }
            </nz-select>
            <label for="cons-l-buyer">{{ 'CONS.UI.COL_BUYER' | translate }}</label>
            <nz-select
              nzId="cons-l-buyer"
              [ngModel]="current.buyer_node_id"
              (ngModelChange)="patch({ buyer_node_id: $event })"
            >
              @for (node of store.nodes(); track node.id) {
                <nz-option [nzValue]="node.id" [nzLabel]="node.name" />
              }
            </nz-select>
            <label for="cons-l-item">{{ 'CONS.UI.COL_ITEM' | translate }}</label>
            <input
              nz-input
              id="cons-l-item"
              [ngModel]="current.item_reference"
              (ngModelChange)="patch({ item_reference: $event })"
            />
            <label for="cons-l-lot">{{ 'CONS.UI.COL_LOT_REFERENCE' | translate }}</label>
            <input
              nz-input
              id="cons-l-lot"
              [ngModel]="current.lot_reference"
              (ngModelChange)="patch({ lot_reference: $event === '' ? null : $event })"
            />
            @if (current.kind === 'inventory') {
              <label for="cons-l-oq">{{ 'CONS.UI.COL_ORIGINAL_QTY' | translate }}</label>
              <input
                nz-input
                id="cons-l-oq"
                inputmode="decimal"
                [ngModel]="current.original_quantity"
                (ngModelChange)="patch({ original_quantity: $event })"
              />
              <label for="cons-l-rq">{{ 'CONS.UI.COL_REMAINING_QTY' | translate }}</label>
              <input
                nz-input
                id="cons-l-rq"
                inputmode="decimal"
                [ngModel]="current.remaining_quantity"
                (ngModelChange)="patch({ remaining_quantity: $event })"
              />
              <label for="cons-l-price">{{ 'CONS.UI.COL_UNIT_PRICE' | translate }}</label>
              <input
                nz-input
                id="cons-l-price"
                inputmode="decimal"
                [ngModel]="current.unit_transfer_price"
                (ngModelChange)="patch({ unit_transfer_price: $event })"
              />
              <label for="cons-l-margin">{{ 'CONS.UI.COL_MARGIN' | translate }}</label>
              <input
                nz-input
                id="cons-l-margin"
                inputmode="decimal"
                [ngModel]="current.seller_margin_pct"
                (ngModelChange)="patch({ seller_margin_pct: $event })"
              />
            } @else {
              <label for="cons-l-value">{{ 'CONS.UI.COL_TRANSFER_PRICE' | translate }}</label>
              <input
                nz-input
                id="cons-l-value"
                inputmode="decimal"
                [ngModel]="current.remaining_value"
                (ngModelChange)="patch({ remaining_value: $event })"
              />
              <label for="cons-l-carry">{{ 'CONS.UI.COL_SELLER_CARRYING' | translate }}</label>
              <input
                nz-input
                id="cons-l-carry"
                inputmode="decimal"
                [ngModel]="current.seller_carrying_value"
                (ngModelChange)="patch({ seller_carrying_value: $event })"
              />
              <label for="cons-l-life">{{ 'CONS.UI.COL_USEFUL_LIFE' | translate }}</label>
              <nz-input-number
                nzId="cons-l-life"
                [nzMin]="1"
                [ngModel]="current.useful_life_years"
                (ngModelChange)="patch({ useful_life_years: $event })"
              />
              <label for="cons-l-years">{{ 'CONS.UI.COL_YEARS_ELAPSED' | translate }}</label>
              <input
                nz-input
                id="cons-l-years"
                inputmode="decimal"
                [ngModel]="current.years_elapsed"
                (ngModelChange)="patch({ years_elapsed: $event })"
              />
            }
            <label for="cons-l-tax">{{ 'CONS.UI.COL_TAX_RATE' | translate }}</label>
            <input
              nz-input
              id="cons-l-tax"
              inputmode="decimal"
              [ngModel]="current.buyer_tax_rate_pct"
              (ngModelChange)="patch({ buyer_tax_rate_pct: $event })"
            />
          </div>
          <p class="preview" data-testid="cons-lot-preview">
            {{ 'CONS.UI.COL_REMAINING_VALUE' | translate }}: {{ preview().value | consAmount }} ·
            {{ 'CONS.UI.COL_MARGIN' | translate }}: {{ preview().margin_pct | consAmount }} % ·
            {{ 'CONS.UI.RESULT_UPI' | translate }}: {{ preview().upi | consAmount }} ·
            {{ 'CONS.UI.RESULT_DTA' | translate }}: {{ preview().dta | consAmount }}
          </p>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: [
    '.cons-head{display:flex;justify-content:space-between;align-items:center}.actions{display:flex;gap:8px}.cons-kpis{display:flex;gap:24px;flex-wrap:wrap;margin:12px 0}.num{text-align:right;white-space:nowrap}.cons-form{display:grid;grid-template-columns:200px 1fr;gap:10px 12px;align-items:center}.preview{margin-top:12px;opacity:.8}',
  ],
})
export class ConsUpiComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  private readonly canWrite = inject(PermissionsService).canWrite(CONS_MODULE);
  protected readonly editable = computed(() => this.canWrite && !this.store.locked());
  /** The lots with the figures of the last calculation when there is one, the stored figures otherwise. */
  protected readonly lots = computed(() => this.store.calculation()?.items ?? this.store.lots());
  protected readonly form = signal<ConsLotPayload | null>(null);
  private readonly editingId = signal<string | null>(null);
  protected readonly preview = computed(() => {
    const form = this.form();

    return lotPreview(form ?? emptyLot());
  });
  protected readonly valid = computed(() => {
    const form = this.form();

    return (
      form !== null &&
      form.seller_node_id !== '' &&
      form.buyer_node_id !== '' &&
      form.seller_node_id !== form.buyer_node_id &&
      form.item_reference.trim() !== ''
    );
  });

  ngOnInit(): void {
    void this.store.loadLots();
  }

  protected kindKey(kind: string): string {
    return enumKey('LOT_KIND', kind);
  }

  protected create(): void {
    this.editingId.set(null);
    this.form.set(emptyLot());
  }

  protected async importLots(): Promise<void> {
    if (await this.store.importLots()) {
      this.message.success(this.i18n.translate('CONS.UI.SAVED'));
    }
  }

  protected edit(lot: ConsLot): void {
    this.editingId.set(lot.id);
    this.form.set(payloadOfLot(lot));
  }

  protected patch(change: Partial<ConsLotPayload>): void {
    this.form.update((current) => (current === null ? current : { ...current, ...change }));
  }

  protected async save(): Promise<void> {
    const form = this.form();

    if (form === null || !this.valid()) {
      return;
    }

    const payload: ConsLotPayload =
      form.kind === 'inventory'
        ? { ...form, remaining_value: null, seller_carrying_value: null }
        : form;

    if (await this.store.saveLot(this.editingId(), payload)) {
      this.form.set(null);
      this.message.success(this.i18n.translate('CONS.UI.SAVED'));
    }
  }

  protected confirmDelete(lot: ConsLot): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('CONS.UI.CONFIRM_DELETE_LOT', { item: lot.item_reference }),
      nzOkDanger: true,
      nzOkText: this.i18n.translate('CONS.UI.DELETE'),
      nzCancelText: this.i18n.translate('CONS.UI.CANCEL'),
      nzOnOk: async () => {
        if (await this.store.deleteLot(lot.id)) {
          this.message.success(this.i18n.translate('CONS.UI.DELETED'));
        }
      },
    });
  }
}
