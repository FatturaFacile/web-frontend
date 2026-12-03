import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  IaCostCenter,
  IaCostCenterCategory,
  IaDriver,
  IaCostCenterPayload,
  IaMatrixCell,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { IaPeriodBarComponent } from './ia-period-bar.component';
import { IndustrialAccountingStore } from './industrial-accounting.store';
import { IA_MODULE } from './industrial-accounting.util';

const CATEGORIES: IaCostCenterCategory[] = [
  'ProductionDirect',
  'AuxiliaryService',
  'StructureOverhead',
];

const EMPTY_FORM: IaCostCenterPayload = {
  code: '',
  name: '',
  category: 'ProductionDirect',
  allocation_order: 0,
  capacity_normal_hours: 0,
  capacity_practical_hours: 0,
  fixed_cost_pool: 0,
  variable_cost_pool: 0,
  kalkulatorische_depreciation_delta: 0,
  kalkulatorische_interest_rate: 0,
  invested_capital_base: 0,
  standard_hourly_rate: 0,
  is_active: true,
};

/** Cost center tree with capacity, pools, standard rates and the Swiss imputed-cost parameters; driver catalogue and driver matrix editor. */
@Component({
  selector: 'app-ia-cost-centers',
  imports: [
    DecimalPipe,
    FormsModule,
    IaPeriodBarComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'ica.cc.title' | translate"
      [subtitle]="'ica.cc.subtitle' | translate"
    />

    @if (store.error(); as error) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="errorText(error)" data-testid="ia-error" />
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'ica.cc.tab.centers' | translate">
        <div class="ia-toolbar">
          @if (canWrite) {
            <button nz-button nzType="primary" (click)="openForm(null)" data-testid="ia-cc-add">
              {{ 'ica.action.add' | translate }}
            </button>
          }
        </div>
        <nz-table
          #table
          [nzData]="store.centerTree()"
          [nzShowPagination]="false"
          nzSize="small"
          [nzScroll]="{ x: '1400px' }"
        >
          <thead>
            <tr>
              <th nzLeft>{{ 'ica.cc.field.code' | translate }}</th>
              <th>{{ 'ica.cc.field.name' | translate }}</th>
              <th>{{ 'ica.cc.field.category' | translate }}</th>
              <th class="num">{{ 'ica.cc.field.order' | translate }}</th>
              <th class="num">{{ 'ica.cc.field.normalHours' | translate }}</th>
              <th class="num">{{ 'ica.cc.field.fixedPool' | translate }}</th>
              <th class="num">{{ 'ica.cc.field.variablePool' | translate }}</th>
              <th class="num">{{ 'ica.cc.field.standardRate' | translate }}</th>
              <th class="num">{{ 'ica.cc.field.interestRate' | translate }}</th>
              <th>{{ 'ica.cc.field.active' | translate }}</th>
              <th nzRight></th>
            </tr>
          </thead>
          <tbody>
            @for (node of table.data; track node.center.id) {
              <tr data-testid="ia-cc-row">
                <td nzLeft [style.padding-left.px]="16 + node.depth * 20">
                  {{ node.center.code }}
                </td>
                <td>{{ node.center.name }}</td>
                <td>
                  <nz-tag>{{ 'ica.category.' + node.center.category | translate }}</nz-tag>
                </td>
                <td class="num">{{ node.center.allocation_order }}</td>
                <td class="num">{{ node.center.capacity_normal_hours | number: '1.0-2' }}</td>
                <td class="num">{{ node.center.fixed_cost_pool | number: '1.2-2' }}</td>
                <td class="num">{{ node.center.variable_cost_pool | number: '1.2-2' }}</td>
                <td class="num">{{ node.center.standard_hourly_rate | number: '1.2-4' }}</td>
                <td class="num">
                  {{ node.center.kalkulatorische_interest_rate * 100 | number: '1.0-2' }} %
                </td>
                <td>
                  <nz-tag [nzColor]="node.center.is_active ? 'green' : 'default'">
                    {{ (node.center.is_active ? 'ica.common.yes' : 'ica.common.no') | translate }}
                  </nz-tag>
                </td>
                <td nzRight>
                  @if (canWrite) {
                    <button nz-button nzSize="small" (click)="openForm(node.center)">
                      {{ 'ica.action.edit' | translate }}
                    </button>
                    <button nz-button nzSize="small" nzDanger (click)="remove(node.center)">
                      {{ 'ica.action.delete' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'ica.cc.tab.drivers' | translate">
        <nz-table [nzData]="store.drivers()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'ica.driver.code' | translate }}</th>
              <th>{{ 'ica.driver.name' | translate }}</th>
              <th>{{ 'ica.driver.unit' | translate }}</th>
              <th>{{ 'ica.driver.source' | translate }}</th>
              <th>{{ 'ica.driver.type' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (driver of store.drivers(); track driver.id) {
              <tr>
                <td>{{ driver.code }}</td>
                <td>{{ driverLabel(driver) }}</td>
                <td>{{ driver.unit_of_measure }}</td>
                <td>{{ 'ica.source.' + driver.source_module | translate }}</td>
                <td>{{ 'ica.driverType.' + driver.driver_type | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'ica.cc.tab.matrix' | translate">
        <app-ia-period-bar (changed)="reloadMatrix()">
          @if (canWrite) {
            <button nz-button (click)="sync()" [nzLoading]="store.loading()" data-testid="ia-sync">
              {{ 'ica.matrix.sync' | translate }}
            </button>
            <button nz-button (click)="addCell()" data-testid="ia-cell-add">
              {{ 'ica.matrix.addCell' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              (click)="saveCells()"
              [nzLoading]="store.loading()"
              data-testid="ia-cells-save"
            >
              {{ 'ica.action.save' | translate }}
            </button>
          }
        </app-ia-period-bar>
        <nz-table [nzData]="cells()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'ica.matrix.source' | translate }}</th>
              <th>{{ 'ica.matrix.target' | translate }}</th>
              <th>{{ 'ica.matrix.driver' | translate }}</th>
              <th class="num">{{ 'ica.matrix.quantity' | translate }}</th>
              <th class="num">{{ 'ica.matrix.percentage' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (cell of cells(); track $index) {
              <tr data-testid="ia-cell-row">
                <td>
                  <nz-select
                    [(ngModel)]="cell.source_cost_center_id"
                    class="ia-wide"
                    [nzDisabled]="!canWrite"
                  >
                    @for (c of store.serviceCenters(); track c.id) {
                      <nz-option [nzValue]="c.id" [nzLabel]="c.code + ' · ' + c.name" />
                    }
                  </nz-select>
                </td>
                <td>
                  <nz-select
                    [(ngModel)]="cell.target_cost_center_id"
                    class="ia-wide"
                    [nzDisabled]="!canWrite"
                  >
                    @for (c of store.centers(); track c.id) {
                      <nz-option [nzValue]="c.id" [nzLabel]="c.code + ' · ' + c.name" />
                    }
                  </nz-select>
                </td>
                <td>
                  <nz-select
                    [(ngModel)]="cell.driver_id"
                    class="ia-wide"
                    nzAllowClear
                    [nzDisabled]="!canWrite"
                  >
                    @for (d of store.drivers(); track d.id) {
                      <nz-option [nzValue]="d.id" [nzLabel]="driverLabel(d)" />
                    }
                  </nz-select>
                </td>
                <td class="num">
                  <nz-input-number
                    [(ngModel)]="cell.driver_quantity"
                    [nzMin]="0"
                    [nzDisabled]="!canWrite"
                  />
                </td>
                <td class="num">
                  <nz-input-number
                    [(ngModel)]="cell.allocation_percentage"
                    [nzMin]="0"
                    [nzMax]="100"
                    [nzDisabled]="!canWrite"
                  />
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      [nzVisible]="formOpen()"
      [nzWidth]="520"
      [nzTitle]="'ica.cc.form.title' | translate"
      (nzOnClose)="formOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <div class="ia-form">
          <label
            >{{ 'ica.cc.field.code' | translate
            }}<input nz-input [(ngModel)]="form.code" data-testid="ia-f-code"
          /></label>
          <label
            >{{ 'ica.cc.field.name' | translate
            }}<input nz-input [(ngModel)]="form.name" data-testid="ia-f-name"
          /></label>
          <label>
            {{ 'ica.cc.field.category' | translate }}
            <nz-select [(ngModel)]="form.category">
              @for (category of categories; track category) {
                <nz-option
                  [nzValue]="category"
                  [nzLabel]="'ica.category.' + category | translate"
                />
              }
            </nz-select>
          </label>
          <label>
            {{ 'ica.cc.field.parent' | translate }}
            <nz-select [(ngModel)]="form.parent_id" nzAllowClear>
              @for (c of store.centers(); track c.id) {
                <nz-option [nzValue]="c.id" [nzLabel]="c.code + ' · ' + c.name" />
              }
            </nz-select>
          </label>
          <label
            >{{ 'ica.cc.field.order' | translate
            }}<nz-input-number [(ngModel)]="form.allocation_order" [nzMin]="0"
          /></label>
          <label
            >{{ 'ica.cc.field.normalHours' | translate
            }}<nz-input-number [(ngModel)]="form.capacity_normal_hours" [nzMin]="0"
          /></label>
          <label
            >{{ 'ica.cc.field.practicalHours' | translate
            }}<nz-input-number [(ngModel)]="form.capacity_practical_hours" [nzMin]="0"
          /></label>
          <label
            >{{ 'ica.cc.field.fixedPool' | translate
            }}<nz-input-number [(ngModel)]="form.fixed_cost_pool" [nzMin]="0"
          /></label>
          <label
            >{{ 'ica.cc.field.variablePool' | translate
            }}<nz-input-number [(ngModel)]="form.variable_cost_pool" [nzMin]="0"
          /></label>
          <label
            >{{ 'ica.cc.field.standardRate' | translate
            }}<nz-input-number [(ngModel)]="form.standard_hourly_rate" [nzMin]="0"
          /></label>
          <label>
            {{ 'ica.cc.field.depreciationDelta' | translate }}
            <nz-input-number [(ngModel)]="form.kalkulatorische_depreciation_delta" />
          </label>
          <label>
            {{ 'ica.cc.field.interestRate' | translate }}
            <nz-input-number
              [(ngModel)]="form.kalkulatorische_interest_rate"
              [nzMin]="0"
              [nzMax]="1"
              [nzStep]="0.005"
            />
          </label>
          <label
            >{{ 'ica.cc.field.investedCapital' | translate
            }}<nz-input-number [(ngModel)]="form.invested_capital_base" [nzMin]="0"
          /></label>
          <label
            >{{ 'ica.cc.field.glPrefix' | translate
            }}<input nz-input [(ngModel)]="form.gl_account_prefix"
          /></label>
          <label
            >{{ 'ica.cc.field.active' | translate }}<nz-switch [(ngModel)]="form.is_active"
          /></label>
          <button
            nz-button
            nzType="primary"
            (click)="submit()"
            [nzLoading]="store.loading()"
            data-testid="ia-f-save"
          >
            {{ 'ica.action.save' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: [
    '.ia-toolbar{display:flex;gap:12px;margin-bottom:16px}.num{text-align:right}.ia-wide{min-width:200px}.ia-form{display:flex;flex-direction:column;gap:12px}.ia-form label{display:flex;flex-direction:column;gap:4px}',
  ],
})
export class IaCostCentersComponent implements OnInit {
  protected readonly store = inject(IndustrialAccountingStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);

  protected readonly canWrite = inject(PermissionsService).canWrite(IA_MODULE);
  protected readonly categories = CATEGORIES;
  protected readonly formOpen = signal(false);
  protected readonly cells = signal<IaMatrixCell[]>([]);
  protected readonly editingId = signal<string | null>(null);
  protected form: IaCostCenterPayload = { ...EMPTY_FORM };

  protected readonly hasCenters = computed(() => this.store.centers().length > 0);

  async ngOnInit(): Promise<void> {
    await Promise.all([this.store.loadCenters(), this.store.loadDrivers()]);
    await this.reloadMatrix();
  }

  protected driverLabel(driver: IaDriver): string {
    return driver.is_global ? this.i18n.translate(`ica.driverName.${driver.code}`) : driver.name;
  }

  protected errorText(error: string): string {
    return error.startsWith('ica.') ? this.i18n.translate(error) : error;
  }

  protected openForm(center: IaCostCenter | null): void {
    this.editingId.set(center?.id ?? null);
    this.form = center === null ? { ...EMPTY_FORM } : { ...center };
    this.formOpen.set(true);
  }

  protected async submit(): Promise<void> {
    const { id: _id, ...payload } = this.form as IaCostCenterPayload & { id?: string };

    if (await this.store.saveCenter(payload, this.editingId() ?? undefined)) {
      this.formOpen.set(false);
      this.message.success(this.i18n.translate('ica.message.saved'));
    }
  }

  protected async remove(center: IaCostCenter): Promise<void> {
    if (await this.store.deleteCenter(center.id)) {
      this.message.success(this.i18n.translate('ica.message.deleted'));
    }
  }

  protected async reloadMatrix(): Promise<void> {
    await this.store.loadMatrixCells();
    this.cells.set(this.store.matrixCells().map((cell) => ({ ...cell })));
  }

  protected addCell(): void {
    this.cells.update((cells) => [
      ...cells,
      {
        source_cost_center_id: '',
        target_cost_center_id: '',
        driver_id: null,
        driver_quantity: 0,
        allocation_percentage: null,
        is_override: true,
      },
    ]);
  }

  protected async saveCells(): Promise<void> {
    const valid = this.cells().filter(
      (c) => c.source_cost_center_id !== '' && c.target_cost_center_id !== '',
    );

    if (await this.store.saveMatrixCells(valid)) {
      this.cells.set(this.store.matrixCells().map((cell) => ({ ...cell })));
      this.message.success(this.i18n.translate('ica.message.saved'));
    }
  }

  protected async sync(): Promise<void> {
    const count = await this.store.syncDrivers();

    if (count !== null) {
      this.message.success(this.i18n.translate('ica.matrix.synced', { count }));
    }
  }
}
