import { DatePipe, UpperCasePipe } from '@angular/common';
import { Component, computed, effect, inject, input, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  I18nService,
  PermissionsService,
  SHELF_LIFE_SALES_CHANNELS,
  ShelfLifeAllocationItem,
  ShelfLifeAllocationMode,
  ShelfLifePickLine,
  ShelfLifeSalesChannel,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ResourceLabelsService } from '@shared/ui/resource-panel/resource-labels.service';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FefoPickConfirmComponent } from './fefo-pick-confirm.component';
import { FefoAllocationStore, ShelfLifeLookupStore } from './shelf-life.stores';
import {
  AllocationFormValue,
  AllocationItemRow,
  AllocationSource,
  buildAllocationRequest,
  excludedEntries,
  isOpenPickLine,
  progressPercent,
  SHELF_LIFE_MODULE,
  trafficLightStroke,
  trimQuantity,
} from './shelf-life.util';
import { TrafficLightTagComponent } from './traffic-light-tag.component';

/**
 * FEFO / FIFO allocation: for a sales order, a pick list or a manual list of items, shows the lots and bins that serve each
 * quantity in expiry order and what the customer's minimum shelf life leaves out, then creates the pick list. The pick list
 * panel confirms each pick against the shelf-life rules, with the manager override when one is needed.
 */
@Component({
  selector: 'app-fefo-allocation',
  imports: [
    DatePipe,
    FefoPickConfirmComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TrafficLightTagComponent,
    TranslatePipe,
    UpperCasePipe,
  ],
  providers: [FefoAllocationStore],
  styleUrl: './shelf-life.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SHELF_LIFE_ALLOCATION' | translate"
      [subtitle]="'shelfLife.allocation.title' | translate"
    ></app-page-header>

    @if (store.failed()) {
      <nz-alert
        class="feedback"
        data-test="allocation-failed"
        nzType="error"
        nzShowIcon
        [nzMessage]="'shelfLife.message.saveFailed' | translate"
        [nzDescription]="errorText()"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="fa-warehouse">
        <span>{{ 'shelfLife.allocation.warehouse' | translate }}</span>
        <nz-select
          nzId="fa-warehouse"
          nzShowSearch
          [ngModel]="warehouseId()"
          (ngModelChange)="warehouseId.set($event)"
        >
          @for (option of lookups.warehouses(); track option.value) {
            <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fa-source">
        <span>{{ 'shelfLife.allocation.source' | translate }}</span>
        <nz-select nzId="fa-source" [ngModel]="source()" (ngModelChange)="source.set($event)">
          <nz-option
            nzValue="sales_order"
            [nzLabel]="'shelfLife.allocation.salesOrder' | translate"
          ></nz-option>
          <nz-option
            nzValue="pick_list"
            [nzLabel]="'shelfLife.allocation.pickList' | translate"
          ></nz-option>
          <nz-option
            nzValue="items"
            [nzLabel]="'shelfLife.allocation.manualItems' | translate"
          ></nz-option>
        </nz-select>
      </label>
      @switch (source()) {
        @case ('sales_order') {
          <label class="field" for="fa-order">
            <span>{{ 'shelfLife.allocation.salesOrder' | translate }}</span>
            <input
              nz-input
              id="fa-order"
              autocomplete="off"
              [ngModel]="salesOrderId()"
              (ngModelChange)="salesOrderId.set($event)"
            />
          </label>
        }
        @case ('pick_list') {
          <label class="field" for="fa-picklist">
            <span>{{ 'shelfLife.allocation.pickList' | translate }}</span>
            <input
              nz-input
              id="fa-picklist"
              autocomplete="off"
              [ngModel]="pickListInput()"
              (ngModelChange)="pickListInput.set($event)"
            />
          </label>
        }
      }
      <label class="field" for="fa-customer">
        <span>{{ 'shelfLife.rules.customer' | translate }}</span>
        <nz-select
          nzId="fa-customer"
          nzAllowClear
          nzShowSearch
          [ngModel]="customerId()"
          (ngModelChange)="customerId.set($event)"
        >
          @for (option of lookups.customers(); track option.value) {
            <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fa-channel">
        <span>{{ 'shelfLife.rules.salesChannel' | translate }}</span>
        <nz-select
          nzId="fa-channel"
          nzAllowClear
          [ngModel]="channel()"
          (ngModelChange)="channel.set($event)"
        >
          @for (option of channels; track option) {
            <nz-option
              [nzValue]="option"
              [nzLabel]="'shelfLife.channel.' + option | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fa-reference">
        <span>{{ 'shelfLife.rules.referenceDate' | translate }}</span>
        <input
          nz-input
          id="fa-reference"
          type="date"
          [ngModel]="referenceDate()"
          (ngModelChange)="referenceDate.set($event)"
        />
      </label>
    </div>

    @if (source() === 'items') {
      <div class="form-grid">
        @for (row of itemRows(); track $index) {
          <label class="field" [attr.for]="'fa-item-' + $index">
            <span>{{ 'shelfLife.rules.item' | translate }}</span>
            <nz-select
              [nzId]="'fa-item-' + $index"
              nzShowSearch
              [ngModel]="row.stock_item_id"
              (ngModelChange)="setRow($index, { stock_item_id: $event })"
            >
              @for (option of lookups.items(); track option.value) {
                <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" [attr.for]="'fa-qty-' + $index">
            <span>{{ 'shelfLife.column.quantity' | translate }}</span>
            <nz-input-number
              [nzId]="'fa-qty-' + $index"
              [nzMin]="0"
              [ngModel]="row.quantity"
              (ngModelChange)="setRow($index, { quantity: $event })"
            ></nz-input-number>
          </label>
          <div class="field">
            <button
              nz-button
              nzDanger
              type="button"
              [disabled]="itemRows().length === 1"
              (click)="removeRow($index)"
            >
              {{ 'shelfLife.allocation.removeItem' | translate }}
            </button>
          </div>
        }
        <div class="wide">
          <button nz-button type="button" data-test="add-item" (click)="addRow()">
            {{ 'shelfLife.allocation.addItem' | translate }}
          </button>
        </div>
      </div>
    }

    <div class="toolbar">
      <button
        nz-button
        type="button"
        data-test="simulate"
        [nzLoading]="store.loading() && lastMode() === 'simulate'"
        [disabled]="!request('simulate') || store.loading()"
        (click)="run('simulate')"
      >
        {{ 'shelfLife.allocation.simulate' | translate }}
      </button>
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="execute"
          [nzLoading]="store.loading() && lastMode() === 'execute'"
          [disabled]="!request('execute') || store.loading()"
          (click)="run('execute')"
        >
          {{ 'shelfLife.allocation.execute' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.result(); as result) {
        <p class="hint" data-test="result-mode">
          {{ (result.mode === 'execute' ? 'shelfLife.allocation.executed' : 'shelfLife.allocation.simulated') | translate }}
        </p>

        @for (warning of result.warnings; track $index) {
          <nz-alert
            class="feedback"
            data-test="warning"
            [attr.data-code]="warning.code"
            [nzType]="warning.code === 'stock_fails_shelf_life' ? 'error' : 'warning'"
            nzShowIcon
            [nzMessage]="
              (warning.code === 'stock_fails_shelf_life'
                ? 'shelfLife.shortfall.stockFailsShelfLife'
                : 'shelfLife.shortfall.title'
              ) | translate
            "
            [nzDescription]="itemName(result.items, warning.stock_item_id) + ' - ' + trim(warning.short)"
          ></nz-alert>
        }

        @for (item of result.items; track item.stock_item_id) {
          <div class="alloc-item" [attr.data-test]="'item-' + item.stock_item_id">
            <div class="alloc-head">
              <strong>{{ item.sku }}</strong>
              <span>{{ item.name }}</span>
              <nz-tag>{{ item.strategy | uppercase }}</nz-tag>
              <span class="hint">
                {{ 'shelfLife.allocation.requested' | translate }}: {{ trim(item.requested) }} ·
                {{ 'shelfLife.allocation.allocated' | translate }}: {{ trim(item.allocated) }} ·
                {{ 'shelfLife.allocation.short' | translate }}: {{ trim(item.short) }}
              </span>
            </div>
            <div class="alloc-head">
              <span class="hint">{{ 'shelfLife.allocation.requirement' | translate }}:</span>
              <nz-tag>{{
                'shelfLife.allocation.requirementSource.' + item.requirement.source | translate
              }}</nz-tag>
              @if (item.requirement.min_residual_days !== null) {
                <nz-tag>{{
                  'shelfLife.common.days'
                    | translate: { count: item.requirement.min_residual_days }
                }}</nz-tag>
              }
              @if (item.requirement.min_residual_percent !== null) {
                <nz-tag>{{ item.requirement.min_residual_percent }} %</nz-tag>
              }
              @if (item.requirement.enforcement_mode) {
                <nz-tag>{{
                  'shelfLife.enforcement.' + item.requirement.enforcement_mode | translate
                }}</nz-tag>
              }
            </div>

            <nz-table
              nzSize="small"
              [nzData]="item.lines"
              [nzShowPagination]="false"
              [nzScroll]="{ x: '900px' }"
              [nzNoResult]="noLines"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'shelfLife.column.lot' | translate }}</th>
                  <th scope="col">{{ 'shelfLife.column.bin' | translate }}</th>
                  <th scope="col" class="numeric">{{ 'shelfLife.column.quantity' | translate }}</th>
                  <th scope="col">{{ 'shelfLife.column.bestBefore' | translate }}</th>
                  <th scope="col">{{ 'shelfLife.column.expiry' | translate }}</th>
                  <th scope="col" class="numeric">
                    {{ 'shelfLife.column.remainingDays' | translate }}
                  </th>
                  <th scope="col">{{ 'shelfLife.column.residual' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of item.lines; track line.quant_id) {
                  <tr>
                    <td class="mono">{{ line.lot_number ?? '-' }}</td>
                    <td class="mono">{{ line.bin_code }}</td>
                    <td class="numeric">{{ trim(line.quantity) }}</td>
                    <td>{{ line.best_before_date | date: 'yyyy-MM-dd' }}</td>
                    <td>{{ line.expiration_date | date: 'yyyy-MM-dd' }}</td>
                    <td class="numeric" [class.negative]="(line.remaining_days ?? 0) < 0">
                      {{ line.remaining_days ?? '-' }}
                    </td>
                    <td>
                      <app-traffic-light-tag [light]="line.traffic_light" />
                      @if (line.residual_percent !== null) {
                        <nz-progress
                          nzSize="small"
                          [nzPercent]="percent(line.residual_percent)"
                          [nzStrokeColor]="stroke(line.traffic_light)"
                        ></nz-progress>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <ng-template #noLines>
              <nz-empty [nzNotFoundContent]="'shelfLife.allocation.noLines' | translate"></nz-empty>
            </ng-template>

            @if (item.shortfall; as shortfall) {
              <nz-alert
                class="shortfall"
                data-test="shortfall"
                [attr.data-blocked]="shortfall.blocked_by_shelf_life"
                [nzType]="shortfall.blocked_by_shelf_life ? 'error' : 'warning'"
                nzShowIcon
                [nzMessage]="'shelfLife.shortfall.title' | translate"
                [nzDescription]="shortfallDetail"
              ></nz-alert>
              <ng-template #shortfallDetail>
                @if (shortfall.blocked_by_shelf_life) {
                  <strong data-test="blocked-by-shelf-life">{{
                    'shelfLife.shortfall.stockFailsShelfLife' | translate
                  }}</strong>
                }
                <div>
                  {{ 'shelfLife.shortfall.physical' | translate }}:
                  {{ trim(shortfall.physical_available) }} ·
                  {{ 'shelfLife.shortfall.compliant' | translate }}:
                  {{ trim(shortfall.compliant_available) }} ·
                  {{ 'shelfLife.allocation.short' | translate }}: {{ trim(shortfall.short) }}
                </div>
                <ul class="shortfall-list">
                  @for (entry of excluded(item); track entry.reason) {
                    <li [class.negative]="entry.reason === 'below_min_shelf_life'">
                      {{ 'shelfLife.shortfall.excluded.' + entry.reason | translate }}:
                      {{ trim(entry.quantity) }}
                    </li>
                  }
                </ul>
              </ng-template>
            }
          </div>
        }
      }
    </nz-spin>

    <h3 class="section-title">{{ 'shelfLife.allocation.pickList' | translate }}</h3>
    <div class="toolbar">
      <label class="field" for="fa-load-picklist">
        <span>{{ 'shelfLife.allocation.pickList' | translate }}</span>
        <input
          nz-input
          id="fa-load-picklist"
          autocomplete="off"
          [ngModel]="loadPickListId()"
          (ngModelChange)="loadPickListId.set($event)"
          (keyup.enter)="loadPickList()"
        />
      </label>
      <button nz-button type="button" data-test="load-picklist" (click)="loadPickList()">
        {{ 'shelfLife.allocation.loadPickList' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.pickListLoading()">
      @if (store.pickList(); as pickList) {
        <p data-test="picklist-number">
          <strong>{{ pickList.pick_list_number }}</strong>
          <nz-tag>{{ labels.value(pickList.status) }}</nz-tag>
        </p>
        <nz-table
          nzSize="small"
          [nzData]="pickList.lines ?? []"
          [nzShowPagination]="false"
          [nzScroll]="{ x: '700px' }"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'shelfLife.column.product' | translate }}</th>
              <th scope="col" class="numeric">{{ 'shelfLife.pick.toPick' | translate }}</th>
              <th scope="col" class="numeric">{{ 'shelfLife.pick.quantity' | translate }}</th>
              <th scope="col">{{ 'shelfLife.column.status' | translate }}</th>
              <th scope="col">{{ 'shelfLife.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of pickList.lines ?? []; track line.id) {
              <tr [attr.data-test]="'pick-line-' + line.id">
                <td>{{ lineLabel(line) }}</td>
                <td class="numeric">{{ trim(line.quantity_to_pick) }}</td>
                <td class="numeric">{{ trim(line.quantity_picked) }}</td>
                <td>
                  <nz-tag>{{ labels.value(line.status) }}</nz-tag>
                </td>
                <td>
                  @if (canWrite && isOpen(line)) {
                    <button
                      nz-button
                      nzType="primary"
                      nzSize="small"
                      type="button"
                      data-test="confirm-pick"
                      (click)="confirming.set(line)"
                    >
                      {{ 'shelfLife.pick.confirm' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    @if (store.pickList(); as pickList) {
      <app-fefo-pick-confirm
        [line]="confirming()"
        [pickListId]="pickList.id"
        (closed)="confirming.set(null)"
        (confirmed)="onConfirmed(pickList.id)"
      />
    }
  `,
})
export class FefoAllocationComponent implements OnInit {
  /** Route parameter `:pickListId`: opens that pick list in the confirmation panel. */
  readonly pickListId = input<string | undefined>();

  protected readonly store = inject(FefoAllocationStore);
  protected readonly lookups = inject(ShelfLifeLookupStore);
  protected readonly labels = inject(ResourceLabelsService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);

  protected readonly canWrite = inject(PermissionsService).canWrite(SHELF_LIFE_MODULE);
  protected readonly channels = SHELF_LIFE_SALES_CHANNELS;

  protected readonly warehouseId = signal<string | null>(null);
  protected readonly source = signal<AllocationSource>('items');
  protected readonly salesOrderId = signal('');
  protected readonly pickListInput = signal('');
  protected readonly itemRows = signal<AllocationItemRow[]>([{ stock_item_id: null, quantity: null }]);
  protected readonly customerId = signal<string | null>(null);
  protected readonly channel = signal<ShelfLifeSalesChannel | null>(null);
  protected readonly referenceDate = signal('');
  protected readonly lastMode = signal<ShelfLifeAllocationMode>('simulate');

  protected readonly loadPickListId = signal('');
  protected readonly confirming = signal<ShelfLifePickLine | null>(null);

  private readonly formValue = computed<AllocationFormValue>(() => ({
    warehouseId: this.warehouseId(),
    source: this.source(),
    salesOrderId: this.salesOrderId(),
    pickListId: this.pickListInput(),
    items: this.itemRows(),
    customerId: this.customerId(),
    channel: this.channel(),
    referenceDate: this.referenceDate(),
  }));

  protected readonly errorText = computed(() =>
    Object.values(this.store.errors())
      .map((messages) => messages[0] ?? '')
      .join(' '),
  );

  constructor() {
    effect(() => {
      const id = this.pickListId();
      if (id) {
        this.loadPickListId.set(id);
        void this.store.loadPickList(id);
      }
    });
  }

  ngOnInit(): void {
    void this.lookups.load();
  }

  protected request(mode: ShelfLifeAllocationMode) {
    return buildAllocationRequest(this.formValue(), mode);
  }

  protected async run(mode: ShelfLifeAllocationMode): Promise<void> {
    const request = this.request(mode);
    if (!request) {
      return;
    }
    this.lastMode.set(mode);
    const outcome = await this.store.allocate(request);
    const created = this.store.result()?.pick_list_id;
    if (outcome.ok && mode === 'execute' && created) {
      this.loadPickListId.set(created);
      const loaded = await this.store.loadPickList(created);
      const number = loaded ? (this.store.pickList()?.pick_list_number ?? created) : created;
      this.message.success(this.i18n.translate('shelfLife.allocation.created', { number }));
    } else if (!outcome.ok && outcome.status === 403) {
      this.message.error(this.i18n.translate('shelfLife.message.forbidden'));
    }
  }

  protected setRow(index: number, patch: Partial<AllocationItemRow>): void {
    this.itemRows.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  protected addRow(): void {
    this.itemRows.update((rows) => [...rows, { stock_item_id: null, quantity: null }]);
  }

  protected removeRow(index: number): void {
    this.itemRows.update((rows) => (rows.length > 1 ? rows.filter((_, i) => i !== index) : rows));
  }

  protected async loadPickList(): Promise<void> {
    const id = this.loadPickListId().trim();
    if (id) {
      await this.store.loadPickList(id);
    }
  }

  protected async onConfirmed(pickListId: string): Promise<void> {
    this.confirming.set(null);
    await this.store.loadPickList(pickListId);
  }

  protected excluded(item: ShelfLifeAllocationItem) {
    return excludedEntries(item.shortfall);
  }

  protected itemName(items: readonly ShelfLifeAllocationItem[], id: string): string {
    const item = items.find((candidate) => candidate.stock_item_id === id);
    return item ? [item.sku, item.name].filter((part) => !!part).join(' ') : id;
  }

  protected lineLabel(line: ShelfLifePickLine): string {
    const option = this.lookups.items().find((candidate) => candidate.value === line.stock_item_id);
    return line.item?.name ?? option?.label ?? line.stock_item_id;
  }

  protected isOpen(line: ShelfLifePickLine): boolean {
    return isOpenPickLine(line);
  }

  protected trim(value: string | number | null | undefined): string {
    return trimQuantity(value);
  }

  protected percent(value: number | null): number {
    return progressPercent(value);
  }

  protected stroke(light: Parameters<typeof trafficLightStroke>[0]): string {
    return trafficLightStroke(light);
  }
}
