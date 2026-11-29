import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  WE_MAP_METRICS,
  WE_STORAGE_TYPES,
  WE_ZONE_TYPES,
  WeBinPatch,
  WeBulkRequest,
  WeMapBin,
  WeMapMetric,
  WeStorageType,
  WeZoneType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WeFeedbackComponent } from './we-shared.components';
import { WeLookupStore, WeMapStore } from './we.stores';
import {
  binSummary,
  bucketClass,
  bucketIcon,
  bulkTotal,
  legendOf,
  toNumber,
  WE_MAX_BULK_BINS,
} from './we.util';

interface BulkForm {
  zone_code: string;
  zone_name: string;
  zone_type: WeZoneType;
  aisles: number;
  racks: number;
  shelves: number;
  bins: number;
  max_weight_kg: number | null;
  max_volume_cbm: number | null;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  spacing: number | null;
  storage_type: WeStorageType;
  min_temp_c: number | null;
  max_temp_c: number | null;
  is_hazmat_allowed: boolean;
  abc_velocity_class: 'A' | 'B' | 'C' | null;
  max_handling_units: number | null;
}

interface BinForm {
  storage_type: WeStorageType;
  max_weight_kg: number | null;
  max_volume_cbm: number | null;
  max_handling_units: number | null;
  min_temp_c: number | null;
  max_temp_c: number | null;
  is_hazmat_allowed: boolean;
  abc_velocity_class: 'A' | 'B' | 'C' | null;
  is_locked: boolean;
  block_reason: string;
}

const blankBulk = (): BulkForm => ({
  zone_code: '',
  zone_name: '',
  zone_type: 'storage',
  aisles: 2,
  racks: 2,
  shelves: 3,
  bins: 2,
  max_weight_kg: 1000,
  max_volume_cbm: null,
  length_cm: 120,
  width_cm: 80,
  height_cm: 150,
  spacing: 2,
  storage_type: 'pallet_rack',
  min_temp_c: null,
  max_temp_c: null,
  is_hazmat_allowed: false,
  abc_velocity_class: null,
  max_handling_units: 1,
});

/** Floor-plan / rack-elevation explorer with heatmap lenses, the bin inspector and the bulk bin generator wizard. */
@Component({
  selector: 'app-we-warehouse-map',
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzRadioModule,
    NzSelectModule,
    NzStepsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WeFeedbackComponent,
  ],
  styleUrl: './we.scss',
  template: `
    <app-page-header
      [title]="'WMSENT.UI.map.title' | translate"
      [subtitle]="'WMSENT.UI.map.subtitle' | translate"
    ></app-page-header>

    <app-we-feedback [feedback]="store.feedback()" (closed)="dismiss()"></app-we-feedback>

    <div class="toolbar">
      <div class="field">
        <label for="we-map-warehouse">{{ 'WMSENT.UI.common.warehouse' | translate }}</label>
        <nz-select
          id="we-map-warehouse"
          style="min-width: 260px"
          [ngModel]="store.warehouseId()"
          (ngModelChange)="selectWarehouse($event)"
          [nzPlaceHolder]="'WMSENT.UI.common.selectWarehouse' | translate"
        >
          @for (option of lookups.warehouses(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <span id="we-map-lens">{{ 'WMSENT.UI.map.lens' | translate }}</span>
        <nz-radio-group
          [ngModel]="store.metric()"
          (ngModelChange)="setMetric($event)"
          nzButtonStyle="solid"
          aria-labelledby="we-map-lens"
        >
          @for (metric of metrics; track metric) {
            <!-- nz-radio-button renders its own input inside the label -->
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-radio-button [nzValue]="metric">{{
              'WMSENT.UI.map.lens_' + metric | translate
            }}</label>
          }
        </nz-radio-group>
      </div>
      <div class="spacer"></div>
      <button nz-button (click)="refresh()" [disabled]="store.warehouseId() === null">
        <i class="fa-solid fa-rotate" aria-hidden="true"></i>
        {{ 'WMSENT.UI.common.refresh' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        (click)="openWizard()"
        [disabled]="store.warehouseId() === null"
      >
        <i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i>
        {{ 'WMSENT.UI.map.generate' | translate }}
      </button>
    </div>

    @if (store.map(); as map) {
      <div class="kpi-grid">
        <nz-card>
          <strong>{{ map.summary.bins }}</strong> {{ 'WMSENT.UI.map.bins' | translate }}
        </nz-card>
        <nz-card>
          <strong>{{ map.summary.occupied_bins }}</strong>
          {{ 'WMSENT.UI.map.occupied' | translate }}
        </nz-card>
        <nz-card>
          <strong>{{ map.summary.blocked_bins }}</strong> {{ 'WMSENT.UI.map.blocked' | translate }}
        </nz-card>
        <nz-card>
          <strong>{{ map.summary.average_occupancy_pct | number: '1.0-1' }} %</strong>
          {{ 'WMSENT.UI.map.average' | translate }}
        </nz-card>
      </div>

      <div class="we-legend" role="list" [attr.aria-label]="'WMSENT.UI.map.legend' | translate">
        @for (bucket of legend(); track bucket) {
          <span class="we-legend__item" role="listitem">
            <span class="we-swatch" [class]="swatchClass(bucket)"></span>
            <i [class]="icon(bucket)" aria-hidden="true"></i>
            {{ 'WMSENT.UI.map.bucket_' + bucket | translate }} ({{ map.buckets[bucket] ?? 0 }})
          </span>
        }
      </div>

      <div class="we-map">
        @for (zone of map.zones; track zone.id) {
          <section class="we-zone" [attr.aria-label]="zone.name">
            <div class="we-zone__title">
              <i class="fa-solid fa-border-all" aria-hidden="true"></i>
              {{ zone.code }} · {{ zone.name }}
              <nz-tag>{{ 'WMSENT.V.zone_' + zone.zone_type | translate }}</nz-tag>
            </div>
            <div class="we-aisles">
              @for (aisle of zone.aisles; track aisle.code) {
                @for (rack of aisle.racks; track rack.code) {
                  <div class="we-rack">
                    <div class="we-rack__title">{{ aisle.code }} / {{ rack.code }}</div>
                    @for (level of rack.levels; track level.level) {
                      <div class="we-level">
                        <span class="we-level__label">L{{ level.level }}</span>
                        @for (bin of level.bins; track bin.id) {
                          <button
                            type="button"
                            class="we-bin"
                            [class]="tileClass(bin)"
                            [attr.aria-label]="summary(bin)"
                            [title]="summary(bin)"
                            (click)="inspect(bin)"
                          >
                            <i [class]="icon(bin.bucket)" aria-hidden="true"></i>
                          </button>
                        }
                      </div>
                    }
                  </div>
                }
              }
            </div>
          </section>
        } @empty {
          <p class="hint">{{ 'WMSENT.UI.map.empty' | translate }}</p>
        }
      </div>
    } @else if (!store.loading()) {
      <p class="hint">{{ 'WMSENT.UI.common.noWarehouse' | translate }}</p>
    }

    <nz-drawer
      [nzVisible]="inspected() !== null"
      [nzTitle]="inspected()?.full_path_code ?? inspected()?.code ?? ''"
      nzPlacement="right"
      [nzWidth]="420"
      (nzOnClose)="inspected.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (inspected(); as bin) {
          <dl class="form-grid">
            <div class="field">
              <dt class="hint">{{ 'WMSENT.UI.map.barcode' | translate }}</dt>
              <dd class="mono">{{ bin.barcode }}</dd>
            </div>
            <div class="field">
              <dt class="hint">{{ 'WMSENT.UI.map.occupancy' | translate }}</dt>
              <dd>{{ bin.occupancy_pct ?? '-' }} %</dd>
            </div>
            <div class="field">
              <dt class="hint">{{ 'WMSENT.UI.map.weight' | translate }}</dt>
              <dd>{{ bin.weight_kg }} kg</dd>
            </div>
            <div class="field">
              <dt class="hint">{{ 'WMSENT.UI.map.volume' | translate }}</dt>
              <dd>{{ bin.volume_m3 }} m³</dd>
            </div>
            <div class="field">
              <dt class="hint">{{ 'WMSENT.UI.map.skus' | translate }}</dt>
              <dd>{{ bin.sku_count }}</dd>
            </div>
            <div class="field">
              <dt class="hint">{{ 'WMSENT.UI.map.units' | translate }}</dt>
              <dd>{{ bin.load_units }}</dd>
            </div>
            <div class="field">
              <dt class="hint">{{ 'WMSENT.UI.map.coordinates' | translate }}</dt>
              <dd class="mono">
                {{ bin.coord_x ?? '-' }} / {{ bin.coord_y ?? '-' }} / {{ bin.coord_z ?? '-' }}
              </dd>
            </div>
          </dl>
          <div style="margin: 12px 0; display: flex; gap: 8px">
            <a
              nz-button
              [routerLink]="['/wms/enterprise/load-units']"
              [queryParams]="{ bin: bin.id }"
            >
              {{ 'WMSENT.UI.map.showUnits' | translate }}
            </a>
            <a nz-button routerLink="/wms/enterprise/stock" [queryParams]="{ bin: bin.id }">
              {{ 'WMSENT.UI.map.showStock' | translate }}
            </a>
          </div>

          <h4 class="section-title">{{ 'WMSENT.UI.map.limits' | translate }}</h4>
          <div class="form-grid">
            <div class="field">
              <label for="we-bin-type">{{ 'WMSENT.UI.map.storageType' | translate }}</label>
              <nz-select id="we-bin-type" [(ngModel)]="binForm.storage_type">
                @for (type of storageTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="'WMSENT.V.storage_' + type | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="we-bin-abc">{{ 'WMSENT.UI.map.abc' | translate }}</label>
              <nz-select id="we-bin-abc" [(ngModel)]="binForm.abc_velocity_class" nzAllowClear>
                @for (cls of abcClasses; track cls) {
                  <nz-option [nzValue]="cls" [nzLabel]="cls"></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="we-bin-weight">{{ 'WMSENT.UI.map.maxWeight' | translate }}</label>
              <nz-input-number
                id="we-bin-weight"
                [(ngModel)]="binForm.max_weight_kg"
                [nzMin]="0"
              ></nz-input-number>
            </div>
            <div class="field">
              <label for="we-bin-volume">{{ 'WMSENT.UI.map.maxVolume' | translate }}</label>
              <nz-input-number
                id="we-bin-volume"
                [(ngModel)]="binForm.max_volume_cbm"
                [nzMin]="0"
              ></nz-input-number>
            </div>
            <div class="field">
              <label for="we-bin-units">{{ 'WMSENT.UI.map.maxUnits' | translate }}</label>
              <nz-input-number
                id="we-bin-units"
                [(ngModel)]="binForm.max_handling_units"
                [nzMin]="1"
                [nzPrecision]="0"
              ></nz-input-number>
            </div>
            <div class="field">
              <label for="we-bin-min">{{ 'WMSENT.UI.map.minTemp' | translate }}</label>
              <nz-input-number
                id="we-bin-min"
                [(ngModel)]="binForm.min_temp_c"
                [nzMin]="-80"
                [nzMax]="80"
              ></nz-input-number>
            </div>
            <div class="field">
              <label for="we-bin-max">{{ 'WMSENT.UI.map.maxTemp' | translate }}</label>
              <nz-input-number
                id="we-bin-max"
                [(ngModel)]="binForm.max_temp_c"
                [nzMin]="-80"
                [nzMax]="80"
              ></nz-input-number>
            </div>
            <label
              for="we-bin-hazmat"
              nzId="we-bin-hazmat"
              nz-checkbox
              [(ngModel)]="binForm.is_hazmat_allowed"
              >{{ 'WMSENT.UI.map.hazmat' | translate }}</label
            >
            <label
              for="we-bin-locked"
              nzId="we-bin-locked"
              nz-checkbox
              [(ngModel)]="binForm.is_locked"
              >{{ 'WMSENT.UI.map.locked' | translate }}</label
            >
            @if (binForm.is_locked) {
              <div class="field">
                <label for="we-bin-reason">{{ 'WMSENT.UI.map.blockReason' | translate }}</label>
                <input
                  id="we-bin-reason"
                  nz-input
                  [(ngModel)]="binForm.block_reason"
                  maxlength="255"
                />
              </div>
            }
          </div>
          <div style="margin-top: 16px">
            <button nz-button nzType="primary" (click)="saveBin(bin)">
              {{ 'WMSENT.UI.common.save' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="wizardOpen()"
      [nzTitle]="'WMSENT.UI.map.wizardTitle' | translate"
      [nzWidth]="720"
      [nzOkText]="
        step() === 2
          ? ('WMSENT.UI.map.wizardCreate' | translate)
          : ('WMSENT.UI.common.next' | translate)
      "
      [nzCancelText]="
        step() === 0
          ? ('WMSENT.UI.common.cancel' | translate)
          : ('WMSENT.UI.common.back' | translate)
      "
      [nzOkDisabled]="!stepValid()"
      [nzOkLoading]="creating()"
      (nzOnCancel)="back()"
      (nzOnOk)="next()"
    >
      <ng-container *nzModalContent>
        <nz-steps [nzCurrent]="step()" nzSize="small" style="margin-bottom: 16px">
          <nz-step [nzTitle]="'WMSENT.UI.map.stepZone' | translate"></nz-step>
          <nz-step [nzTitle]="'WMSENT.UI.map.stepLimits' | translate"></nz-step>
          <nz-step [nzTitle]="'WMSENT.UI.map.stepReview' | translate"></nz-step>
        </nz-steps>

        @switch (step()) {
          @case (0) {
            <div class="form-grid">
              <div class="field">
                <label for="we-gen-zone">{{ 'WMSENT.UI.map.zoneCode' | translate }}</label>
                <input id="we-gen-zone" nz-input [(ngModel)]="bulk.zone_code" maxlength="50" />
              </div>
              <div class="field">
                <label for="we-gen-name">{{ 'WMSENT.UI.map.zoneName' | translate }}</label>
                <input id="we-gen-name" nz-input [(ngModel)]="bulk.zone_name" maxlength="100" />
              </div>
              <div class="field">
                <label for="we-gen-type">{{ 'WMSENT.UI.map.zoneType' | translate }}</label>
                <nz-select id="we-gen-type" [(ngModel)]="bulk.zone_type">
                  @for (type of zoneTypes; track type) {
                    <nz-option
                      [nzValue]="type"
                      [nzLabel]="'WMSENT.V.zone_' + type | translate"
                    ></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field">
                <label for="we-gen-aisles">{{ 'WMSENT.UI.map.aisles' | translate }}</label>
                <nz-input-number
                  id="we-gen-aisles"
                  [(ngModel)]="bulk.aisles"
                  [nzMin]="1"
                  [nzPrecision]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-racks">{{ 'WMSENT.UI.map.racks' | translate }}</label>
                <nz-input-number
                  id="we-gen-racks"
                  [(ngModel)]="bulk.racks"
                  [nzMin]="1"
                  [nzPrecision]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-shelves">{{ 'WMSENT.UI.map.shelves' | translate }}</label>
                <nz-input-number
                  id="we-gen-shelves"
                  [(ngModel)]="bulk.shelves"
                  [nzMin]="1"
                  [nzPrecision]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-bins">{{ 'WMSENT.UI.map.binsPerShelf' | translate }}</label>
                <nz-input-number
                  id="we-gen-bins"
                  [(ngModel)]="bulk.bins"
                  [nzMin]="1"
                  [nzPrecision]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-spacing">{{ 'WMSENT.UI.map.spacing' | translate }}</label>
                <nz-input-number
                  id="we-gen-spacing"
                  [(ngModel)]="bulk.spacing"
                  [nzMin]="0.1"
                ></nz-input-number>
              </div>
            </div>
          }
          @case (1) {
            <div class="form-grid">
              <div class="field">
                <label for="we-gen-storage">{{ 'WMSENT.UI.map.storageType' | translate }}</label>
                <nz-select id="we-gen-storage" [(ngModel)]="bulk.storage_type">
                  @for (type of storageTypes; track type) {
                    <nz-option
                      [nzValue]="type"
                      [nzLabel]="'WMSENT.V.storage_' + type | translate"
                    ></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field">
                <label for="we-gen-abc">{{ 'WMSENT.UI.map.abc' | translate }}</label>
                <nz-select id="we-gen-abc" [(ngModel)]="bulk.abc_velocity_class" nzAllowClear>
                  @for (cls of abcClasses; track cls) {
                    <nz-option [nzValue]="cls" [nzLabel]="cls"></nz-option>
                  }
                </nz-select>
              </div>
              <div class="field">
                <label for="we-gen-weight">{{ 'WMSENT.UI.map.maxWeight' | translate }}</label>
                <nz-input-number
                  id="we-gen-weight"
                  [(ngModel)]="bulk.max_weight_kg"
                  [nzMin]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-volume">{{ 'WMSENT.UI.map.maxVolume' | translate }}</label>
                <nz-input-number
                  id="we-gen-volume"
                  [(ngModel)]="bulk.max_volume_cbm"
                  [nzMin]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-length">{{ 'WMSENT.UI.map.length' | translate }}</label>
                <nz-input-number
                  id="we-gen-length"
                  [(ngModel)]="bulk.length_cm"
                  [nzMin]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-width">{{ 'WMSENT.UI.map.width' | translate }}</label>
                <nz-input-number
                  id="we-gen-width"
                  [(ngModel)]="bulk.width_cm"
                  [nzMin]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-height">{{ 'WMSENT.UI.map.height' | translate }}</label>
                <nz-input-number
                  id="we-gen-height"
                  [(ngModel)]="bulk.height_cm"
                  [nzMin]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-units">{{ 'WMSENT.UI.map.maxUnits' | translate }}</label>
                <nz-input-number
                  id="we-gen-units"
                  [(ngModel)]="bulk.max_handling_units"
                  [nzMin]="1"
                  [nzPrecision]="0"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-min">{{ 'WMSENT.UI.map.minTemp' | translate }}</label>
                <nz-input-number
                  id="we-gen-min"
                  [(ngModel)]="bulk.min_temp_c"
                  [nzMin]="-80"
                  [nzMax]="80"
                ></nz-input-number>
              </div>
              <div class="field">
                <label for="we-gen-max">{{ 'WMSENT.UI.map.maxTemp' | translate }}</label>
                <nz-input-number
                  id="we-gen-max"
                  [(ngModel)]="bulk.max_temp_c"
                  [nzMin]="-80"
                  [nzMax]="80"
                ></nz-input-number>
              </div>
              <label
                for="we-gen-hazmat"
                nzId="we-gen-hazmat"
                nz-checkbox
                [(ngModel)]="bulk.is_hazmat_allowed"
                >{{ 'WMSENT.UI.map.hazmat' | translate }}</label
              >
            </div>
          }
          @default {
            <p>
              {{ 'WMSENT.UI.map.reviewText' | translate: { total: total(), zone: bulk.zone_code } }}
            </p>
            @if (total() > maxBins) {
              <p class="hint" role="alert">
                {{ 'WMSENT.UI.map.tooMany' | translate: { max: maxBins } }}
              </p>
            }
            <p class="mono">
              {{ bulk.zone_code }}-A01-R01-S01-B01 … {{ bulk.zone_code }}-A{{
                pad(bulk.aisles)
              }}-R{{ pad(bulk.racks) }}-S{{ pad(bulk.shelves) }}-B{{ pad(bulk.bins) }}
            </p>
          }
        }
      </ng-container>
    </nz-modal>
  `,
})
export class WarehouseMapComponent implements OnInit {
  protected readonly store = inject(WeMapStore);
  protected readonly lookups = inject(WeLookupStore);

  protected readonly metrics = WE_MAP_METRICS;
  protected readonly storageTypes = WE_STORAGE_TYPES;
  protected readonly zoneTypes = WE_ZONE_TYPES;
  protected readonly abcClasses = ['A', 'B', 'C'] as const;
  protected readonly maxBins = WE_MAX_BULK_BINS;

  protected readonly inspected = signal<WeMapBin | null>(null);
  protected binForm: BinForm = this.formOf(null);

  protected readonly wizardOpen = signal(false);
  protected readonly step = signal(0);
  protected readonly creating = signal(false);
  protected bulk: BulkForm = blankBulk();

  protected readonly legend = computed(() => legendOf(this.store.metric()));

  ngOnInit(): void {
    void this.lookups.load().then(() => {
      const first = this.lookups.warehouses()[0];
      if (this.store.warehouseId() === null && first !== undefined) {
        void this.store.select(first.id);
      }
    });
  }

  protected selectWarehouse(id: string): void {
    void this.store.select(id);
  }

  protected setMetric(metric: WeMapMetric): void {
    void this.store.setMetric(metric);
  }

  protected refresh(): void {
    void this.store.refresh();
  }

  protected dismiss(): void {
    // The store keeps the last feedback until the next action; the alert only hides.
  }

  protected tileClass(bin: WeMapBin): string {
    return `we-bin ${bucketClass(bin.bucket)}${this.inspected()?.id === bin.id ? ' is-selected' : ''}`;
  }

  protected swatchClass(bucket: string): string {
    return `we-swatch ${bucketClass(bucket)}`;
  }

  protected icon(bucket: string): string {
    return bucketIcon(this.store.metric(), bucket);
  }

  protected summary(bin: WeMapBin): string {
    return binSummary(bin);
  }

  protected pad(value: number): string {
    return String(value).padStart(2, '0');
  }

  protected total(): number {
    return bulkTotal(this.bulk);
  }

  protected inspect(bin: WeMapBin): void {
    this.inspected.set(bin);
    this.binForm = this.formOf(bin);
  }

  protected async saveBin(bin: WeMapBin): Promise<void> {
    const form = this.binForm;
    const patch: WeBinPatch = {
      storage_type: form.storage_type,
      max_weight_kg: toNumber(form.max_weight_kg),
      max_volume_cbm: toNumber(form.max_volume_cbm),
      max_handling_units: toNumber(form.max_handling_units),
      min_temp_c: toNumber(form.min_temp_c),
      max_temp_c: toNumber(form.max_temp_c),
      is_hazmat_allowed: form.is_hazmat_allowed,
      abc_velocity_class: form.abc_velocity_class,
      is_locked: form.is_locked,
      block_reason: form.is_locked ? form.block_reason || null : null,
    };
    if (await this.store.patchBin(bin.id, patch)) {
      this.inspected.set(null);
    }
  }

  protected openWizard(): void {
    this.bulk = blankBulk();
    this.step.set(0);
    this.wizardOpen.set(true);
  }

  protected stepValid(): boolean {
    switch (this.step()) {
      case 0:
        return (
          this.bulk.zone_code.trim() !== '' && this.total() > 0 && this.total() <= WE_MAX_BULK_BINS
        );
      case 1:
        return (
          this.bulk.min_temp_c === null ||
          this.bulk.max_temp_c === null ||
          this.bulk.max_temp_c >= this.bulk.min_temp_c
        );
      default:
        return this.total() <= WE_MAX_BULK_BINS && !this.creating();
    }
  }

  protected back(): void {
    if (this.step() === 0) {
      this.wizardOpen.set(false);
    } else {
      this.step.update((value) => value - 1);
    }
  }

  protected async next(): Promise<void> {
    if (this.step() < 2) {
      this.step.update((value) => value + 1);
      return;
    }
    this.creating.set(true);
    const form = this.bulk;
    const request: WeBulkRequest = {
      zone_code: form.zone_code.trim(),
      zone_name: form.zone_name.trim() || null,
      zone_type: form.zone_type,
      aisles: form.aisles,
      racks: form.racks,
      shelves: form.shelves,
      bins: form.bins,
      max_weight_kg: toNumber(form.max_weight_kg),
      max_volume_cbm: toNumber(form.max_volume_cbm),
      length_cm: toNumber(form.length_cm),
      width_cm: toNumber(form.width_cm),
      height_cm: toNumber(form.height_cm),
      spacing: toNumber(form.spacing),
      storage_type: form.storage_type,
      min_temp_c: toNumber(form.min_temp_c),
      max_temp_c: toNumber(form.max_temp_c),
      is_hazmat_allowed: form.is_hazmat_allowed,
      abc_velocity_class: form.abc_velocity_class,
      max_handling_units: toNumber(form.max_handling_units),
    };
    const created = await this.store.generate(request);
    this.creating.set(false);
    if (created) {
      this.wizardOpen.set(false);
    }
  }

  private formOf(bin: WeMapBin | null): BinForm {
    return {
      storage_type: bin?.storage_type ?? 'pallet_rack',
      max_weight_kg: bin?.max_weight_kg ?? null,
      max_volume_cbm: bin?.max_volume_cbm ?? null,
      max_handling_units: bin?.max_handling_units ?? null,
      min_temp_c: bin?.min_temp_c ?? null,
      max_temp_c: bin?.max_temp_c ?? null,
      is_hazmat_allowed: bin?.is_hazmat_allowed ?? false,
      abc_velocity_class: (bin?.abc_velocity_class as 'A' | 'B' | 'C' | null) ?? null,
      is_locked: bin?.is_locked ?? false,
      block_reason: bin?.block_reason ?? '',
    };
  }
}
