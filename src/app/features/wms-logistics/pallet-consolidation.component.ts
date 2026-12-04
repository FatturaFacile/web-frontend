import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  WlGroupBy,
  WlPalletBuild,
  WlPalletContainer,
  WlPalletCriteria,
  WlPalletGroup,
  WlPalletPlan,
  WmsLogisticsApiService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WavePickingLookupStore } from '../wms-picking/wms-picking.stores';
import { failure, WpFeedback } from '../wms-picking/wms-picking.util';
import { WlTagComponent } from './wl-tag.component';
import { byLayer, fillColor, num } from './wms-logistics.util';

/**
 * Multi-order pallet consolidation: the closed parcels of several orders that go to the same destination with the same
 * carrier are planned onto pallets within the weight, height and footprint limits (parcels that must not be stacked on stay in
 * the top layer), the plan can be built as load units with SSCC, and a built pallet can be taken apart again.
 */
@Component({
  selector: 'app-pallet-consolidation',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WlTagComponent,
  ],
  styleUrl: '../wms-picking/wms-picking.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.WMS_PALLET_BUILDS' | translate"
      [subtitle]="'WMSLOG.UI.pallets.subtitle' | translate"
    ></app-page-header>

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="pallet-feedback"
        role="alert"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <div class="toolbar" data-test="pallet-criteria">
      <label class="field" for="pallet-warehouse">
        <span>{{ 'WMSLOG.UI.field.warehouse' | translate }}</span>
        <nz-select
          nzId="pallet-warehouse"
          style="min-width: 220px"
          [ngModel]="warehouseId()"
          (ngModelChange)="selectWarehouse($event)"
        >
          @for (warehouse of lookups.warehouses(); track warehouse.id) {
            <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="pallet-carrier">
        <span>{{ 'WMSLOG.UI.pallets.carrier' | translate }}</span>
        <input nz-input id="pallet-carrier" [ngModel]="carrier()" (ngModelChange)="carrier.set($event)" />
      </label>
      <label class="field" for="pallet-group">
        <span>{{ 'WMSLOG.UI.pallets.groupBy' | translate }}</span>
        <nz-select nzId="pallet-group" [ngModel]="groupBy()" (ngModelChange)="groupBy.set($event)">
          @for (value of groupings; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'WMSLOG.V.' + value | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="pallet-container">
        <span>{{ 'WMSLOG.UI.pallets.container' | translate }}</span>
        <nz-select nzId="pallet-container" [ngModel]="container()" (ngModelChange)="container.set($event)">
          @for (value of containers; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'WMSLOG.V.' + value | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="pallet-weight">
        <span>{{ 'WMSLOG.UI.pallets.maxWeight' | translate }}</span>
        <nz-input-number
          nzId="pallet-weight"
          [nzMin]="1"
          [nzStep]="50"
          [ngModel]="maxWeight()"
          (ngModelChange)="maxWeight.set($event)"
        ></nz-input-number>
      </label>
      <label class="field" for="pallet-height">
        <span>{{ 'WMSLOG.UI.pallets.maxHeight' | translate }}</span>
        <nz-input-number
          nzId="pallet-height"
          [nzMin]="10"
          [nzStep]="10"
          [ngModel]="maxHeight()"
          (ngModelChange)="maxHeight.set($event)"
        ></nz-input-number>
      </label>
      <button
        nz-button
        nzType="primary"
        data-test="pallet-plan"
        [disabled]="warehouseId() === null"
        [nzLoading]="busy()"
        (click)="plan()"
      >
        {{ 'WMSLOG.UI.pallets.plan' | translate }}
      </button>
      <button
        nz-button
        data-test="pallet-build"
        [disabled]="!canBuild()"
        [nzLoading]="busy()"
        (click)="build()"
      >
        {{ 'WMSLOG.UI.pallets.build' | translate }}
      </button>
    </div>

    @if (proposal(); as result) {
      <h3 class="section-title">{{ 'WMSLOG.UI.pallets.planTitle' | translate }}</h3>
      <p class="hint" data-test="pallet-summary">
        {{
          'WMSLOG.UI.pallets.summary'
            | translate
              : {
                  pallets: result.summary.pallets,
                  parcels: result.summary.parcels,
                  orders: result.summary.orders,
                }
        }}
      </p>
      @if (result.groups.length === 0) {
        <p class="hint" data-test="pallet-empty">{{ 'WMSLOG.UI.pallets.noGroups' | translate }}</p>
      }
      @for (group of result.groups; track group.destination_key + (group.carrier ?? '')) {
        <nz-card class="pallet-group" [nzTitle]="groupTitle(group)" data-test="pallet-group">
          <div class="pallet-orders">
            @for (order of group.orders; track order.id) {
              <nz-tag>{{ order.order_number }}</nz-tag>
            }
          </div>
          @if (group.unplaced.length > 0) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              data-test="pallet-unplaced"
              [nzMessage]="'WMSLOG.UI.pallets.unplaced' | translate: { count: group.unplaced.length }"
              [nzDescription]="reasons"
            ></nz-alert>
            <ng-template #reasons>
              <ul class="plain-list">
                @for (row of group.unplaced; track row.shipment_parcel_id) {
                  <li>
                    {{ orderNumber(group, row.sales_order_id) }} ·
                    {{ 'WMSLOG.UI.pallets.reason.' + row.reason | translate }}
                  </li>
                }
              </ul>
            </ng-template>
          }
          <nz-table nzSize="small" [nzData]="group.pallets" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>#</th>
                <th>{{ 'WMSLOG.UI.pallets.parcels' | translate }}</th>
                <th>{{ 'WMSLOG.UI.pallets.orders' | translate }}</th>
                <th>{{ 'WMSLOG.UI.pallets.layers' | translate }}</th>
                <th>{{ 'WMSLOG.UI.pallets.weight' | translate }}</th>
                <th>{{ 'WMSLOG.UI.pallets.height' | translate }}</th>
                <th>{{ 'WMSLOG.UI.pallets.volume' | translate }}</th>
                <th>{{ 'WMSLOG.UI.pallets.fill' | translate }}</th>
                <th>{{ 'WMSLOG.UI.pallets.content' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (pallet of group.pallets; track $index) {
                <tr>
                  <td>{{ $index + 1 }}</td>
                  <td>{{ pallet.parcels_count }}</td>
                  <td>{{ pallet.orders_count }}</td>
                  <td>
                    {{ pallet.layers }}
                    @if (pallet.is_capped) {
                      <app-wl-tag value="capped" color="warning" icon="fa-solid fa-hand" />
                    }
                  </td>
                  <td>{{ pallet.gross_weight_kg }} kg</td>
                  <td>{{ pallet.stack_height_cm }} cm</td>
                  <td>{{ pallet.volume_m3 }} m³</td>
                  <td>
                    <nz-tag [nzColor]="color(pallet.fill_percent)">{{ pallet.fill_percent }} %</nz-tag>
                  </td>
                  <td>
                    <details>
                      <summary>{{ 'WMSLOG.UI.pallets.showContent' | translate }}</summary>
                      @for (layer of layers(pallet.parcels); track layer.layer) {
                        <div class="pallet-layer">
                          <strong>{{ 'WMSLOG.UI.pallets.layer' | translate: { n: layer.layer } }}</strong>
                          @for (parcel of layer.parcels; track parcel.shipment_parcel_id) {
                            <div>
                              {{ orderNumber(group, parcel.sales_order_id) }} · {{ parcel.weight_kg }} kg
                              @if (!parcel.is_stackable) {
                                <i class="fa-solid fa-hand" aria-hidden="true"></i>
                              }
                            </div>
                          }
                        </div>
                      }
                    </details>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>
      }
    }

    <h3 class="section-title">{{ 'WMSLOG.UI.pallets.built' | translate }}</h3>
    <nz-table
      nzSize="small"
      data-test="pallet-builds"
      [nzData]="builds()"
      [nzLoading]="loadingBuilds()"
      [nzShowPagination]="false"
    >
      <thead>
        <tr>
          <th>{{ 'WMSLOG.UI.pallets.lpn' | translate }}</th>
          <th>{{ 'WMSLOG.UI.pallets.sscc' | translate }}</th>
          <th>{{ 'WMSLOG.UI.pallets.destination' | translate }}</th>
          <th>{{ 'WMSLOG.UI.pallets.carrier' | translate }}</th>
          <th>{{ 'WMSLOG.UI.pallets.parcels' | translate }}</th>
          <th>{{ 'WMSLOG.UI.pallets.orders' | translate }}</th>
          <th>{{ 'WMSLOG.UI.pallets.weight' | translate }}</th>
          <th>{{ 'WMSLOG.UI.pallets.height' | translate }}</th>
          <th>{{ 'WMSLOG.UI.column.status' | translate }}</th>
          <th>{{ 'WMSLOG.UI.column.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (build of builds(); track build.id) {
          <tr>
            <td class="mono">{{ build.lpn ?? '-' }}</td>
            <td class="mono">{{ build.sscc ?? '-' }}</td>
            <td>{{ build.destination_key }}</td>
            <td>{{ build.carrier ?? '-' }}</td>
            <td>{{ build.parcels_count }}</td>
            <td>{{ build.orders_count }}</td>
            <td>{{ build.gross_weight_kg }} kg</td>
            <td>{{ build.stack_height_cm }} cm</td>
            <td>
              <app-wl-tag
                [value]="build.status"
                [color]="build.status === 'built' ? 'success' : 'default'"
                [icon]="build.status === 'built' ? 'fa-solid fa-pallet' : 'fa-solid fa-box-archive'"
              />
            </td>
            <td class="actions">
              @if (build.status === 'built') {
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  nz-popconfirm
                  [nzPopconfirmTitle]="'WMSLOG.UI.pallets.dissolveConfirm' | translate"
                  (nzOnConfirm)="dissolve(build)"
                >
                  {{ 'WMSLOG.UI.pallets.dissolve' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: [
    `
      .pallet-group {
        margin-bottom: 16px;
      }
      .pallet-orders {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-bottom: 12px;
      }
      .pallet-layer {
        margin: 8px 0;
      }
    `,
  ],
})
export class PalletConsolidationComponent implements OnInit {
  private readonly api = inject(WmsLogisticsApiService);
  protected readonly lookups = inject(WavePickingLookupStore);

  protected readonly groupings: readonly WlGroupBy[] = ['postal_code', 'address'];
  protected readonly containers: readonly WlPalletContainer[] = [
    'euro_pallet',
    'industrial_pallet',
    'roll_cage',
  ];

  protected readonly warehouseId = signal<string | null>(null);
  protected readonly carrier = signal('');
  protected readonly groupBy = signal<WlGroupBy>('postal_code');
  protected readonly container = signal<WlPalletContainer>('euro_pallet');
  protected readonly maxWeight = signal<number | null>(null);
  protected readonly maxHeight = signal<number | null>(null);

  protected readonly proposal = signal<WlPalletPlan | null>(null);
  protected readonly builds = signal<WlPalletBuild[]>([]);
  protected readonly busy = signal(false);
  protected readonly loadingBuilds = signal(false);
  protected readonly feedback = signal<WpFeedback | null>(null);

  protected readonly canBuild = computed(
    () => this.warehouseId() !== null && (this.proposal()?.summary.pallets ?? 0) > 0,
  );

  protected readonly color = fillColor;
  protected readonly layers = byLayer;

  ngOnInit(): void {
    void this.lookups.load().then(() => {
      const first = this.lookups.warehouses()[0];
      if (first && this.warehouseId() === null) {
        this.selectWarehouse(first.id);
      }
    });
  }

  protected selectWarehouse(id: string | null): void {
    this.warehouseId.set(id);
    this.proposal.set(null);
    void this.loadBuilds();
  }

  protected groupTitle(group: WlPalletGroup): string {
    return [group.destination_key, group.carrier].filter((part) => !!part).join(' · ');
  }

  protected orderNumber(group: WlPalletGroup, orderId: string): string {
    return group.orders.find((order) => order.id === orderId)?.order_number ?? orderId;
  }

  protected async plan(): Promise<void> {
    const criteria = this.criteria();
    if (criteria === null) {
      return;
    }
    await this.run(async () => {
      this.proposal.set((await firstValueFrom(this.api.planPallets(criteria))).data);
    });
  }

  protected async build(): Promise<void> {
    const criteria = this.criteria();
    if (criteria === null) {
      return;
    }
    await this.run(async () => {
      const created = (await firstValueFrom(this.api.buildPallets(criteria))).data;
      this.proposal.set(null);
      this.feedback.set({
        type: 'success',
        key: 'WMSLOG.UI.pallets.builtOk',
        params: { count: created.length },
      });
      await this.loadBuilds();
    });
  }

  protected async dissolve(build: WlPalletBuild): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.api.dissolvePalletBuild(build.id));
      this.feedback.set({ type: 'success', key: 'WMSLOG.UI.pallets.dissolved' });
      await this.loadBuilds();
    });
  }

  private criteria(): WlPalletCriteria | null {
    const warehouse = this.warehouseId();
    if (warehouse === null) {
      return null;
    }
    const carrier = this.carrier().trim();
    const weight = this.maxWeight();
    const height = this.maxHeight();

    return {
      warehouse_id: warehouse,
      carrier: carrier === '' ? null : carrier,
      group_by: this.groupBy(),
      container_type: this.container(),
      max_weight_kg: weight !== null && num(weight) > 0 ? weight : null,
      max_height_cm: height !== null && num(height) > 0 ? height : null,
    };
  }

  private async loadBuilds(): Promise<void> {
    const warehouse = this.warehouseId();
    if (warehouse === null) {
      this.builds.set([]);
      return;
    }
    this.loadingBuilds.set(true);
    try {
      this.builds.set((await firstValueFrom(this.api.listPalletBuilds({ warehouse_id: warehouse }))).data);
    } catch (error) {
      this.feedback.set(failure(error));
    } finally {
      this.loadingBuilds.set(false);
    }
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.feedback.set(null);
    try {
      await action();
    } catch (error) {
      this.feedback.set(failure(error));
    } finally {
      this.busy.set(false);
    }
  }
}
