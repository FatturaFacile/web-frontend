import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import {
  FLEET_CSV_FIELDS,
  FLEET_CSV_PROVIDERS,
  FLEET_EXPENSE_CATEGORIES,
  FLEET_EXPENSE_FUELS,
  FleetCsvField,
  FleetCsvProvider,
  FleetExpense,
  FleetExpenseCategory,
  FleetExpenseFuel,
  FleetFiscalApiService,
  FleetFiscalVehicle,
  FleetImportSummary,
  TranslateService,
} from '@core';
import { ModalActionsDirective, PageHeaderComponent, TranslatePipe } from '@shared';
import { autoMapColumns, missingRequiredColumns, readCsvHeaders } from './fleet-fiscal.util';
import { apiErrorText, blankToNull, decimalOrNull, todayIso } from './fleet.util';

const IMPORT_STATUS_COLORS: Readonly<Record<string, string>> = {
  ok: 'green',
  imported: 'green',
  duplicate: 'default',
  error: 'red',
};

/** Expense log and fuel card / Telepass importer (Mod 110): the VAT and direct tax split of every expense, the supplier invoice link and the CO2e booked in the ESG module. */
@Component({
  selector: 'app-fleet-expense-log',
  styleUrl: './fleet.scss',
  imports: [
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    ModalActionsDirective,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzStatisticModule,
    NzStepsModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    NzUploadModule,
  ],
  template: `
    <app-page-header
      [title]="'FLEET_FISCAL.EXPENSES_TITLE' | translate"
      [subtitle]="'FLEET_FISCAL.EXPENSES_SUBTITLE' | translate"
    >
      <button nz-button nzType="primary" (click)="openExpense()">
        {{ 'FLEET_FISCAL.ADD_EXPENSE' | translate }}
      </button>
    </app-page-header>

    <nz-tabs [(nzSelectedIndex)]="tab">
      <nz-tab [nzTitle]="'FLEET_FISCAL.TAB_LOG' | translate">
        <div class="toolbar">
          <nz-select
            style="width: 240px"
            nzAllowClear
            nzShowSearch
            [ngModel]="vehicleFilter()"
            (ngModelChange)="vehicleFilter.set($event); load()"
            [nzPlaceHolder]="'FLEET_FISCAL.VEHICLE' | translate"
          >
            @for (vehicle of vehicles(); track vehicle.id) {
              <nz-option
                [nzValue]="vehicle.id"
                [nzLabel]="vehicle.license_plate + ' - ' + vehicle.make + ' ' + vehicle.model"
              ></nz-option>
            }
          </nz-select>
          <nz-select
            style="width: 220px"
            nzAllowClear
            [ngModel]="categoryFilter()"
            (ngModelChange)="categoryFilter.set($event); load()"
            [nzPlaceHolder]="'FLEET_FISCAL.CATEGORY' | translate"
          >
            @for (value of categories; track value) {
              <nz-option
                [nzValue]="value"
                [nzLabel]="'FLEET_FISCAL.CATEGORY_' + value.toUpperCase() | translate"
              ></nz-option>
            }
          </nz-select>
        </div>

        <nz-card class="main-card">
          <nz-table
            #table
            [nzData]="expenses()"
            [nzLoading]="loading()"
            nzSize="small"
            [nzPageSize]="25"
          >
            <thead>
              <tr>
                <th>{{ 'FLEET_FISCAL.DATE' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.PLATE' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.CATEGORY' | translate }}</th>
                <th class="num">{{ 'FLEET_FISCAL.QUANTITY' | translate }}</th>
                <th class="num">{{ 'FLEET_FISCAL.GROSS' | translate }}</th>
                <th class="num">{{ 'FLEET_FISCAL.VAT_DEDUCTIBLE' | translate }}</th>
                <th class="num">{{ 'FLEET_FISCAL.VAT_NON_DEDUCTIBLE' | translate }}</th>
                <th class="num">{{ 'FLEET_FISCAL.COST_DEDUCTIBLE' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.INVOICE' | translate }}</th>
                <th>{{ 'FLEET_FISCAL.ESG' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of table.data; track row.id) {
                <tr>
                  <td>{{ row.transaction_date }}</td>
                  <td>{{ row.vehicle?.license_plate }}</td>
                  <td>
                    {{ 'FLEET_FISCAL.CATEGORY_' + row.expense_category.toUpperCase() | translate }}
                    @if (row.source === 'csv') {
                      <nz-tag>{{ 'FLEET_FISCAL.SOURCE_CSV' | translate }}</nz-tag>
                    }
                  </td>
                  <td class="num">
                    {{ row.fuel_liters_or_kwh ? (row.fuel_liters_or_kwh | number: '1.0-3') : '-' }}
                  </td>
                  <td class="num">{{ row.gross_amount | number: '1.2-2' }} {{ row.currency }}</td>
                  <td class="num">
                    {{ row.deductible_vat_amount | number: '1.2-2' }}
                    <span class="muted">({{ row.deductible_vat_percent | number: '1.0-2' }}%)</span>
                  </td>
                  <td class="num">{{ row.non_deductible_vat_amount | number: '1.2-2' }}</td>
                  <td class="num">
                    {{ row.deductible_cost_amount | number: '1.2-2' }}
                    <span class="muted"
                      >({{ row.deductible_cost_percent | number: '1.0-2' }}%)</span
                    >
                  </td>
                  <td>
                    @if (row.vendor_invoice_id) {
                      <nz-tag nzColor="blue">{{
                        'FLEET_FISCAL.INVOICE_LINKED' | translate
                      }}</nz-tag>
                    } @else {
                      <button nz-button nzType="link" (click)="openLink(row)">
                        {{ 'FLEET_FISCAL.LINK_INVOICE' | translate }}
                      </button>
                    }
                  </td>
                  <td>
                    @if (row.esg_status === 'synced') {
                      <nz-tag nzColor="green"
                        >{{ row.esg_co2e_kg | number: '1.0-2' }} kg CO2e</nz-tag
                      >
                    } @else if (row.esg_status && row.esg_status !== 'not_applicable') {
                      <nz-tag nzColor="orange">{{
                        'FLEET_FISCAL.ESG_' + row.esg_status.toUpperCase() | translate
                      }}</nz-tag>
                    } @else {
                      <span class="muted">-</span>
                    }
                  </td>
                  <td>
                    <button
                      nz-button
                      nzType="text"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'FLEET_FISCAL.DELETE_CONFIRM' | translate"
                      (nzOnConfirm)="remove(row)"
                    >
                      <nz-icon nzType="delete" />
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!loading() && expenses().length === 0) {
            <nz-empty [nzNotFoundContent]="'FLEET_FISCAL.NO_EXPENSES' | translate"></nz-empty>
          }
        </nz-card>
      </nz-tab>

      <nz-tab [nzTitle]="'FLEET_FISCAL.TAB_IMPORT' | translate">
        <nz-steps class="wizard-steps" [nzCurrent]="step()" nzSize="small">
          <nz-step [nzTitle]="'FLEET_FISCAL.STEP_UPLOAD' | translate"></nz-step>
          <nz-step [nzTitle]="'FLEET_FISCAL.STEP_MAPPING' | translate"></nz-step>
          <nz-step [nzTitle]="'FLEET_FISCAL.STEP_PREVIEW' | translate"></nz-step>
          <nz-step [nzTitle]="'FLEET_FISCAL.STEP_SUMMARY' | translate"></nz-step>
        </nz-steps>

        @switch (step()) {
          @case (0) {
            <nz-upload
              nzType="drag"
              nzAccept=".csv,.txt,text/csv"
              [nzMultiple]="false"
              [nzShowUploadList]="false"
              [nzBeforeUpload]="beforeUpload"
            >
              <p class="ant-upload-drag-icon"><nz-icon nzType="inbox" /></p>
              <p class="ant-upload-text">{{ 'FLEET_FISCAL.UPLOAD_HINT' | translate }}</p>
              <p class="ant-upload-hint">{{ 'FLEET_FISCAL.UPLOAD_FORMATS' | translate }}</p>
            </nz-upload>
          }
          @case (1) {
            <nz-card class="main-card" [nzTitle]="'FLEET_FISCAL.MAPPING_TITLE' | translate">
              <p class="muted">
                {{ file()?.name }} - {{ 'FLEET_FISCAL.MAPPING_HINT' | translate }}
              </p>
              <div class="form-row">
                <nz-form-item>
                  <nz-form-label>{{ 'FLEET_FISCAL.PROVIDER' | translate }}</nz-form-label>
                  <nz-form-control>
                    <nz-select [ngModel]="provider()" (ngModelChange)="provider.set($event)">
                      @for (value of providers; track value) {
                        <nz-option
                          [nzValue]="value"
                          [nzLabel]="'FLEET_FISCAL.PROVIDER_' + value.toUpperCase() | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label>{{ 'FLEET_FISCAL.DEFAULT_VAT' | translate }}</nz-form-label>
                  <nz-form-control
                    ><input
                      nz-input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      [ngModel]="defaultVat()"
                      (ngModelChange)="defaultVat.set($event)"
                  /></nz-form-control>
                </nz-form-item>
              </div>
              <div class="form-row">
                @for (field of csvFields; track field) {
                  <nz-form-item>
                    <nz-form-label [nzRequired]="field === 'date' || field === 'plate'">{{
                      'FLEET_FISCAL.FIELD_' + field.toUpperCase() | translate
                    }}</nz-form-label>
                    <nz-form-control>
                      <nz-select
                        nzAllowClear
                        [ngModel]="mapping()[field] ?? null"
                        (ngModelChange)="setMapping(field, $event)"
                        [nzPlaceHolder]="'FLEET_FISCAL.NOT_MAPPED' | translate"
                      >
                        @for (header of headers(); track header) {
                          <nz-option [nzValue]="header" [nzLabel]="header"></nz-option>
                        }
                      </nz-select>
                    </nz-form-control>
                  </nz-form-item>
                }
              </div>
              @if (missingColumns().length > 0) {
                <nz-alert
                  nzType="warning"
                  nzShowIcon
                  [nzMessage]="'FLEET_FISCAL.MAPPING_MISSING' | translate"
                ></nz-alert>
              }
              <div class="row-actions">
                <button nz-button (click)="reset()">{{ 'FLEET_FISCAL.BACK' | translate }}</button>
                <button
                  nz-button
                  nzType="primary"
                  [disabled]="missingColumns().length > 0 || busy()"
                  [nzLoading]="busy()"
                  (click)="runPreview()"
                >
                  {{ 'FLEET_FISCAL.CHECK_FILE' | translate }}
                </button>
              </div>
            </nz-card>
          }
          @case (2) {
            @if (summary(); as data) {
              <div class="stats-grid">
                <nz-card
                  ><nz-statistic
                    [nzTitle]="'FLEET_FISCAL.ROWS_TOTAL' | translate"
                    [nzValue]="data.total_rows"
                  ></nz-statistic
                ></nz-card>
                <nz-card
                  ><nz-statistic
                    [nzTitle]="'FLEET_FISCAL.ROWS_OK' | translate"
                    [nzValue]="data.imported_rows"
                  ></nz-statistic
                ></nz-card>
                <nz-card
                  ><nz-statistic
                    [nzTitle]="'FLEET_FISCAL.ROWS_DUPLICATE' | translate"
                    [nzValue]="data.duplicate_rows"
                  ></nz-statistic
                ></nz-card>
                <nz-card
                  ><nz-statistic
                    [nzTitle]="'FLEET_FISCAL.ROWS_ERROR' | translate"
                    [nzValue]="data.error_rows"
                  ></nz-statistic
                ></nz-card>
              </div>
              <nz-card class="main-card">
                <nz-table #previewTable [nzData]="data.preview" nzSize="small" [nzPageSize]="15">
                  <thead>
                    <tr>
                      <th>{{ 'FLEET_FISCAL.LINE' | translate }}</th>
                      <th>{{ 'FLEET_FISCAL.PLATE' | translate }}</th>
                      <th>{{ 'FLEET_FISCAL.DATE' | translate }}</th>
                      <th>{{ 'FLEET_FISCAL.PRODUCT' | translate }}</th>
                      <th class="num">{{ 'FLEET_FISCAL.GROSS' | translate }}</th>
                      <th>{{ 'FLEET_FISCAL.RESULT' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of previewTable.data; track row.line) {
                      <tr>
                        <td>{{ row.line }}</td>
                        <td>{{ row.plate }}</td>
                        <td>{{ row.date }}</td>
                        <td>{{ row.product }}</td>
                        <td class="num">{{ row.gross_amount }}</td>
                        <td>
                          <nz-tag [nzColor]="statusColors[row.status]">{{
                            'FLEET_FISCAL.ROW_' + row.status.toUpperCase() | translate
                          }}</nz-tag>
                          @if (row.message) {
                            <span class="muted">{{ row.message }}</span>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              </nz-card>
              <div class="row-actions">
                <button nz-button (click)="step.set(1)">
                  {{ 'FLEET_FISCAL.BACK' | translate }}
                </button>
                <button
                  nz-button
                  nzType="primary"
                  [disabled]="data.imported_rows === 0 || busy()"
                  [nzLoading]="busy()"
                  (click)="runImport()"
                >
                  {{ 'FLEET_FISCAL.IMPORT_ROWS' | translate: { count: data.imported_rows } }}
                </button>
              </div>
            }
          }
          @case (3) {
            @if (summary(); as data) {
              <nz-alert
                [nzType]="data.error_rows === 0 ? 'success' : 'warning'"
                nzShowIcon
                [nzMessage]="
                  'FLEET_FISCAL.IMPORT_DONE'
                    | translate
                      : {
                          imported: data.imported_rows,
                          duplicates: data.duplicate_rows,
                          errors: data.error_rows,
                        }
                "
              ></nz-alert>
              <div class="row-actions">
                <button nz-button nzType="primary" (click)="finish()">
                  {{ 'FLEET_FISCAL.SHOW_LOG' | translate }}
                </button>
              </div>
            }
          }
        }
      </nz-tab>
    </nz-tabs>

    <nz-modal
      appModalActions
      [(nzVisible)]="expenseVisible"
      [nzTitle]="'FLEET_FISCAL.ADD_EXPENSE' | translate"
      (nzOnCancel)="expenseVisible.set(false)"
      (nzOnOk)="saveExpense()"
      okAction="save"
      [nzOkDisabled]="expenseForm.invalid"
    >
      <ng-container *nzModalContent>
        <form nz-form [formGroup]="expenseForm" nzLayout="vertical">
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'FLEET_FISCAL.VEHICLE' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="vehicle_id" nzShowSearch>
                @for (vehicle of vehicles(); track vehicle.id) {
                  <nz-option
                    [nzValue]="vehicle.id"
                    [nzLabel]="vehicle.license_plate + ' - ' + vehicle.make + ' ' + vehicle.model"
                  ></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="exp-date">{{
                'FLEET_FISCAL.DATE' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="exp-date" type="date" formControlName="transaction_date"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'FLEET_FISCAL.CATEGORY' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="expense_category">
                  @for (value of categories; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FLEET_FISCAL.CATEGORY_' + value.toUpperCase() | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
          </div>
          @if (expenseForm.controls.expense_category.value === 'fuel_or_ev_charging') {
            <div class="form-row">
              <nz-form-item>
                <nz-form-label nzRequired>{{ 'FLEET_FISCAL.FUEL' | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-select formControlName="fuel_type">
                    @for (value of fuels; track value) {
                      <nz-option
                        [nzValue]="value"
                        [nzLabel]="'FLEET_FISCAL.FUEL_' + value.toUpperCase() | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="exp-qty">{{
                  'FLEET_FISCAL.QUANTITY' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="exp-qty"
                    type="number"
                    min="0"
                    step="any"
                    formControlName="fuel_liters_or_kwh"
                /></nz-form-control>
              </nz-form-item>
            </div>
          }
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzFor="exp-net">{{ 'FLEET_FISCAL.NET' | translate }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="exp-net"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="net_amount"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="exp-vat">{{ 'FLEET_FISCAL.VAT' | translate }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="exp-vat"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="vat_amount"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="exp-gross">{{
                'FLEET_FISCAL.GROSS' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="exp-gross"
                  type="number"
                  min="0"
                  step="any"
                  formControlName="gross_amount"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="exp-odo">{{
                'FLEET_FISCAL.ODOMETER' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="exp-odo" type="number" min="0" formControlName="odometer_km"
              /></nz-form-control>
            </nz-form-item>
          </div>
          <div class="form-row">
            <nz-form-item>
              <nz-form-label nzFor="exp-vendor">{{
                'FLEET_FISCAL.VENDOR' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="exp-vendor" formControlName="vendor" maxlength="160"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="exp-invoice">{{
                'FLEET_FISCAL.INVOICE_ID' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="exp-invoice" formControlName="vendor_invoice_id"
              /></nz-form-control>
            </nz-form-item>
          </div>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      appModalActions
      [(nzVisible)]="linkVisible"
      [nzTitle]="'FLEET_FISCAL.LINK_INVOICE' | translate"
      (nzOnCancel)="linkVisible.set(false)"
      (nzOnOk)="saveLink()"
      okAction="save"
      [nzOkDisabled]="linkForm.invalid"
    >
      <ng-container *nzModalContent>
        <form nz-form [formGroup]="linkForm" nzLayout="vertical">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="link-invoice">{{
              'FLEET_FISCAL.INVOICE_ID' | translate
            }}</nz-form-label>
            <nz-form-control
              ><input nz-input id="link-invoice" formControlName="vendor_invoice_id"
            /></nz-form-control>
          </nz-form-item>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-checkbox formControlName="use_invoice_amounts">{{
            'FLEET_FISCAL.USE_INVOICE_AMOUNTS' | translate
          }}</label>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class FleetExpenseLogComponent implements OnInit {
  private readonly api = inject(FleetFiscalApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly categories = FLEET_EXPENSE_CATEGORIES;
  readonly fuels = FLEET_EXPENSE_FUELS;
  readonly providers = FLEET_CSV_PROVIDERS;
  readonly csvFields = FLEET_CSV_FIELDS;
  readonly statusColors = IMPORT_STATUS_COLORS;

  tab = 0;
  readonly expenses = signal<FleetExpense[]>([]);
  readonly vehicles = signal<FleetFiscalVehicle[]>([]);
  readonly loading = signal(false);
  readonly vehicleFilter = signal<string | null>(null);
  readonly categoryFilter = signal<FleetExpenseCategory | null>(null);

  readonly expenseVisible = signal(false);
  readonly linkVisible = signal(false);
  readonly linking = signal<FleetExpense | null>(null);

  readonly step = signal(0);
  readonly file = signal<File | null>(null);
  readonly headers = signal<string[]>([]);
  readonly mapping = signal<Partial<Record<FleetCsvField, string>>>({});
  readonly provider = signal<FleetCsvProvider>('auto');
  readonly defaultVat = signal<string | null>(null);
  readonly summary = signal<FleetImportSummary | null>(null);
  readonly busy = signal(false);

  readonly expenseForm = this.fb.group({
    vehicle_id: ['', [Validators.required]],
    transaction_date: [todayIso(), [Validators.required]],
    expense_category: ['fuel_or_ev_charging' as FleetExpenseCategory, [Validators.required]],
    fuel_type: ['diesel' as FleetExpenseFuel],
    fuel_liters_or_kwh: this.fb.control<number | null>(null, [Validators.min(0)]),
    net_amount: this.fb.control<number | null>(null, [Validators.min(0)]),
    vat_amount: this.fb.control<number | null>(null, [Validators.min(0)]),
    gross_amount: this.fb.control<number | null>(null, [Validators.min(0)]),
    odometer_km: this.fb.control<number | null>(null, [Validators.min(0)]),
    vendor: [''],
    vendor_invoice_id: [''],
  });

  readonly linkForm = this.fb.group({
    vendor_invoice_id: ['', [Validators.required]],
    use_invoice_amounts: [false],
  });

  /** The page needs the date, the plate and an amount mapped before the file can be checked. */
  missingColumns(): FleetCsvField[] {
    return missingRequiredColumns(this.mapping());
  }

  readonly beforeUpload = (uploaded: NzUploadFile): boolean => {
    const raw = uploaded as unknown as File;
    this.file.set(raw);
    void raw.text().then((text) => {
      const { headers } = readCsvHeaders(text);
      this.headers.set(headers);
      this.mapping.set(autoMapColumns(headers));
      this.summary.set(null);
      this.step.set(1);
    });

    return false;
  };

  ngOnInit(): void {
    this.api
      .getVehicles({ per_page: 100 })
      .subscribe((response) => this.vehicles.set(response.data));
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .getExpenses({
        vehicle_id: this.vehicleFilter() ?? undefined,
        expense_category: this.categoryFilter() ?? undefined,
        per_page: 100,
      })
      .subscribe({
        next: (response) => {
          this.expenses.set(response.data);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
          this.message.error(this.translate.instant('FLEET_FISCAL.ACTION_ERROR'));
        },
      });
  }

  setMapping(field: FleetCsvField, header: string | null): void {
    this.mapping.update((current) => {
      const next = { ...current };
      if (header) {
        next[field] = header;
      } else {
        delete next[field];
      }
      return next;
    });
  }

  runPreview(): void {
    this.submitImport(true, () => this.step.set(2));
  }

  runImport(): void {
    this.submitImport(false, () => {
      this.step.set(3);
      this.load();
    });
  }

  reset(): void {
    this.file.set(null);
    this.headers.set([]);
    this.mapping.set({});
    this.summary.set(null);
    this.step.set(0);
  }

  finish(): void {
    this.reset();
    this.tab = 0;
    this.load();
  }

  openExpense(): void {
    this.expenseForm.reset({
      vehicle_id: '',
      transaction_date: todayIso(),
      expense_category: 'fuel_or_ev_charging',
      fuel_type: 'diesel',
      fuel_liters_or_kwh: null,
      net_amount: null,
      vat_amount: null,
      gross_amount: null,
      odometer_km: null,
      vendor: '',
      vendor_invoice_id: '',
    });
    this.expenseVisible.set(true);
  }

  saveExpense(): void {
    const value = this.expenseForm.getRawValue();
    const fuel = value.expense_category === 'fuel_or_ev_charging';
    this.api
      .createExpense({
        vehicle_id: value.vehicle_id,
        transaction_date: value.transaction_date,
        expense_category: value.expense_category,
        fuel_type: fuel ? value.fuel_type : null,
        fuel_liters_or_kwh: fuel ? decimalOrNull(value.fuel_liters_or_kwh) : null,
        net_amount: decimalOrNull(value.net_amount),
        vat_amount: decimalOrNull(value.vat_amount),
        gross_amount: decimalOrNull(value.gross_amount),
        odometer_km: value.odometer_km,
        vendor: blankToNull(value.vendor),
        vendor_invoice_id: blankToNull(value.vendor_invoice_id),
      })
      .subscribe({
        next: () => {
          this.message.success(this.translate.instant('FLEET_FISCAL.EXPENSE_SAVED'));
          this.expenseVisible.set(false);
          this.load();
        },
        error: (error: unknown) =>
          this.message.error(
            apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
          ),
      });
  }

  openLink(expense: FleetExpense): void {
    this.linking.set(expense);
    this.linkForm.reset({ vendor_invoice_id: '', use_invoice_amounts: false });
    this.linkVisible.set(true);
  }

  saveLink(): void {
    const expense = this.linking();
    if (!expense) {
      return;
    }

    const value = this.linkForm.getRawValue();
    this.api
      .linkExpenseInvoice(expense.id, value.vendor_invoice_id.trim(), value.use_invoice_amounts)
      .subscribe({
        next: () => {
          this.message.success(this.translate.instant('FLEET_FISCAL.INVOICE_LINKED_DONE'));
          this.linkVisible.set(false);
          this.load();
        },
        error: (error: unknown) =>
          this.message.error(
            apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
          ),
      });
  }

  remove(expense: FleetExpense): void {
    this.api.deleteExpense(expense.id).subscribe({
      next: () => {
        this.message.success(this.translate.instant('FLEET_FISCAL.DELETED'));
        this.load();
      },
      error: (error: unknown) =>
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
        ),
    });
  }

  private submitImport(dryRun: boolean, done: () => void): void {
    const file = this.file();
    if (!file) {
      return;
    }

    this.busy.set(true);
    this.api
      .importExpenses({
        file,
        provider: this.provider(),
        column_mapping: this.mapping(),
        dry_run: dryRun,
        default_vat_rate: this.defaultVat(),
      })
      .subscribe({
        next: (response) => {
          this.summary.set(response.data);
          this.busy.set(false);
          done();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.message.error(
            apiErrorText(error) ?? this.translate.instant('FLEET_FISCAL.ACTION_ERROR'),
          );
        },
      });
  }
}
