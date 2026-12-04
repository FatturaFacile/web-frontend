import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { catchError, debounceTime, of, switchMap } from 'rxjs';
import {
  EmployeeResource,
  FLEET_ACQUISITIONS,
  FLEET_JURISDICTIONS,
  FLEET_POWERTRAINS,
  FLEET_USAGES,
  FLEET_VEHICLE_TYPES,
  FLEET_FUEL_TYPES,
  FleetAcquisition,
  FleetCostAnalytics,
  FleetFiscalApiService,
  FleetFiscalAssignment,
  FleetFiscalPreview,
  FleetFiscalVehicle,
  FleetFiscalVehicleRequest,
  FleetFiscalVehicleStatus,
  FleetJurisdiction,
  FleetPowertrain,
  FleetUsage,
  HrApiService,
  TranslateService,
} from '@core';
import {
  IconActionDirective,
  ModalActionsDirective,
  PageHeaderComponent,
  TranslatePipe,
} from '@shared';
import {
  driverName,
  LEASE_CAP_COLORS,
  leaseDrivenPercent,
  leaseProgressStatus,
  POWERTRAIN_COLORS,
  previewRequestOf,
} from './fleet-fiscal.util';
import { apiErrorText, blankToNull, decimalOrNull, loadEmployees, todayIso } from './fleet.util';

/** Fleet registry (Mod 110): vehicles with powertrain, usage, driver and lease cap, the fiscal form with a live preview, and the cost per km. */
@Component({
  selector: 'app-fleet-registry',
  styleUrl: './fleet.scss',
  imports: [
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    IconActionDirective,
    ModalActionsDirective,
    PageHeaderComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    NzTooltipModule,
  ],
  template: `
    <app-page-header
      [title]="'FLEET_FISCAL.REGISTRY_TITLE' | translate"
      [subtitle]="'FLEET_FISCAL.REGISTRY_SUBTITLE' | translate"
    >
      <button nz-button nzType="primary" (click)="openDrawer()" appIconAction="create"></button>
    </app-page-header>

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'FLEET_FISCAL.TAB_VEHICLES' | translate">
        <div class="toolbar">
          <input
            nz-input
            style="width: 220px"
            [ngModel]="search()"
            (ngModelChange)="search.set($event); load()"
            [placeholder]="'FLEET_FISCAL.SEARCH' | translate"
          />
          <nz-select
            style="width: 170px"
            nzAllowClear
            [ngModel]="powertrain()"
            (ngModelChange)="powertrain.set($event); load()"
            [nzPlaceHolder]="'FLEET_FISCAL.POWERTRAIN' | translate"
          >
            @for (value of powertrains; track value) {
              <nz-option
                [nzValue]="value"
                [nzLabel]="'FLEET_FISCAL.POWERTRAIN_' + value.toUpperCase() | translate"
              ></nz-option>
            }
          </nz-select>
          <nz-select
            style="width: 240px"
            nzAllowClear
            [ngModel]="usage()"
            (ngModelChange)="usage.set($event); load()"
            [nzPlaceHolder]="'FLEET_FISCAL.USAGE' | translate"
          >
            @for (value of usages; track value) {
              <nz-option
                [nzValue]="value"
                [nzLabel]="'FLEET_FISCAL.USAGE_' + value.toUpperCase() | translate"
              ></nz-option>
            }
          </nz-select>
          <nz-select
            style="width: 140px"
            nzAllowClear
            [ngModel]="jurisdiction()"
            (ngModelChange)="jurisdiction.set($event); load()"
            [nzPlaceHolder]="'FLEET_FISCAL.JURISDICTION' | translate"
          >
            @for (value of jurisdictions; track value) {
              <nz-option
                [nzValue]="value"
                [nzLabel]="'FLEET_FISCAL.JURISDICTION_' + value | translate"
              ></nz-option>
            }
          </nz-select>
        </div>

        <nz-card class="main-card">
          <nz-table
            #table
            [nzData]="vehicles()"
            [nzLoading]="loading()"
            nzSize="small"
            [nzPageSize]="25"
          >
            <thead>
              <tr>
                <th>{{ 'FLEET_FISCAL.PLATE' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.MAKE_MODEL' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.POWERTRAIN' | translate }}</th>
                <th class="num">{{ 'FLEET_FISCAL.CO2' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.USAGE' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.DRIVER' | translate }}</th>
                <th class="num">{{ 'FLEET_FISCAL.ODOMETER' | translate }}</th>
                <th style="min-width: 190px">{{ 'FLEET_FISCAL.LEASE_CAP' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of table.data; track row.id) {
                <tr>
                  <td>
                    {{ row.license_plate }}
                    <nz-tag>{{
                      'FLEET_FISCAL.JURISDICTION_' + row.fiscal_jurisdiction | translate
                    }}</nz-tag>
                    @if (row.status === 'pool') {
                      <nz-tag nzColor="purple">{{ 'FLEET_FISCAL.STATUS_POOL' | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ row.make }} {{ row.model }}</td>
                  <td>
                    <nz-tag [nzColor]="powertrainColors[row.powertrain_type]">{{
                      'FLEET_FISCAL.POWERTRAIN_BADGE_' + row.powertrain_type.toUpperCase()
                        | translate
                    }}</nz-tag>
                  </td>
                  <td class="num">{{ row.co2_emissions_g_per_km ?? '-' }}</td>
                  <td>
                    {{ 'FLEET_FISCAL.USAGE_' + row.usage_classification.toUpperCase() | translate }}
                  </td>
                  <td>{{ driverOf(row) ?? '-' }}</td>
                  <td class="num">{{ row.current_odometer_km | number: '1.0-0' }}</td>
                  <td>
                    @if (row.lease_cap; as cap) {
                      <span
                        nz-tooltip
                        [nzTooltipTitle]="
                          'FLEET_FISCAL.LEASE_TOOLTIP'
                            | translate
                              : {
                                  driven: cap.driven_km,
                                  projected: cap.projected_end_mileage_km,
                                  limit: cap.limit_km,
                                }
                        "
                      >
                        <nz-progress
                          [nzPercent]="drivenPercent(cap)"
                          [nzStatus]="progressStatus(cap)"
                          nzSize="small"
                        ></nz-progress>
                      </span>
                      @if (cap.overrun_km > 0) {
                        <nz-tag [nzColor]="leaseColors[cap.status]">{{
                          'FLEET_FISCAL.LEASE_OVERRUN' | translate: { km: cap.overrun_km }
                        }}</nz-tag>
                      }
                    } @else {
                      <span class="muted">-</span>
                    }
                  </td>
                  <td>
                    <div class="row-actions">
                      <button nz-button nzType="default" (click)="openAssign(row)">
                        {{ 'FLEET_FISCAL.ASSIGN' | translate }}
                      </button>
                      <button
                        nz-button
                        nzType="text"
                        appIconAction="edit"
                        (click)="openDrawer(row)"
                      ></button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!loading() && vehicles().length === 0) {
            <nz-empty [nzNotFoundContent]="'FLEET_FISCAL.NO_VEHICLES' | translate"></nz-empty>
          }
        </nz-card>
      </nz-tab>

      <nz-tab [nzTitle]="'FLEET_FISCAL.TAB_ANALYTICS' | translate">
        @if (analytics(); as data) {
          <div class="stats-grid">
            <nz-card
              ><nz-statistic
                [nzTitle]="'FLEET_FISCAL.RUNNING_COST' | translate"
                [nzValue]="(data.totals.running_cost | number: '1.2-2') ?? ''"
              ></nz-statistic
            ></nz-card>
            <nz-card
              ><nz-statistic
                [nzTitle]="'FLEET_FISCAL.DEDUCTIBLE_COST' | translate"
                [nzValue]="(data.totals.deductible_cost | number: '1.2-2') ?? ''"
              ></nz-statistic
            ></nz-card>
            <nz-card
              ><nz-statistic
                [nzTitle]="'FLEET_FISCAL.DISTANCE_KM' | translate"
                [nzValue]="(data.totals.distance_km | number: '1.0-0') ?? ''"
              ></nz-statistic
            ></nz-card>
            <nz-card
              ><nz-statistic
                [nzTitle]="'FLEET_FISCAL.COST_PER_KM' | translate"
                [nzValue]="data.totals.cost_per_km ?? '-'"
              ></nz-statistic
            ></nz-card>
          </div>
          <nz-card class="main-card">
            <nz-table #analyticsTable [nzData]="data.per_vehicle" nzSize="small" [nzPageSize]="25">
              <thead>
                <tr>
                  <th>{{ 'FLEET_FISCAL.PLATE' | translate }}</th>
                  <th class="num">{{ 'FLEET_FISCAL.DISTANCE_KM' | translate }}</th>
                  <th class="num">{{ 'FLEET_FISCAL.RUNNING_COST' | translate }}</th>
                  <th class="num">{{ 'FLEET_FISCAL.TCO' | translate }}</th>
                  <th class="num">{{ 'FLEET_FISCAL.COST_PER_KM' | translate }}</th>
                  <th class="num">{{ 'FLEET_FISCAL.EFFICIENCY' | translate }}</th>
                  <th>{{ 'FLEET_FISCAL.LEASE_CAP' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of analyticsTable.data; track row.vehicle_id) {
                  <tr>
                    <td>{{ row.license_plate }}</td>
                    <td class="num">
                      {{ row.distance_km === null ? '-' : (row.distance_km | number: '1.0-0') }}
                    </td>
                    <td class="num">{{ row.running_cost | number: '1.2-2' }}</td>
                    <td class="num">{{ row.total_cost_of_ownership | number: '1.2-2' }}</td>
                    <td class="num">{{ row.cost_per_km ?? '-' }}</td>
                    <td class="num">
                      @if (row.fuel_efficiency; as efficiency) {
                        {{ efficiency.value }}
                        {{ 'FLEET_FISCAL.EFFICIENCY_' + efficiency.unit.toUpperCase() | translate }}
                      } @else {
                        -
                      }
                    </td>
                    <td>
                      @if (row.lease; as cap) {
                        <nz-tag [nzColor]="leaseColors[cap.status]">{{
                          'FLEET_FISCAL.LEASE_STATUS_' + cap.status.toUpperCase() | translate
                        }}</nz-tag>
                        <span class="muted">{{
                          'FLEET_FISCAL.LEASE_PROJECTED'
                            | translate
                              : { projected: cap.projected_end_mileage_km, limit: cap.limit_km }
                        }}</span>
                      } @else {
                        -
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
        } @else {
          <nz-empty [nzNotFoundContent]="'FLEET_FISCAL.NO_ANALYTICS' | translate"></nz-empty>
        }
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      [nzVisible]="drawerVisible()"
      [nzTitle]="(editing() ? 'FLEET_FISCAL.EDIT_VEHICLE' : 'FLEET_FISCAL.NEW_VEHICLE') | translate"
      nzPlacement="right"
      [nzWidth]="760"
      (nzOnClose)="drawerVisible.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form nz-form [formGroup]="form" nzLayout="vertical">
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="veh-plate">{{
                'FLEET_FISCAL.PLATE' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="veh-plate" formControlName="license_plate" maxlength="20"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="veh-vin">{{ 'FLEET_FISCAL.VIN' | translate }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="veh-vin" formControlName="vin" maxlength="32"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="veh-make">{{
                'FLEET_FISCAL.MAKE' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="veh-make" formControlName="make" maxlength="80"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="veh-model">{{
                'FLEET_FISCAL.MODEL' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="veh-model" formControlName="model" maxlength="80"
              /></nz-form-control>
            </nz-form-item>
          </div>

          <div class="form-row">
            <nz-form-item>
              <nz-form-label>{{ 'FLEET_FISCAL.JURISDICTION' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="fiscal_jurisdiction">
                  @for (value of jurisdictions; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FLEET_FISCAL.JURISDICTION_' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FLEET_FISCAL.POWERTRAIN' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="powertrain_type">
                  @for (value of powertrains; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FLEET_FISCAL.POWERTRAIN_' + value.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FLEET_FISCAL.ACQUISITION' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="acquisition_type">
                  @for (value of acquisitions; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FLEET_FISCAL.ACQUISITION_' + value.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FLEET_FISCAL.USAGE' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="usage_classification">
                  @for (value of usages; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FLEET_FISCAL.USAGE_' + value.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
          </div>

          <div class="form-row">
            <nz-form-item>
              <nz-form-label>{{ 'FLEET_FISCAL.VEHICLE_TYPE' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="vehicle_type">
                  @for (value of vehicleTypes; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FLEET.TYPE_' + value.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FLEET_FISCAL.FUEL_TYPE' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="fuel_type">
                  @for (value of fuelTypes; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FLEET.FUEL_' + value.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="veh-co2">{{ 'FLEET_FISCAL.CO2' | translate }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="veh-co2"
                  type="number"
                  min="0"
                  formControlName="co2_emissions_g_per_km"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="veh-aci">{{
                'FLEET_FISCAL.ACI_TARIFF' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="veh-aci"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="aci_annual_tariff_per_km"
              /></nz-form-control>
            </nz-form-item>
          </div>

          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzFor="veh-gross">{{
                'FLEET_FISCAL.PRICE_GROSS' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="veh-gross"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="purchase_or_catalog_price_gross"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="veh-net">{{
                'FLEET_FISCAL.PRICE_NET' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="veh-net"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="purchase_price_net_vat"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="veh-reg">{{
                'FLEET_FISCAL.REGISTRATION_DATE' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="veh-reg" type="date" formControlName="registration_date"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="veh-withholding">{{
                'FLEET_FISCAL.WITHHOLDING' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="veh-withholding"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="employee_monthly_withholding_gross"
              /></nz-form-control>
            </nz-form-item>
          </div>

          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzFor="veh-cstart">{{
                'FLEET_FISCAL.CONTRACT_START' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="veh-cstart" type="date" formControlName="contract_start_date"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="veh-cend">{{
                'FLEET_FISCAL.CONTRACT_END' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="veh-cend" type="date" formControlName="contract_ends_on"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="veh-limit">{{
                'FLEET_FISCAL.MILEAGE_LIMIT' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="veh-limit"
                  type="number"
                  min="0"
                  formControlName="contract_mileage_limit_km"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FLEET_FISCAL.STATUS' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="status">
                  @for (value of statuses; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FLEET_FISCAL.STATUS_' + value.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
          </div>

          @if (!editing()) {
            <div class="form-row">
              <nz-form-item>
                <nz-form-label nzFor="veh-odo">{{
                  'FLEET_FISCAL.ODOMETER' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="veh-odo" type="number" min="0" formControlName="odometer_km"
                /></nz-form-control>
              </nz-form-item>
            </div>
          }
        </form>

        <nz-card
          class="main-card"
          [nzTitle]="'FLEET_FISCAL.PREVIEW_TITLE' | translate"
          nzSize="small"
        >
          @if (preview(); as data) {
            <div class="stats-grid">
              <nz-statistic
                [nzTitle]="'FLEET_FISCAL.PREVIEW_VAT' | translate"
                [nzValue]="(data.deductibility.deductible_vat_percent | number: '1.0-2') + '%'"
              ></nz-statistic>
              <nz-statistic
                [nzTitle]="'FLEET_FISCAL.PREVIEW_COST' | translate"
                [nzValue]="(data.deductibility.deductible_cost_percent | number: '1.0-2') + '%'"
              ></nz-statistic>
              @if (data.fringe_benefit; as fringe) {
                <nz-statistic
                  [nzTitle]="'FLEET_FISCAL.PREVIEW_FRINGE' | translate"
                  [nzValue]="(fringe.net_benefit | number: '1.2-2') + ' ' + fringe.currency"
                ></nz-statistic>
              }
            </div>
            @if (data.fringe_benefit; as fringe) {
              <p class="muted">
                {{ 'FLEET_FISCAL.REGIME_' + fringe.regime.toUpperCase() | translate }} -
                {{
                  'FLEET_FISCAL.PREVIEW_DETAIL'
                    | translate
                      : {
                          base: fringe.base_amount,
                          percent: fringe.percentage,
                          gross: fringe.gross_benefit,
                        }
                }}
              </p>
            } @else if (data.fringe_benefit_error; as problem) {
              <p class="muted">{{ problem.message }}</p>
            }
          } @else {
            <p class="muted">{{ 'FLEET_FISCAL.PREVIEW_WAITING' | translate }}</p>
          }
        </nz-card>

        @if (editing()) {
          <nz-card
            class="main-card"
            [nzTitle]="'FLEET_FISCAL.HISTORY_TITLE' | translate"
            nzSize="small"
          >
            <nz-table #historyTable [nzData]="history()" nzSize="small" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'FLEET_FISCAL.DRIVER' | translate }}</th>
                  <th>{{ 'FLEET_FISCAL.FROM' | translate }}</th>
                  <th>{{ 'FLEET_FISCAL.TO' | translate }}</th>
                  <th>{{ 'FLEET_FISCAL.USAGE' | translate }}</th>
                  <th class="num">{{ 'FLEET_FISCAL.WITHHOLDING' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (item of historyTable.data; track item.id) {
                  <tr>
                    <td>{{ item.employee?.full_name ?? item.driver_label }}</td>
                    <td>{{ item.starts_on }}</td>
                    <td>{{ item.ends_on ?? ('FLEET_FISCAL.OPEN' | translate) }}</td>
                    <td>
                      {{
                        item.usage_classification
                          ? ('FLEET_FISCAL.USAGE_' + item.usage_classification.toUpperCase()
                            | translate)
                          : '-'
                      }}
                    </td>
                    <td class="num">
                      {{ item.employee_monthly_withholding_gross | number: '1.2-2' }}
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
        }

        <div class="row-actions">
          <button nz-button (click)="drawerVisible.set(false)">
            {{ 'FLEET_FISCAL.CANCEL' | translate }}
          </button>
          <button nz-button nzType="primary" [disabled]="form.invalid" (click)="save()">
            {{ 'FLEET_FISCAL.SAVE' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>

    <nz-modal
      appModalActions
      [(nzVisible)]="assignVisible"
      [nzTitle]="'FLEET_FISCAL.ASSIGN_TITLE' | translate"
      (nzOnCancel)="assignVisible.set(false)"
      (nzOnOk)="saveAssign()"
      okAction="save"
      [nzOkDisabled]="assignForm.invalid"
    >
      <ng-container *nzModalContent>
        <form nz-form [formGroup]="assignForm" nzLayout="vertical">
          <nz-form-item>
            <nz-form-label>{{ 'FLEET_FISCAL.EMPLOYEE' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="employee_id" nzShowSearch nzAllowClear>
                @for (employee of employees(); track employee.id) {
                  <nz-option [nzValue]="employee.id" [nzLabel]="employee.full_name"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="assign-label">{{
              'FLEET_FISCAL.EXTERNAL_DRIVER' | translate
            }}</nz-form-label>
            <nz-form-control
              ><input nz-input id="assign-label" formControlName="driver_label" maxlength="120"
            /></nz-form-control>
          </nz-form-item>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="assign-date">{{
                'FLEET_FISCAL.EFFECTIVE_DATE' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="assign-date" type="date" formControlName="effective_date"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'FLEET_FISCAL.USAGE' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="usage_classification">
                  @for (value of usages; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FLEET_FISCAL.USAGE_' + value.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="assign-withholding">{{
                'FLEET_FISCAL.WITHHOLDING' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="assign-withholding"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="employee_monthly_withholding_gross"
              /></nz-form-control>
            </nz-form-item>
          </div>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class FleetRegistryComponent implements OnInit {
  private readonly api = inject(FleetFiscalApiService);
  private readonly hr = inject(HrApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly powertrains = FLEET_POWERTRAINS;
  readonly usages = FLEET_USAGES;
  readonly jurisdictions = FLEET_JURISDICTIONS;
  readonly acquisitions = FLEET_ACQUISITIONS;
  readonly vehicleTypes = FLEET_VEHICLE_TYPES;
  readonly fuelTypes = FLEET_FUEL_TYPES;
  readonly statuses: readonly FleetFiscalVehicleStatus[] = [
    'active',
    'maintenance',
    'pool',
    'sold',
    'disposed',
  ];
  readonly powertrainColors = POWERTRAIN_COLORS;
  readonly leaseColors = LEASE_CAP_COLORS;
  readonly driverOf = driverName;
  readonly drivenPercent = leaseDrivenPercent;
  readonly progressStatus = leaseProgressStatus;

  readonly vehicles = signal<FleetFiscalVehicle[]>([]);
  readonly loading = signal(false);
  readonly search = signal('');
  readonly powertrain = signal<FleetPowertrain | null>(null);
  readonly usage = signal<FleetUsage | null>(null);
  readonly jurisdiction = signal<FleetJurisdiction | null>(null);
  readonly analytics = signal<FleetCostAnalytics | null>(null);

  readonly drawerVisible = signal(false);
  readonly editing = signal<FleetFiscalVehicle | null>(null);
  readonly preview = signal<FleetFiscalPreview | null>(null);
  readonly history = signal<FleetFiscalAssignment[]>([]);

  readonly assignVisible = signal(false);
  readonly assigning = signal<FleetFiscalVehicle | null>(null);
  readonly employees = signal<EmployeeResource[]>([]);

  readonly form = this.fb.group({
    license_plate: ['', [Validators.required, Validators.maxLength(20)]],
    vin: [''],
    make: ['', [Validators.required]],
    model: ['', [Validators.required]],
    vehicle_type: ['car' as FleetFiscalVehicle['vehicle_type']],
    fuel_type: ['diesel' as FleetFiscalVehicle['fuel_type']],
    fiscal_jurisdiction: ['IT' as FleetJurisdiction],
    powertrain_type: ['ice' as FleetPowertrain],
    acquisition_type: ['owned_fixed_asset' as FleetAcquisition],
    usage_classification: ['unassigned_business' as FleetUsage],
    co2_emissions_g_per_km: this.fb.control<number | null>(null, [Validators.min(0)]),
    aci_annual_tariff_per_km: this.fb.control<number | null>(null, [Validators.min(0)]),
    purchase_or_catalog_price_gross: this.fb.control<number | null>(null, [Validators.min(0)]),
    purchase_price_net_vat: this.fb.control<number | null>(null, [Validators.min(0)]),
    registration_date: [''],
    employee_monthly_withholding_gross: this.fb.control<number | null>(0, [Validators.min(0)]),
    contract_start_date: [''],
    contract_ends_on: [''],
    contract_mileage_limit_km: this.fb.control<number | null>(null, [Validators.min(0)]),
    status: ['active' as FleetFiscalVehicleStatus],
    odometer_km: this.fb.control<number | null>(0, [Validators.min(0)]),
  });

  readonly assignForm = this.fb.group({
    employee_id: this.fb.control<string | null>(null),
    driver_label: [''],
    effective_date: [todayIso(), [Validators.required]],
    usage_classification: ['mixed_employee_assigned' as FleetUsage, [Validators.required]],
    employee_monthly_withholding_gross: this.fb.control<number | null>(0, [Validators.min(0)]),
  });

  constructor() {
    this.form.valueChanges
      .pipe(
        debounceTime(300),
        switchMap(() => this.requestPreview()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((preview) => this.preview.set(preview));
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .getVehicles({
        search: this.search() || undefined,
        powertrain_type: this.powertrain() ?? undefined,
        usage_classification: this.usage() ?? undefined,
        fiscal_jurisdiction: this.jurisdiction() ?? undefined,
        per_page: 100,
      })
      .subscribe({
        next: (response) => {
          this.vehicles.set(response.data);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.message.error(this.translate.instant('FLEET_FISCAL.ACTION_ERROR'));
        },
      });
  }

  onTab(index: number): void {
    if (index === 1 && this.analytics() === null) {
      this.api.getCostAnalytics().subscribe({
        next: (response) => this.analytics.set(response.data),
        error: () => this.message.error(this.translate.instant('FLEET_FISCAL.ACTION_ERROR')),
      });
    }
  }

  openDrawer(vehicle: FleetFiscalVehicle | null = null): void {
    this.editing.set(vehicle);
    this.preview.set(null);
    this.history.set([]);
    this.form.reset(
      {
        license_plate: vehicle?.license_plate ?? '',
        vin: vehicle?.vin ?? '',
        make: vehicle?.make ?? '',
        model: vehicle?.model ?? '',
        vehicle_type: vehicle?.vehicle_type ?? 'car',
        fuel_type: vehicle?.fuel_type ?? 'diesel',
        fiscal_jurisdiction: vehicle?.fiscal_jurisdiction ?? 'IT',
        powertrain_type: vehicle?.powertrain_type ?? 'ice',
        acquisition_type: vehicle?.acquisition_type ?? 'owned_fixed_asset',
        usage_classification: vehicle?.usage_classification ?? 'unassigned_business',
        co2_emissions_g_per_km: vehicle?.co2_emissions_g_per_km ?? null,
        aci_annual_tariff_per_km: vehicle?.aci_annual_tariff_per_km
          ? Number(vehicle.aci_annual_tariff_per_km)
          : null,
        purchase_or_catalog_price_gross: vehicle?.purchase_or_catalog_price_gross
          ? Number(vehicle.purchase_or_catalog_price_gross)
          : null,
        purchase_price_net_vat: vehicle?.purchase_price_net_vat
          ? Number(vehicle.purchase_price_net_vat)
          : null,
        registration_date: vehicle?.registration_date ?? '',
        employee_monthly_withholding_gross: vehicle
          ? Number(vehicle.employee_monthly_withholding_gross)
          : 0,
        contract_start_date: vehicle?.contract_start_date ?? '',
        contract_ends_on: vehicle?.contract_ends_on ?? '',
        contract_mileage_limit_km: vehicle?.contract_mileage_limit_km ?? null,
        status: vehicle?.status ?? 'active',
        odometer_km: 0,
      },
      { emitEvent: false },
    );
    this.drawerVisible.set(true);
    this.requestPreview().subscribe((preview) => this.preview.set(preview));

    if (vehicle) {
      this.api
        .getAssignmentHistory(vehicle.id)
        .subscribe({
          next: (response) => this.history.set(response.data),
          error: () => this.history.set([]),
        });
    }
  }

  save(): void {
    const value = this.form.getRawValue();
    const payload: FleetFiscalVehicleRequest = {
      license_plate: value.license_plate,
      vin: blankToNull(value.vin),
      make: value.make,
      model: value.model,
      vehicle_type: value.vehicle_type,
      fuel_type: value.fuel_type,
      status: value.status,
      fiscal_jurisdiction: value.fiscal_jurisdiction,
      currency: value.fiscal_jurisdiction === 'CH' ? 'CHF' : 'EUR',
      powertrain_type: value.powertrain_type,
      acquisition_type: value.acquisition_type,
      usage_classification: value.usage_classification,
      co2_emissions_g_per_km: value.co2_emissions_g_per_km,
      aci_annual_tariff_per_km: decimalOrNull(value.aci_annual_tariff_per_km),
      purchase_or_catalog_price_gross: decimalOrNull(value.purchase_or_catalog_price_gross),
      purchase_price_net_vat: decimalOrNull(value.purchase_price_net_vat),
      registration_date: blankToNull(value.registration_date),
      employee_monthly_withholding_gross:
        decimalOrNull(value.employee_monthly_withholding_gross) ?? '0',
      contract_start_date: blankToNull(value.contract_start_date),
      contract_ends_on: blankToNull(value.contract_ends_on),
      contract_mileage_limit_km: value.contract_mileage_limit_km,
    };
    const current = this.editing();
    const request = current
      ? this.api.updateVehicle(current.id, payload)
      : this.api.createVehicle({ ...payload, odometer_km: value.odometer_km ?? 0 });

    request.subscribe({
      next: () => {
        this.message.success(this.translate.instant('FLEET_FISCAL.VEHICLE_SAVED'));
        this.drawerVisible.set(false);
        this.analytics.set(null);
        this.load();
      },
      error: (error: unknown) =>
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
        ),
    });
  }

  openAssign(vehicle: FleetFiscalVehicle): void {
    this.assigning.set(vehicle);
    this.assignForm.reset({
      employee_id: vehicle.current_assignment?.employee_id ?? null,
      driver_label: '',
      effective_date: todayIso(),
      usage_classification:
        vehicle.usage_classification === 'unassigned_business'
          ? 'mixed_employee_assigned'
          : vehicle.usage_classification,
      employee_monthly_withholding_gross: Number(vehicle.employee_monthly_withholding_gross),
    });
    if (this.employees().length === 0) {
      loadEmployees(this.hr).subscribe((employees) => this.employees.set(employees));
    }
    this.assignVisible.set(true);
  }

  saveAssign(): void {
    const vehicle = this.assigning();
    if (!vehicle) {
      return;
    }

    const value = this.assignForm.getRawValue();
    this.api
      .assignVehicle(vehicle.id, {
        employee_id: value.employee_id,
        driver_label: blankToNull(value.driver_label),
        effective_date: value.effective_date,
        usage_classification: value.usage_classification,
        employee_monthly_withholding_gross:
          decimalOrNull(value.employee_monthly_withholding_gross) ?? '0',
      })
      .subscribe({
        next: () => {
          this.message.success(this.translate.instant('FLEET_FISCAL.ASSIGNED'));
          this.assignVisible.set(false);
          this.load();
        },
        error: (error: unknown) =>
          this.message.error(
            apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
          ),
      });
  }

  private requestPreview() {
    const value = this.form.getRawValue();
    const editing = this.editing();

    return this.api
      .previewFiscal(
        previewRequestOf({
          ...value,
          assignment_date: editing?.assignment_date ?? null,
        }),
      )
      .pipe(
        switchMap((response) => of(response.data)),
        catchError(() => of(null)),
      );
  }
}
