import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  InventoryValuationApiService,
  InventoryItemOption,
  WE_CONTAINER_TYPES,
  WE_LOAD_UNIT_STATUSES,
  WeContainerType,
  WeLabelData,
  WeLoadUnit,
  WeLoadUnitStatus,
  WeQuant,
  WmsEnterpriseApiService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WeFeedbackComponent, WeTagComponent } from './we-shared.components';
import { WeLoadUnitStore, WeLookupStore } from './we.stores';
import {
  flattenTree,
  loadUnitStatusColor,
  loadUnitStatusIcon,
  normalizeScan,
  saveBlob,
  toNumber,
  trimQuantity,
  unitAbilities,
} from './we.util';

type ActionMode = 'pack' | 'unpack' | 'split' | 'nest' | 'merge' | 'move' | 'seal' | 'damage';

interface CreateForm {
  warehouse_id: string | null;
  bin_id: string | null;
  container_type: WeContainerType;
  lpn: string;
  tare_weight_kg: number | null;
  max_weight_kg: number | null;
  height_cm: number | null;
  is_hazmat: boolean;
  notes: string;
}

interface ActionForm {
  stock_item_id: string | null;
  lot_id: string | null;
  quantity: number | null;
  target_id: string | null;
  bin_id: string | null;
  scanned_source: string;
  text: string;
  container_type: WeContainerType | null;
}

const blankCreate = (warehouseId: string | null): CreateForm => ({
  warehouse_id: warehouseId,
  bin_id: null,
  container_type: 'euro_pallet',
  lpn: '',
  tare_weight_kg: null,
  max_weight_kg: null,
  height_cm: null,
  is_hazmat: false,
  notes: '',
});

const blankAction = (): ActionForm => ({
  stock_item_id: null,
  lot_id: null,
  quantity: null,
  target_id: null,
  bin_id: null,
  scanned_source: '',
  text: '',
  container_type: null,
});

/** Load unit (SSCC / LPN) explorer: scan or search, nested content tree, pack, nest, move, split, merge, seal and labels. */
@Component({
  selector: 'app-we-load-units',
  imports: [
    DecimalPipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
    WeFeedbackComponent,
    WeTagComponent,
  ],
  styleUrl: './we.scss',
  template: `
    <app-page-header
      [title]="'WMSENT.UI.units.title' | translate"
      [subtitle]="'WMSENT.UI.units.subtitle' | translate"
    ></app-page-header>

    <app-we-feedback
      [feedback]="store.feedback()"
      (closed)="store.clearFeedback()"
    ></app-we-feedback>

    <div class="toolbar">
      <div class="field">
        <label for="we-units-warehouse">{{ 'WMSENT.UI.common.warehouse' | translate }}</label>
        <nz-select
          id="we-units-warehouse"
          style="min-width: 240px"
          [ngModel]="warehouseId()"
          (ngModelChange)="setWarehouse($event)"
          nzAllowClear
        >
          @for (option of lookups.warehouses(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="we-units-status">{{ 'WMSENT.UI.common.status' | translate }}</label>
        <nz-select
          id="we-units-status"
          style="min-width: 160px"
          [ngModel]="status()"
          (ngModelChange)="status.set($event); search()"
          nzAllowClear
        >
          @for (value of statuses; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'WMSENT.V.' + value | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="we-units-type">{{ 'WMSENT.UI.units.container' | translate }}</label>
        <nz-select
          id="we-units-type"
          style="min-width: 170px"
          [ngModel]="containerType()"
          (ngModelChange)="containerType.set($event); search()"
          nzAllowClear
        >
          @for (value of containerTypes; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'WMSENT.V.container_' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </div>
      <div class="field we-scan">
        <label for="we-units-scan">{{ 'WMSENT.UI.units.scan' | translate }}</label>
        <input
          id="we-units-scan"
          nz-input
          [ngModel]="term()"
          (ngModelChange)="term.set($event)"
          (keydown.enter)="search()"
          [placeholder]="'WMSENT.UI.units.scanPlaceholder' | translate"
          autocomplete="off"
        />
      </div>
      <button nz-button (click)="search()">{{ 'WMSENT.UI.common.search' | translate }}</button>
      <div class="spacer"></div>
      <button nz-button nzType="primary" (click)="openCreate()">
        <i class="fa-solid fa-plus" aria-hidden="true"></i>
        {{ 'WMSENT.UI.units.create' | translate }}
      </button>
    </div>

    <nz-table
      #unitsTable
      [nzData]="store.units()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.meta().total"
      [nzPageIndex]="store.meta().current_page"
      [nzPageSize]="store.meta().per_page"
      nzSize="small"
      (nzPageIndexChange)="goTo($event)"
    >
      <thead>
        <tr>
          <th>{{ 'WMSENT.UI.units.lpn' | translate }}</th>
          <th>SSCC</th>
          <th>{{ 'WMSENT.UI.units.container' | translate }}</th>
          <th>{{ 'WMSENT.UI.common.status' | translate }}</th>
          <th>{{ 'WMSENT.UI.units.location' | translate }}</th>
          <th>{{ 'WMSENT.UI.units.grossWeight' | translate }}</th>
          <th>{{ 'WMSENT.UI.units.quantity' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (unit of unitsTable.data; track unit.id) {
          <tr
            [class.ant-table-row-selected]="store.selected()?.id === unit.id"
            (click)="select(unit)"
            style="cursor: pointer"
          >
            <td>
              <button
                type="button"
                nz-button
                nzType="link"
                (click)="select(unit); $event.stopPropagation()"
              >
                {{ unit.lpn }}
              </button>
            </td>
            <td class="mono">{{ unit.sscc }}</td>
            <td>{{ 'WMSENT.V.container_' + unit.container_type | translate }}</td>
            <td>
              <app-we-tag
                [value]="unit.status"
                [color]="color(unit.status)"
                [icon]="icon(unit.status)"
              ></app-we-tag>
            </td>
            <td>{{ unit.bin?.code ?? '-' }}</td>
            <td>{{ unit.metrics?.gross_weight_kg | number: '1.1-3' }} kg</td>
            <td>{{ trim(unit.metrics?.quantity) }}</td>
          </tr>
        } @empty {
          <tr>
            <td colspan="7" class="hint">{{ 'WMSENT.UI.units.empty' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>

    @if (store.selected(); as unit) {
      <nz-card class="we-detail" style="margin-top: 16px" [nzTitle]="unit.lpn">
        <div class="toolbar">
          <button nz-button (click)="openAction('pack')" [disabled]="!can().pack">
            {{ 'WMSENT.UI.units.pack' | translate }}
          </button>
          <button nz-button (click)="openAction('unpack')" [disabled]="!can().pack">
            {{ 'WMSENT.UI.units.unpack' | translate }}
          </button>
          <button nz-button (click)="openAction('nest')" [disabled]="!can().nest">
            {{ 'WMSENT.UI.units.nest' | translate }}
          </button>
          <button
            nz-button
            (click)="store.unnest(unit.id)"
            [disabled]="unit.parent_load_unit_id === null || store.busy()"
          >
            {{ 'WMSENT.UI.units.unnest' | translate }}
          </button>
          <button nz-button nzType="primary" (click)="openAction('move')" [disabled]="!can().move">
            {{ 'WMSENT.UI.units.move' | translate }}
          </button>
          <button nz-button (click)="openAction('split')" [disabled]="!can().split">
            {{ 'WMSENT.UI.units.splitAction' | translate }}
          </button>
          <button nz-button (click)="openAction('merge')" [disabled]="!can().split">
            {{ 'WMSENT.UI.units.merge' | translate }}
          </button>
          <button nz-button (click)="openAction('seal')" [disabled]="!can().seal">
            {{ 'WMSENT.UI.units.seal' | translate }}
          </button>
          <button
            nz-button
            (click)="store.reopen(unit.id)"
            [disabled]="!can().reopen || store.busy()"
          >
            {{ 'WMSENT.UI.units.reopen' | translate }}
          </button>
          <button nz-button nzDanger (click)="openAction('damage')">
            {{ 'WMSENT.UI.units.damage' | translate }}
          </button>
          <div class="spacer"></div>
          <button nz-button (click)="previewLabel(unit)">
            <i class="fa-solid fa-eye" aria-hidden="true"></i>
            {{ 'WMSENT.UI.units.labelPreview' | translate }}
          </button>
          <button nz-button (click)="download(unit, 'zpl')">ZPL</button>
          <button nz-button (click)="download(unit, 'pdf')">PDF</button>
          <button
            nz-button
            nzDanger
            nz-popconfirm
            [nzPopconfirmTitle]="'WMSENT.UI.units.confirmDelete' | translate"
            (nzOnConfirm)="store.remove(unit.id)"
            [disabled]="!can().remove"
          >
            {{ 'WMSENT.UI.common.delete' | translate }}
          </button>
        </div>

        <div class="form-grid" style="margin-bottom: 16px">
          <div class="field">
            <span class="hint">SSCC</span><span class="mono">{{ unit.sscc }}</span>
          </div>
          <div class="field">
            <span class="hint">{{ 'WMSENT.UI.units.netWeight' | translate }}</span><span
              >{{ unit.metrics?.net_weight_kg }} kg</span
            >
          </div>
          <div class="field">
            <span class="hint">{{ 'WMSENT.UI.units.grossWeight' | translate }}</span><span
              >{{ unit.metrics?.gross_weight_kg }} kg</span
            >
          </div>
          <div class="field">
            <span class="hint">{{ 'WMSENT.UI.units.volume' | translate }}</span><span
              >{{ unit.metrics?.volume_m3 }} m³</span
            >
          </div>
          <div class="field">
            <span class="hint">{{ 'WMSENT.UI.units.seal' | translate }}</span><span>{{
              unit.seal_number ?? '-'
            }}</span>
          </div>
          @if (unit.is_hazmat) {
            <div class="field">
              <app-we-tag value="hazmat" color="error" icon="fa-solid fa-biohazard"></app-we-tag>
            </div>
          }
        </div>

        <h4>{{ 'WMSENT.UI.units.contentTree' | translate }}</h4>
        @if (store.tree(); as root) {
          <nz-table #treeTable [nzData]="rows()" nzSize="small" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'WMSENT.UI.units.lpn' | translate }}</th>
                <th>{{ 'WMSENT.UI.units.item' | translate }}</th>
                <th>{{ 'WMSENT.UI.units.quantity' | translate }}</th>
                <th>{{ 'WMSENT.UI.units.grossWeight' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of treeTable.data; track row.node.id) {
                <tr>
                  <td [style.padding-left.px]="16 + row.depth * 24">
                    <span class="we-tree-row">
                      <i
                        [class]="row.depth === 0 ? 'fa-solid fa-pallet' : 'fa-solid fa-box'"
                        aria-hidden="true"
                      ></i>
                      {{ row.node.lpn }}
                      <app-we-tag
                        [value]="row.node.status"
                        [color]="color(row.node.status)"
                        [icon]="icon(row.node.status)"
                      ></app-we-tag>
                    </span>
                  </td>
                  <td>
                    @for (item of row.node.items; track item.stock_item_id + (item.lot_id ?? '')) {
                      <div>
                        {{ item.sku }} {{ item.name }}
                        @if (item.lot_number) {
                          <span class="hint"> · {{ item.lot_number }}</span>
                        }
                      </div>
                    }
                  </td>
                  <td>
                    @for (item of row.node.items; track item.stock_item_id + (item.lot_id ?? '')) {
                      <div>{{ trim(item.quantity) }}</div>
                    }
                  </td>
                  <td>{{ row.node.metrics.gross_weight_kg }} kg</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <span class="hint"
            >{{ root.metrics.units }} {{ 'WMSENT.UI.units.unitsCount' | translate }}</span
          >
        }
      </nz-card>
    }

    <nz-modal
      [nzVisible]="createOpen()"
      [nzTitle]="'WMSENT.UI.units.create' | translate"
      [nzOkText]="'WMSENT.UI.common.save' | translate"
      [nzCancelText]="'WMSENT.UI.common.cancel' | translate"
      [nzOkDisabled]="create.warehouse_id === null"
      (nzOnCancel)="createOpen.set(false)"
      (nzOnOk)="submitCreate()"
    >
      <ng-container *nzModalContent>
        <div class="form-grid">
          <div class="field">
            <label for="we-new-warehouse">{{ 'WMSENT.UI.common.warehouse' | translate }}</label>
            <nz-select
              id="we-new-warehouse"
              [(ngModel)]="create.warehouse_id"
              (ngModelChange)="loadBins($event)"
            >
              @for (option of lookups.warehouses(); track option.id) {
                <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="we-new-bin">{{ 'WMSENT.UI.units.location' | translate }}</label>
            <nz-select id="we-new-bin" [(ngModel)]="create.bin_id" nzShowSearch nzAllowClear>
              @for (bin of lookups.bins(); track bin.id) {
                <nz-option [nzValue]="bin.id" [nzLabel]="bin.label"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="we-new-type">{{ 'WMSENT.UI.units.container' | translate }}</label>
            <nz-select id="we-new-type" [(ngModel)]="create.container_type">
              @for (value of containerTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'WMSENT.V.container_' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="we-new-lpn">{{ 'WMSENT.UI.units.lpnOptional' | translate }}</label>
            <input id="we-new-lpn" nz-input [(ngModel)]="create.lpn" maxlength="40" />
          </div>
          <div class="field">
            <label for="we-new-tare">{{ 'WMSENT.UI.units.tare' | translate }}</label>
            <nz-input-number
              id="we-new-tare"
              [(ngModel)]="create.tare_weight_kg"
              [nzMin]="0"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="we-new-max">{{ 'WMSENT.UI.units.maxWeight' | translate }}</label>
            <nz-input-number
              id="we-new-max"
              [(ngModel)]="create.max_weight_kg"
              [nzMin]="0"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="we-new-height">{{ 'WMSENT.UI.units.height' | translate }}</label>
            <nz-input-number
              id="we-new-height"
              [(ngModel)]="create.height_cm"
              [nzMin]="0"
            ></nz-input-number>
          </div>
          <label
            for="we-new-hazmat"
            nzId="we-new-hazmat"
            nz-checkbox
            [(ngModel)]="create.is_hazmat"
            >{{ 'WMSENT.UI.units.hazmat' | translate }}</label
          >
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="mode() !== null"
      [nzTitle]="mode() ? ('WMSENT.UI.units.dialog_' + mode() | translate) : ''"
      [nzOkText]="'WMSENT.UI.common.confirm' | translate"
      [nzCancelText]="'WMSENT.UI.common.cancel' | translate"
      [nzOkDisabled]="!actionReady()"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="mode.set(null)"
      (nzOnOk)="submitAction()"
    >
      <ng-container *nzModalContent>
        <div class="form-grid">
          @if (mode() === 'pack' || mode() === 'unpack' || mode() === 'split') {
            <div class="field">
              <label for="we-act-item">{{ 'WMSENT.UI.units.item' | translate }}</label>
              <nz-select
                id="we-act-item"
                [(ngModel)]="action.stock_item_id"
                (ngModelChange)="onItem($event)"
                nzShowSearch
                nzServerSearch
                (nzOnSearch)="searchItems($event)"
              >
                @for (item of itemOptions(); track item.id) {
                  <nz-option
                    [nzValue]="item.id"
                    [nzLabel]="item.sku + ' · ' + (item.name ?? '')"
                  ></nz-option>
                }
              </nz-select>
            </div>
            @if (lotOptions().length > 0) {
              <div class="field">
                <label for="we-act-lot">{{ 'WMSENT.UI.units.lot' | translate }}</label>
                <nz-select id="we-act-lot" [(ngModel)]="action.lot_id" nzAllowClear>
                  @for (lot of lotOptions(); track lot.id) {
                    <nz-option [nzValue]="lot.id" [nzLabel]="lot.label"></nz-option>
                  }
                </nz-select>
              </div>
            }
            <div class="field">
              <label for="we-act-qty">{{ 'WMSENT.UI.units.quantity' | translate }}</label>
              <nz-input-number
                id="we-act-qty"
                [(ngModel)]="action.quantity"
                [nzMin]="0"
              ></nz-input-number>
            </div>
            @if (mode() === 'split') {
              <div class="field">
                <label for="we-act-container">{{ 'WMSENT.UI.units.container' | translate }}</label>
                <nz-select id="we-act-container" [(ngModel)]="action.container_type" nzAllowClear>
                  @for (value of containerTypes; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'WMSENT.V.container_' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </div>
            }
          }
          @if (mode() === 'nest' || mode() === 'merge') {
            <div class="field">
              <label for="we-act-target">{{ 'WMSENT.UI.units.targetUnit' | translate }}</label>
              <nz-select id="we-act-target" [(ngModel)]="action.target_id" nzShowSearch>
                @for (candidate of targets(); track candidate.id) {
                  <nz-option
                    [nzValue]="candidate.id"
                    [nzLabel]="candidate.lpn + ' · ' + candidate.sscc"
                  ></nz-option>
                }
              </nz-select>
            </div>
          }
          @if (mode() === 'move') {
            <div class="field">
              <label for="we-act-source">{{ 'WMSENT.UI.units.scanSource' | translate }}</label>
              <input
                id="we-act-source"
                nz-input
                [(ngModel)]="action.scanned_source"
                autocomplete="off"
              />
            </div>
            <div class="field">
              <label for="we-act-bin">{{ 'WMSENT.UI.units.destination' | translate }}</label>
              <nz-select id="we-act-bin" [(ngModel)]="action.bin_id" nzShowSearch>
                @for (bin of lookups.bins(); track bin.id) {
                  <nz-option
                    [nzValue]="bin.id"
                    [nzLabel]="bin.label"
                    [nzDisabled]="bin.is_locked"
                  ></nz-option>
                }
              </nz-select>
            </div>
          }
          @if (mode() === 'seal' || mode() === 'damage') {
            <div class="field">
              <label for="we-act-text">{{
                mode() === 'seal'
                  ? ('WMSENT.UI.units.sealNumber' | translate)
                  : ('WMSENT.UI.units.notes' | translate)
              }}</label>
              <input id="we-act-text" nz-input [(ngModel)]="action.text" maxlength="255" />
            </div>
          }
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="label() !== null"
      [nzTitle]="'WMSENT.UI.units.labelPreview' | translate"
      [nzFooter]="null"
      (nzOnCancel)="label.set(null)"
    >
      <ng-container *nzModalContent>
        @if (label(); as data) {
          <p class="mono">
            <strong>(00) {{ data.payload.sscc }}</strong>
          </p>
          <p>
            {{ data.payload.lpn }} ·
            {{ 'WMSENT.V.container_' + data.payload.container_type | translate }} ·
            {{ data.payload.bin }}
          </p>
          <p>
            {{ 'WMSENT.UI.units.grossWeight' | translate }}: {{ data.payload.gross_weight_kg }} kg
          </p>
          @for (line of data.payload.items; track line) {
            <div>{{ line }}</div>
          }
          <pre class="mono" style="max-height: 220px; overflow: auto">{{ data.zpl }}</pre>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class LoadUnitsComponent implements OnInit {
  protected readonly store = inject(WeLoadUnitStore);
  protected readonly lookups = inject(WeLookupStore);
  private readonly api = inject(WmsEnterpriseApiService);
  private readonly items = inject(InventoryValuationApiService);
  private readonly route = inject(ActivatedRoute);

  protected readonly statuses = WE_LOAD_UNIT_STATUSES;
  protected readonly containerTypes = WE_CONTAINER_TYPES;

  protected readonly warehouseId = signal<string | undefined>(undefined);
  protected readonly status = signal<WeLoadUnitStatus | undefined>(undefined);
  protected readonly containerType = signal<WeContainerType | undefined>(undefined);
  protected readonly term = signal('');
  private binFilter: string | undefined;

  protected readonly createOpen = signal(false);
  protected create: CreateForm = blankCreate(null);

  protected readonly mode = signal<ActionMode | null>(null);
  protected action: ActionForm = blankAction();
  protected readonly itemOptions = signal<InventoryItemOption[]>([]);
  protected readonly lotOptions = signal<{ id: string; label: string }[]>([]);
  protected readonly label = signal<WeLabelData | null>(null);

  protected readonly can = computed(() =>
    unitAbilities(
      this.store.selected() ?? { status: 'consumed', parent_load_unit_id: null, bin_id: null },
    ),
  );
  protected readonly rows = computed(() => {
    const tree = this.store.tree();
    return tree === null ? [] : flattenTree(tree);
  });
  protected readonly targets = computed(() => {
    const selected = this.store.selected();
    return this.store
      .units()
      .filter(
        (unit) =>
          unit.id !== selected?.id &&
          unit.bin_id === selected?.bin_id &&
          !['shipped', 'consumed'].includes(unit.status),
      );
  });
  /** Whether the open dialog has what its action needs. */
  protected actionReady(): boolean {
    const form = this.action;
    switch (this.mode()) {
      case 'pack':
      case 'unpack':
      case 'split':
        return form.stock_item_id !== null && (form.quantity ?? 0) > 0;
      case 'nest':
      case 'merge':
        return form.target_id !== null;
      case 'move':
        return form.bin_id !== null;
      case 'seal':
      case 'damage':
        return true;
      default:
        return false;
    }
  }

  ngOnInit(): void {
    void this.lookups.load();
    const params = this.route.snapshot.queryParamMap;
    this.binFilter = params.get('bin') ?? undefined;
    void this.search();
  }

  protected color(status: WeLoadUnitStatus): string {
    return loadUnitStatusColor(status);
  }

  protected icon(status: WeLoadUnitStatus): string {
    return loadUnitStatusIcon(status);
  }

  protected trim(value: string | null | undefined): string {
    return trimQuantity(value);
  }

  protected setWarehouse(id: string | undefined): void {
    this.warehouseId.set(id);
    void this.search();
  }

  protected async search(): Promise<void> {
    await this.store.list({
      warehouse_id: this.warehouseId(),
      bin_id: this.binFilter,
      status: this.status(),
      container_type: this.containerType(),
      search: normalizeScan(this.term()) || undefined,
      per_page: 25,
    });
    // A scan that finds exactly one unit opens it.
    if (this.term() !== '' && this.store.units().length === 1) {
      await this.select(this.store.units()[0]);
    }
  }

  protected goTo(page: number): void {
    void this.store.list({ ...this.store.filters(), page });
  }

  protected async select(unit: WeLoadUnit): Promise<void> {
    await this.store.select(unit);
    if (unit.warehouse_id) {
      void this.lookups.loadBins(unit.warehouse_id);
    }
  }

  protected openCreate(): void {
    this.create = blankCreate(this.warehouseId() ?? null);
    if (this.create.warehouse_id !== null) {
      void this.lookups.loadBins(this.create.warehouse_id);
    }
    this.createOpen.set(true);
  }

  protected loadBins(warehouseId: string | null): void {
    this.create.bin_id = null;
    if (warehouseId !== null) {
      void this.lookups.loadBins(warehouseId);
    }
  }

  protected async submitCreate(): Promise<void> {
    const form = this.create;
    if (form.warehouse_id === null) {
      return;
    }
    const created = await this.store.create({
      warehouse_id: form.warehouse_id,
      bin_id: form.bin_id,
      container_type: form.container_type,
      lpn: form.lpn.trim() || null,
      tare_weight_kg: toNumber(form.tare_weight_kg),
      max_weight_kg: toNumber(form.max_weight_kg),
      height_cm: toNumber(form.height_cm),
      is_hazmat: form.is_hazmat,
      notes: form.notes || null,
    });
    if (created !== null) {
      this.createOpen.set(false);
      await this.store.select(created);
      await this.search();
    }
  }

  protected async openAction(mode: ActionMode): Promise<void> {
    this.action = blankAction();
    this.lotOptions.set([]);
    this.mode.set(mode);
    if (mode === 'pack' || mode === 'unpack' || mode === 'split') {
      await this.searchItems('');
    }
  }

  protected async searchItems(term: string): Promise<void> {
    this.itemOptions.set(await firstValueFrom(this.items.searchItems(term || undefined)));
  }

  /** The lots of the chosen item that sit in the bin of the unit. */
  protected async onItem(itemId: string | null): Promise<void> {
    this.action.lot_id = null;
    this.lotOptions.set([]);
    const unit = this.store.selected();
    if (itemId === null || unit?.bin_id == null) {
      return;
    }
    const page = await firstValueFrom(
      this.api.listQuants({ warehouse_bin_id: unit.bin_id, stock_item_id: itemId, per_page: 50 }),
    );
    this.lotOptions.set(
      page.data
        .filter((quant: WeQuant) => quant.lot_id !== null)
        .map((quant: WeQuant) => ({
          id: quant.lot_id as string,
          label: `${quant.lot?.lot_number ?? quant.lot_id} (${trimQuantity(quant.quantity)})`,
        })),
    );
  }

  protected async submitAction(): Promise<void> {
    const unit = this.store.selected();
    const mode = this.mode();
    const form = this.action;
    if (unit === null || mode === null) {
      return;
    }
    const content = () => ({
      stock_item_id: form.stock_item_id ?? '',
      lot_id: form.lot_id,
      quantity: form.quantity ?? 0,
    });
    let result: WeLoadUnit | null = null;
    switch (mode) {
      case 'pack':
        result = await this.store.pack(unit.id, content());
        break;
      case 'unpack':
        result = await this.store.unpack(unit.id, content());
        break;
      case 'split':
        result = await this.store.split(unit.id, {
          container_type: form.container_type,
          lines: [content()],
        });
        break;
      case 'nest':
        result = await this.store.nest(unit.id, form.target_id ?? '');
        break;
      case 'merge':
        result = await this.store.merge(unit.id, form.target_id ?? '');
        break;
      case 'move':
        result = await this.store.move(
          unit.id,
          form.bin_id ?? '',
          form.scanned_source.trim() || undefined,
        );
        break;
      case 'seal':
        result = await this.store.seal(unit.id, form.text.trim() || null);
        break;
      case 'damage':
        result = await this.store.damage(unit.id, form.text.trim() || null);
        break;
    }
    if (result !== null) {
      this.mode.set(null);
      await this.store.reload();
    }
  }

  protected async previewLabel(unit: WeLoadUnit): Promise<void> {
    const response = await firstValueFrom(this.api.getLabelPreview(unit.id));
    this.label.set(response.data);
  }

  protected async download(unit: WeLoadUnit, format: 'zpl' | 'pdf'): Promise<void> {
    const blob = await firstValueFrom(this.api.downloadLabel(unit.id, format));
    saveBlob(blob, `${unit.sscc ?? unit.lpn}.${format}`);
  }
}
