import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  IaAbcItem,
  IaActivityPool,
  IaActivityType,
  IaMarginGroupBy,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { IaPeriodBarComponent } from './ia-period-bar.component';
import { IndustrialAccountingStore } from './industrial-accounting.store';
import { IA_MODULE } from './industrial-accounting.util';

const ACTIVITY_TYPES: IaActivityType[] = [
  'MachineSetup',
  'QualityInspection',
  'PurchaseOrderProcessing',
  'PalletPicking',
  'EngineeringChange',
  'Custom',
];
const GROUPS: IaMarginGroupBy[] = ['product', 'family', 'customer'];

interface BatchRow {
  lot_number: string;
  product_family: string;
  quantity: number;
  selling_price: number;
  direct_material: number;
  direct_labor: number;
  direct_machine: number;
  consumption: Record<string, number>;
}

interface PoolForm {
  id: string | null;
  code: string;
  name: string;
  activity_type: IaActivityType;
  total_activity_cost: number;
  total_driver_volume: number;
}

function emptyBatch(): BatchRow {
  return {
    lot_number: '',
    product_family: '',
    quantity: 1,
    selling_price: 0,
    direct_material: 0,
    direct_labor: 0,
    direct_machine: 0,
    consumption: {},
  };
}

/** Activity pools with their rate per driver unit, batch costing (traditional against ABC) and the 1st / 2nd / 3rd level contribution margin statement. */
@Component({
  selector: 'app-ia-abc-costing',
  imports: [
    DecimalPipe,
    FormsModule,
    IaPeriodBarComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSegmentedModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'ica.abc.title' | translate"
      [subtitle]="'ica.abc.subtitle' | translate"
    />

    @if (store.error(); as error) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="errorText(error)" data-testid="ia-error" />
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'ica.abc.tab.pools' | translate">
        <nz-table
          [nzData]="store.pools()"
          [nzShowPagination]="false"
          nzSize="small"
          data-testid="ia-pools"
        >
          <thead>
            <tr>
              <th>{{ 'ica.abc.pool.code' | translate }}</th>
              <th>{{ 'ica.abc.pool.name' | translate }}</th>
              <th>{{ 'ica.abc.pool.type' | translate }}</th>
              <th class="num">{{ 'ica.abc.pool.cost' | translate }}</th>
              <th class="num">{{ 'ica.abc.pool.volume' | translate }}</th>
              <th class="num">{{ 'ica.abc.pool.rate' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (pool of store.pools(); track pool.id) {
              <tr data-testid="ia-pool-row">
                <td>{{ pool.code }}</td>
                <td>{{ pool.name }}</td>
                <td>{{ 'ica.activity.' + pool.activity_type | translate }}</td>
                <td class="num">{{ pool.total_activity_cost | number: '1.2-2' }}</td>
                <td class="num">{{ pool.total_driver_volume | number: '1.0-2' }}</td>
                <td class="num">{{ pool.calculated_rate_per_driver_unit | number: '1.2-4' }}</td>
                <td>
                  @if (canWrite) {
                    <button nz-button nzSize="small" (click)="editPool(pool)">
                      {{ 'ica.action.edit' | translate }}
                    </button>
                    <button nz-button nzSize="small" nzDanger (click)="store.deletePool(pool.id)">
                      {{ 'ica.action.delete' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        @if (canWrite) {
          <div class="ia-pool-form" data-testid="ia-pool-form">
            <input
              nz-input
              [(ngModel)]="pool.code"
              [placeholder]="'ica.abc.pool.code' | translate"
            />
            <input
              nz-input
              [(ngModel)]="pool.name"
              [placeholder]="'ica.abc.pool.name' | translate"
            />
            <nz-select [(ngModel)]="pool.activity_type">
              @for (type of activityTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'ica.activity.' + type | translate" />
              }
            </nz-select>
            <nz-input-number [(ngModel)]="pool.total_activity_cost" [nzMin]="0" />
            <nz-input-number [(ngModel)]="pool.total_driver_volume" [nzMin]="0" />
            <button nz-button nzType="primary" (click)="savePool()" data-testid="ia-pool-save">
              {{ 'ica.action.save' | translate }}
            </button>
          </div>
        }
      </nz-tab>

      <nz-tab [nzTitle]="'ica.abc.tab.costing' | translate">
        <app-ia-period-bar>
          <button nz-button (click)="addBatch()" data-testid="ia-batch-add">
            {{ 'ica.abc.addBatch' | translate }}
          </button>
          <button
            nz-button
            (click)="compute(false)"
            [nzLoading]="store.loading()"
            data-testid="ia-compute-sim"
          >
            {{ 'ica.abc.simulate' | translate }}
          </button>
          @if (canWrite) {
            <button
              nz-button
              nzType="primary"
              (click)="compute(true)"
              [nzLoading]="store.loading()"
              data-testid="ia-compute"
            >
              {{ 'ica.abc.compute' | translate }}
            </button>
          }
        </app-ia-period-bar>

        <nz-table
          [nzData]="batches()"
          [nzShowPagination]="false"
          nzSize="small"
          [nzScroll]="{ x: '1100px' }"
        >
          <thead>
            <tr>
              <th>{{ 'ica.abc.batch.lot' | translate }}</th>
              <th>{{ 'ica.abc.batch.family' | translate }}</th>
              <th class="num">{{ 'ica.abc.batch.quantity' | translate }}</th>
              <th class="num">{{ 'ica.abc.batch.price' | translate }}</th>
              <th class="num">{{ 'ica.abc.batch.material' | translate }}</th>
              <th class="num">{{ 'ica.abc.batch.labor' | translate }}</th>
              <th class="num">{{ 'ica.abc.batch.machine' | translate }}</th>
              @for (p of store.pools(); track p.id) {
                <th class="num">{{ p.code }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of batches(); track $index) {
              <tr data-testid="ia-batch-row">
                <td><input nz-input [(ngModel)]="row.lot_number" /></td>
                <td><input nz-input [(ngModel)]="row.product_family" /></td>
                <td><nz-input-number [(ngModel)]="row.quantity" [nzMin]="0.0001" /></td>
                <td><nz-input-number [(ngModel)]="row.selling_price" [nzMin]="0" /></td>
                <td><nz-input-number [(ngModel)]="row.direct_material" [nzMin]="0" /></td>
                <td><nz-input-number [(ngModel)]="row.direct_labor" [nzMin]="0" /></td>
                <td><nz-input-number [(ngModel)]="row.direct_machine" [nzMin]="0" /></td>
                @for (p of store.pools(); track p.id) {
                  <td><nz-input-number [(ngModel)]="row.consumption[p.code]" [nzMin]="0" /></td>
                }
              </tr>
            }
          </tbody>
        </nz-table>

        @if (store.abcResults().length > 0) {
          <nz-table
            [nzData]="store.abcResults()"
            [nzShowPagination]="false"
            nzSize="small"
            data-testid="ia-abc-results"
          >
            <thead>
              <tr>
                <th>{{ 'ica.abc.batch.lot' | translate }}</th>
                <th class="num">{{ 'ica.abc.res.traditionalUnit' | translate }}</th>
                <th class="num">{{ 'ica.abc.res.abcUnit' | translate }}</th>
                <th class="num">{{ 'ica.abc.res.fullUnit' | translate }}</th>
                <th class="num">{{ 'ica.abc.cm1' | translate }}</th>
                <th class="num">{{ 'ica.abc.cm2' | translate }}</th>
                <th class="num">{{ 'ica.abc.cm3' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (r of store.abcResults(); track r.calculation.id) {
                <tr data-testid="ia-abc-row">
                  <td>{{ r.calculation.lot_number }}</td>
                  <td class="num">{{ r.calculation.traditional_unit_cost | number: '1.2-4' }}</td>
                  <td class="num">{{ r.calculation.unit_industrial_cost | number: '1.2-4' }}</td>
                  <td class="num">{{ r.calculation.unit_full_cost | number: '1.2-4' }}</td>
                  <td class="num">{{ r.calculation.contribution_margin_1 | number: '1.2-2' }}</td>
                  <td class="num">{{ r.calculation.contribution_margin_2 | number: '1.2-2' }}</td>
                  <td class="num">{{ r.calculation.contribution_margin_3 | number: '1.2-2' }}</td>
                  <td>
                    @if (r.calculation.is_low_volume_margin_erosion) {
                      <nz-tag nzColor="red" data-testid="ia-erosion">{{
                        'ica.abc.erosion' | translate
                      }}</nz-tag>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </nz-tab>

      <nz-tab [nzTitle]="'ica.abc.tab.margins' | translate" (nzClick)="loadMargins()">
        <div class="ia-toolbar">
          <nz-segmented
            [nzOptions]="groupOptions()"
            [ngModel]="store.marginGroup()"
            (ngModelChange)="setGroup($event)"
            data-testid="ia-group"
          />
        </div>
        <nz-table
          [nzData]="store.margins()"
          [nzShowPagination]="false"
          nzSize="small"
          data-testid="ia-margins"
        >
          <thead>
            <tr>
              <th>{{ 'ica.abc.group.' + store.marginGroup() | translate }}</th>
              <th class="num">{{ 'ica.abc.margin.revenue' | translate }}</th>
              <th class="num">{{ 'ica.abc.cm1' | translate }}</th>
              <th class="num">{{ 'ica.abc.cm2' | translate }}</th>
              <th class="num">{{ 'ica.abc.cm3' | translate }}</th>
              <th class="num">{{ 'ica.abc.cm3pct' | translate }}</th>
              <th class="num">{{ 'ica.abc.margin.eroding' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (m of store.margins(); track m.group) {
              <tr>
                <td>{{ m.group ?? ('ica.common.none' | translate) }}</td>
                <td class="num">{{ m.revenue | number: '1.2-2' }}</td>
                <td class="num">{{ m.cm1 | number: '1.2-2' }}</td>
                <td class="num">{{ m.cm2 | number: '1.2-2' }}</td>
                <td class="num">{{ m.cm3 | number: '1.2-2' }}</td>
                <td class="num">{{ m.cm3_pct | number: '1.1-1' }} %</td>
                <td class="num">{{ m.eroding_batches }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>
  `,
  styles: [
    '.num{text-align:right}.ia-toolbar{margin-bottom:16px}.ia-pool-form{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.ia-pool-form input,.ia-pool-form nz-select{width:200px}',
  ],
})
export class IaAbcCostingComponent implements OnInit {
  protected readonly store = inject(IndustrialAccountingStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  protected readonly canWrite = inject(PermissionsService).canWrite(IA_MODULE);
  protected readonly activityTypes = ACTIVITY_TYPES;
  protected readonly batches = signal<BatchRow[]>([emptyBatch()]);
  protected pool: PoolForm = this.emptyPool();

  protected readonly groupOptions = computed(() =>
    GROUPS.map((value) => ({ value, label: this.i18n.translate(`ica.abc.group.${value}`) })),
  );

  async ngOnInit(): Promise<void> {
    await this.store.loadPools();
    await this.store.loadCalculations();
  }

  protected errorText(error: string): string {
    return error.startsWith('ica.') ? this.i18n.translate(error) : error;
  }

  private emptyPool(): PoolForm {
    return {
      id: null,
      code: '',
      name: '',
      activity_type: 'MachineSetup',
      total_activity_cost: 0,
      total_driver_volume: 0,
    };
  }

  protected editPool(pool: IaActivityPool): void {
    this.pool = {
      id: pool.id,
      code: pool.code,
      name: pool.name,
      activity_type: pool.activity_type,
      total_activity_cost: pool.total_activity_cost,
      total_driver_volume: pool.total_driver_volume,
    };
  }

  protected async savePool(): Promise<void> {
    const { id, ...payload } = this.pool;

    if (await this.store.savePool(payload, id ?? undefined)) {
      this.pool = this.emptyPool();
      this.message.success(this.i18n.translate('ica.message.saved'));
    }
  }

  protected addBatch(): void {
    this.batches.update((rows) => [...rows, emptyBatch()]);
  }

  protected async compute(persist: boolean): Promise<void> {
    const items: IaAbcItem[] = this.batches().map((row) => ({
      quantity: row.quantity,
      selling_price: row.selling_price,
      direct_material: row.direct_material,
      direct_labor: row.direct_labor,
      direct_machine: row.direct_machine,
      lot_number: row.lot_number === '' ? null : row.lot_number,
      product_family: row.product_family === '' ? null : row.product_family,
      consumption: Object.entries(row.consumption)
        .filter(([, volume]) => volume > 0)
        .map(([pool_code, driver_volume]) => ({ pool_code, driver_volume })),
    }));

    await this.store.computeAbc(items, persist);

    if (this.store.error() === null) {
      this.message.success(this.i18n.translate('ica.message.computed'));
    }
  }

  protected loadMargins(): Promise<void> {
    return this.store.loadMargins();
  }

  protected async setGroup(group: IaMarginGroupBy): Promise<void> {
    this.store.setMarginGroup(group);
    await this.store.loadMargins();
  }
}
