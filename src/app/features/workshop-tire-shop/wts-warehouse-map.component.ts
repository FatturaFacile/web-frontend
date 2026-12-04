import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { WTS_SEASONS, WtsMapBin, WtsSeason } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsWarehouseMapStore } from './workshop-tire-shop.stores';
import {
  binState,
  binUtilisation,
  depositColor,
  shelvesOf,
  T,
  WtsBinState,
} from './workshop-tire-shop.util';
import { WtsContactSelectComponent } from './wts-contact-select.component';

/**
 * Visual map of the tire warehouse: zones, aisles, racks and shelves with the occupancy of every bin (free, partly occupied, full, locked).
 * The filters (plate, deposit code or customer, season, customer) highlight the bins that hold a matching set and dim the others.
 */
@Component({
  selector: 'app-wts-warehouse-map',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsContactSelectComponent,
  ],
  providers: [WtsWarehouseMapStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_WAREHOUSE_MAP' | translate"></app-page-header>

    <nz-card class="section">
      <div class="toolbar">
        <label class="field grow">
          <span>{{ T + '.map.filterSearch' | translate }}</span>
          <input
            nz-input
            data-test="map-search"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            (keyup.enter)="apply()"
          />
        </label>
        <label class="field">
          <span>{{ T + '.map.filterSeason' | translate }}</span>
          <nz-select
            nzAllowClear
            class="wts-select"
            data-test="map-season"
            [ngModel]="season()"
            (ngModelChange)="season.set($event ?? null); apply()"
          >
            @for (item of seasons; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="T + '.enum.SEASON_TYPE.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <div class="field">
          <span>{{ T + '.map.filterCustomer' | translate }}</span>
          <app-wts-contact-select
            inputId="wts-map-customer"
            [value]="customer()"
            (valueChange)="customer.set($event); apply()"
          ></app-wts-contact-select>
        </div>
        <button nz-button nzType="primary" type="button" data-test="map-apply" (click)="apply()">
          {{ T + '.btn.search' | translate }}
        </button>
        <button nz-button type="button" (click)="store.load()">
          {{ T + '.btn.refresh' | translate }}
        </button>
      </div>

      @if (store.map(); as map) {
        <div class="kpi-grid">
          <nz-statistic
            [nzTitle]="T + '.map.capacity' | translate"
            [nzValue]="map.totals.capacity_sets"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="T + '.map.occupied' | translate"
            [nzValue]="map.totals.occupied_sets"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="T + '.map.free' | translate"
            [nzValue]="map.totals.free_sets"
          ></nz-statistic>
          <div>
            <div class="hint">{{ T + '.map.utilisation' | translate }}</div>
            <nz-progress
              [nzPercent]="map.totals.utilisation_pct"
              nzSize="small"
              data-test="utilisation"
            ></nz-progress>
          </div>
        </div>
        @if (filtered()) {
          <p class="hint" data-test="map-matches">
            {{ T + '.map.matches' | translate: { count: map.matched_deposit_ids.length } }}
          </p>
        }
      }
      <div class="map-legend" data-test="map-legend">
        @for (state of states; track state) {
          <span class="legend-item"
            ><i class="bin-swatch" [attr.data-state]="state"></i
            >{{ T + '.map.' + state | translate }}</span
          >
        }
      </div>
    </nz-card>

    <nz-spin [nzSpinning]="store.loading()">
      @for (zone of store.map()?.zones ?? []; track zone.code) {
        <nz-card
          class="section"
          [nzTitle]="T + '.map.zone' | translate"
          [attr.data-zone]="zone.code"
        >
          <div class="zone-title">{{ zone.code }}</div>
          @for (aisle of zone.aisles; track aisle.code) {
            <div class="aisle">
              <div class="aisle-title">{{ T + '.map.aisle' | translate }} {{ aisle.code }}</div>
              <div class="racks">
                @for (rack of aisle.racks; track rack.code) {
                  <div class="rack">
                    <div class="rack-title">{{ T + '.map.rack' | translate }} {{ rack.code }}</div>
                    @for (shelf of shelves(rack); track shelf.code) {
                      <div class="shelf">
                        <span class="shelf-title"
                          >{{ T + '.map.shelf' | translate }} {{ shelf.code }}</span
                        >
                        @for (bin of shelf.bins; track bin.id) {
                          <button
                            type="button"
                            class="bin"
                            [attr.data-state]="state(bin)"
                            [attr.data-bin]="bin.code"
                            [class.match]="filtered() && bin.matches"
                            [class.dim]="filtered() && !bin.matches"
                            [class.selected]="selected()?.id === bin.id"
                            [attr.aria-label]="bin.barcode ?? bin.code"
                            (click)="selected.set(bin)"
                          >
                            <span class="bin-code">{{ bin.code }}</span>
                            <span class="bin-load">{{ bin.occupied }}/{{ bin.capacity_sets }}</span>
                          </button>
                        }
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
          }
        </nz-card>
      }

      @if (selected(); as bin) {
        <nz-card class="section" data-test="bin-detail" [nzTitle]="T + '.map.bin' | translate">
          <p>
            <strong>{{ bin.barcode ?? bin.code }}</strong>
            · {{ T + '.map.' + state(bin) | translate }} · {{ T + '.map.capacity' | translate }}:
            {{ bin.capacity_sets }} · {{ T + '.map.occupied' | translate }}: {{ bin.occupied }} ({{
              utilisation(bin)
            }}%)
          </p>
          @for (deposit of bin.deposits; track deposit.id) {
            <div class="deposit-line" [attr.data-test]="'bin-deposit-' + deposit.deposit_code">
              <strong>{{ deposit.deposit_code }}</strong>
              <span>{{ deposit.license_plate }}</span>
              <span>{{ deposit.customer_name }}</span>
              <span
                >{{ T + '.enum.SEASON_TYPE.' + deposit.season_type | translate }} ·
                {{ deposit.tire_size }}</span
              >
              <nz-tag [nzColor]="statusColor(deposit.status)">{{
                T + '.enum.DEPOSIT_STATUS.' + deposit.status | translate
              }}</nz-tag>
            </div>
          }
        </nz-card>
      }

      @if ((store.map()?.unassigned_deposits ?? []).length > 0) {
        <nz-card
          class="section"
          data-test="unassigned"
          [nzTitle]="T + '.map.unassigned' | translate"
        >
          @for (deposit of store.map()?.unassigned_deposits ?? []; track deposit.id) {
            <div class="deposit-line">
              <strong>{{ deposit.deposit_code }}</strong>
              <span>{{ deposit.license_plate }}</span>
              <span>{{ deposit.customer_name }}</span>
              <span
                >{{ T + '.enum.SEASON_TYPE.' + deposit.season_type | translate }} ·
                {{ deposit.tire_size }}</span
              >
            </div>
          }
        </nz-card>
      }
    </nz-spin>
  `,
})
export class WtsWarehouseMapComponent implements OnInit {
  protected readonly store = inject(WtsWarehouseMapStore);

  protected readonly T = T;
  protected readonly seasons = WTS_SEASONS;
  protected readonly states: WtsBinState[] = ['free', 'partial', 'full', 'locked'];
  protected readonly shelves = shelvesOf;
  protected readonly statusColor = depositColor;

  protected readonly search = signal('');
  protected readonly season = signal<WtsSeason | null>(null);
  protected readonly customer = signal<string | null>(null);
  protected readonly selected = signal<WtsMapBin | null>(null);

  protected readonly filtered = computed(() => {
    const filters = this.store.filters();
    return !!(filters.q || filters.season_type || filters.customer_id);
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected state(bin: WtsMapBin): WtsBinState {
    return binState(bin);
  }

  protected utilisation(bin: WtsMapBin): number {
    return binUtilisation(bin);
  }

  protected async apply(): Promise<void> {
    this.selected.set(null);
    await this.store.load({
      q: this.search().trim() || undefined,
      season_type: this.season() ?? undefined,
      customer_id: this.customer() ?? undefined,
    });
  }
}
