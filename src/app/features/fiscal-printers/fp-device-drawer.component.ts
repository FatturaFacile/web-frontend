import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  FiscalPrintersApiService,
  FP_COUNTRIES,
  FP_TERMINAL_PROVIDERS,
  FP_VAT_DEPARTMENT_KEYS,
  FpCountry,
  FpDevice,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  blankDeviceForm,
  deviceFormErrors,
  deviceFormOf,
  devicePayloadOf,
  formatDelta,
  formatUidMwst,
  FP_DRIVERS_BY_COUNTRY,
  FpDeviceFormValue,
  isValidUidMwst,
  swissRounding,
  toCents,
} from './fiscal-printers.util';

/**
 * Create / edit drawer of a fiscal device. The fields follow the country: an Italian RT shows the matricola, the VAT department
 * mapping and the AdE cloud credentials; a Swiss till shows the UID-MWST, the 5-Rappen rounding preview and the EFT/POS terminal.
 */
@Component({
  selector: 'app-fp-device-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="680"
      [nzTitle]="
        (device() ? 'FISCAL_PRINTERS.DEVICE.edit' : 'FISCAL_PRINTERS.DEVICE.create') | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <form nz-form nzLayout="vertical" (ngSubmit)="save()">
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'FISCAL_PRINTERS.F.name' | translate }}</nz-form-label>
            <nz-form-control>
              <input
                nz-input
                name="name"
                [ngModel]="form().name"
                (ngModelChange)="patch({ name: $event })"
              />
            </nz-form-control>
          </nz-form-item>

          <div class="fp-row">
            <nz-form-item>
              <nz-form-label>{{ 'FISCAL_PRINTERS.F.country_code' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select
                  name="country"
                  [ngModel]="form().country_code"
                  [nzDisabled]="device() !== null"
                  (ngModelChange)="changeCountry($event)"
                >
                  @for (country of countries; track country) {
                    <nz-option
                      [nzValue]="country"
                      [nzLabel]="'FISCAL_PRINTERS.V.' + country | translate"
                    />
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FISCAL_PRINTERS.F.driver_protocol' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select
                  name="driver"
                  [ngModel]="form().driver_protocol"
                  (ngModelChange)="patch({ driver_protocol: $event })"
                >
                  @for (driver of drivers(); track driver) {
                    <nz-option
                      [nzValue]="driver"
                      [nzLabel]="'FISCAL_PRINTERS.V.' + driver | translate"
                    />
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
          </div>

          <div class="fp-row">
            <nz-form-item>
              <nz-form-label nzRequired>{{
                'FISCAL_PRINTERS.F.ip_address_or_serial_port' | translate
              }}</nz-form-label>
              <nz-form-control>
                <input
                  nz-input
                  name="address"
                  [ngModel]="form().ip_address_or_serial_port"
                  (ngModelChange)="patch({ ip_address_or_serial_port: $event })"
                />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FISCAL_PRINTERS.F.port' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  name="port"
                  [nzMin]="1"
                  [nzMax]="65535"
                  [ngModel]="form().port"
                  (ngModelChange)="patch({ port: $event })"
                />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FISCAL_PRINTERS.F.timeout_ms' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  name="timeout"
                  [nzMin]="500"
                  [nzMax]="60000"
                  [nzStep]="500"
                  [ngModel]="form().timeout_ms"
                  (ngModelChange)="patch({ timeout_ms: $event ?? 5000 })"
                />
              </nz-form-control>
            </nz-form-item>
          </div>

          <div class="fp-row">
            <nz-form-item>
              <nz-form-label>{{
                'FISCAL_PRINTERS.F.store_warehouse_id' | translate
              }}</nz-form-label>
              <nz-form-control>
                <input
                  nz-input
                  name="warehouse"
                  [ngModel]="form().store_warehouse_id"
                  (ngModelChange)="patch({ store_warehouse_id: $event })"
                />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FISCAL_PRINTERS.F.pos_terminal_id' | translate }}</nz-form-label>
              <nz-form-control>
                <input
                  nz-input
                  name="posTerminal"
                  [ngModel]="form().pos_terminal_id"
                  (ngModelChange)="patch({ pos_terminal_id: $event })"
                />
              </nz-form-control>
            </nz-form-item>
          </div>

          @if (italian()) {
            <nz-form-item>
              <nz-form-label>{{ 'FISCAL_PRINTERS.F.matricola_rt' | translate }}</nz-form-label>
              <nz-form-control>
                <input
                  nz-input
                  name="matricola"
                  [ngModel]="form().matricola_rt"
                  (ngModelChange)="patch({ matricola_rt: $event })"
                />
              </nz-form-control>
            </nz-form-item>

            <h4>{{ 'FISCAL_PRINTERS.DEVICE.vat_mapping' | translate }}</h4>
            <p class="fp-hint">{{ 'FISCAL_PRINTERS.DEVICE.vat_mapping_hint' | translate }}</p>
            <nz-table
              #mappingTable
              [nzData]="departmentKeys"
              nzSize="small"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ 'FISCAL_PRINTERS.DEVICE.vat_key' | translate }}</th>
                  <th>{{ 'FISCAL_PRINTERS.DEVICE.department' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (key of mappingTable.data; track key) {
                  <tr>
                    <td>{{ 'FISCAL_PRINTERS.VAT.' + key | translate }}</td>
                    <td>
                      <nz-input-number
                        [name]="'department-' + key"
                        [nzMin]="1"
                        [nzMax]="99"
                        [ngModel]="form().mapping[key]"
                        (ngModelChange)="setDepartment(key, $event)"
                      />
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>

            <h4>{{ 'FISCAL_PRINTERS.DEVICE.ade_credentials' | translate }}</h4>
            <p class="fp-hint">
              {{
                (device()?.has_driver_config
                  ? 'FISCAL_PRINTERS.DEVICE.credentials_kept'
                  : 'FISCAL_PRINTERS.DEVICE.ade_hint'
                ) | translate
              }}
            </p>
            <div class="fp-row">
              <nz-form-item>
                <nz-form-label>{{ 'FISCAL_PRINTERS.F.ade_base_url' | translate }}</nz-form-label>
                <nz-form-control>
                  <input
                    nz-input
                    name="adeUrl"
                    [ngModel]="form().ade_base_url"
                    (ngModelChange)="patch({ ade_base_url: $event })"
                  />
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'FISCAL_PRINTERS.F.ade_client_id' | translate }}</nz-form-label>
                <nz-form-control>
                  <input
                    nz-input
                    name="adeClient"
                    [ngModel]="form().ade_client_id"
                    (ngModelChange)="patch({ ade_client_id: $event })"
                  />
                </nz-form-control>
              </nz-form-item>
            </div>
            <div class="fp-row">
              <nz-form-item>
                <nz-form-label>{{
                  'FISCAL_PRINTERS.F.ade_client_secret' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <input
                    nz-input
                    type="password"
                    autocomplete="new-password"
                    name="adeSecret"
                    [ngModel]="form().ade_client_secret"
                    (ngModelChange)="patch({ ade_client_secret: $event })"
                  />
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'FISCAL_PRINTERS.F.webhook_secret' | translate }}</nz-form-label>
                <nz-form-control>
                  <input
                    nz-input
                    type="password"
                    autocomplete="new-password"
                    name="webhookSecret"
                    [ngModel]="form().webhook_secret"
                    (ngModelChange)="patch({ webhook_secret: $event })"
                  />
                </nz-form-control>
              </nz-form-item>
            </div>
          } @else {
            <nz-form-item>
              <nz-form-label nzRequired>{{
                'FISCAL_PRINTERS.F.uid_mwst' | translate
              }}</nz-form-label>
              <nz-form-control
                [nzValidateStatus]="uidValid() || form().uid_mwst === '' ? '' : 'error'"
                [nzErrorTip]="'FISCAL_PRINTERS.ERR.uid_invalid' | translate"
              >
                <input
                  nz-input
                  name="uid"
                  placeholder="CHE-123.456.789 MWST"
                  [ngModel]="form().uid_mwst"
                  (ngModelChange)="patch({ uid_mwst: $event })"
                  (blur)="patch({ uid_mwst: formatUid(form().uid_mwst) })"
                />
              </nz-form-control>
            </nz-form-item>

            <h4>{{ 'FISCAL_PRINTERS.DEVICE.rounding_preview' | translate }}</h4>
            <p class="fp-hint">{{ 'FISCAL_PRINTERS.DEVICE.rounding_hint' | translate }}</p>
            <div class="fp-row">
              <nz-form-item>
                <nz-form-label>{{
                  'FISCAL_PRINTERS.DEVICE.rounding_sample' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <nz-input-number
                    name="sample"
                    [nzMin]="0"
                    [nzPrecision]="2"
                    [ngModel]="sample()"
                    (ngModelChange)="sample.set($event ?? 0)"
                  />
                </nz-form-control>
              </nz-form-item>
              <div class="fp-rounding">
                <span
                  >{{ 'FISCAL_PRINTERS.CHECKOUT.rounded_cash' | translate }}:
                  <strong>{{ rounding().rounded }}</strong></span
                >
                <span
                  >{{ 'FISCAL_PRINTERS.CHECKOUT.rounding_delta' | translate }}:
                  <strong>{{ rounding().delta }}</strong></span
                >
              </div>
            </div>
          }

          <h4>{{ 'FISCAL_PRINTERS.DEVICE.terminal_config' | translate }}</h4>
          <div class="fp-row">
            <nz-form-item>
              <nz-form-label>{{ 'FISCAL_PRINTERS.F.terminal_provider' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select
                  name="provider"
                  nzAllowClear
                  [ngModel]="form().terminal_provider || null"
                  (ngModelChange)="patch({ terminal_provider: $event ?? '' })"
                >
                  @for (provider of providers; track provider) {
                    <nz-option
                      [nzValue]="provider"
                      [nzLabel]="'FISCAL_PRINTERS.V.' + provider | translate"
                    />
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'FISCAL_PRINTERS.F.merchant_id' | translate }}</nz-form-label>
              <nz-form-control>
                <input
                  nz-input
                  name="merchant"
                  [ngModel]="form().merchant_id"
                  (ngModelChange)="patch({ merchant_id: $event })"
                />
              </nz-form-control>
            </nz-form-item>
          </div>
          @if (form().terminal_provider !== '' && form().terminal_provider !== 'TwintQr') {
            <div class="fp-row">
              <nz-form-item>
                <nz-form-label>{{ 'FISCAL_PRINTERS.F.terminal_id' | translate }}</nz-form-label>
                <nz-form-control>
                  <input
                    nz-input
                    name="terminalId"
                    [ngModel]="form().terminal_id"
                    (ngModelChange)="patch({ terminal_id: $event })"
                  />
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'FISCAL_PRINTERS.F.terminal_host' | translate }}</nz-form-label>
                <nz-form-control>
                  <input
                    nz-input
                    name="terminalHost"
                    [ngModel]="form().terminal_host"
                    (ngModelChange)="patch({ terminal_host: $event })"
                  />
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'FISCAL_PRINTERS.F.terminal_port' | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-input-number
                    name="terminalPort"
                    [nzMin]="1"
                    [nzMax]="65535"
                    [ngModel]="form().terminal_port"
                    (ngModelChange)="patch({ terminal_port: $event })"
                  />
                </nz-form-control>
              </nz-form-item>
            </div>
          }

          @for (error of errors(); track error) {
            <nz-alert
              class="fp-error"
              nzType="warning"
              [nzMessage]="error | translate"
              nzShowIcon
            />
          }

          <div class="fp-actions">
            <button nz-button type="button" (click)="closed.emit()">
              {{ 'FISCAL_PRINTERS.BTN.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              [disabled]="errors().length > 0"
              [nzLoading]="saving()"
            >
              {{ 'FISCAL_PRINTERS.BTN.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .fp-row {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
    }
    .fp-row > * {
      flex: 1 1 180px;
    }
    .fp-hint {
      color: rgba(0, 0, 0, 0.45);
      margin-bottom: 8px;
    }
    .fp-rounding {
      display: flex;
      flex-direction: column;
      gap: 4px;
      justify-content: center;
    }
    .fp-error {
      margin-bottom: 8px;
      display: block;
    }
    .fp-actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      margin-top: 16px;
    }
  `,
})
export class FpDeviceDrawerComponent {
  private readonly api = inject(FiscalPrintersApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly visible = input(false);
  readonly device = input<FpDevice | null>(null);
  readonly closed = output<void>();
  readonly saved = output<FpDevice>();

  readonly countries = FP_COUNTRIES;
  readonly providers = FP_TERMINAL_PROVIDERS;
  readonly departmentKeys = FP_VAT_DEPARTMENT_KEYS;

  readonly form = signal<FpDeviceFormValue>(blankDeviceForm());
  readonly saving = signal(false);
  readonly sample = signal(10.02);

  readonly italian = computed(() => this.form().country_code === 'IT');
  readonly drivers = computed(() => FP_DRIVERS_BY_COUNTRY[this.form().country_code]);
  readonly uidValid = computed(() => isValidUidMwst(this.form().uid_mwst));
  readonly errors = computed(() => deviceFormErrors(this.form()));
  readonly rounding = computed(() => {
    const cents = toCents(this.sample());
    const result = swissRounding(cents, cents);

    return {
      rounded: (result.roundedCashCents / 100).toFixed(2),
      delta: formatDelta(result.deltaCents),
    };
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        const device = this.device();

        this.form.set(device === null ? blankDeviceForm() : deviceFormOf(device));
      }
    });
  }

  patch(values: Partial<FpDeviceFormValue>): void {
    this.form.update((form) => ({ ...form, ...values }));
  }

  formatUid(value: string): string {
    return formatUidMwst(value);
  }

  changeCountry(country: FpCountry): void {
    this.form.update((form) => ({
      ...form,
      country_code: country,
      driver_protocol: FP_DRIVERS_BY_COUNTRY[country][0],
      port: country === 'IT' ? 80 : 9100,
    }));
  }

  setDepartment(key: string, value: number | null): void {
    this.form.update((form) => ({ ...form, mapping: { ...form.mapping, [key]: value ?? 0 } }));
  }

  save(): void {
    if (this.errors().length > 0) {
      return;
    }

    this.saving.set(true);
    this.api.saveDevice(devicePayloadOf(this.form()), this.device()?.id ?? null).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.message.success(this.translate.instant('FISCAL_PRINTERS.MSG.device_saved'));
        this.saved.emit(response.data);
      },
      error: () => this.saving.set(false),
    });
  }
}
