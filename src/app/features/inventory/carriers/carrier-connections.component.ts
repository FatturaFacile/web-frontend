import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CarrierConnectionsApiService } from './carrier-connections.api';
import {
  CarrierConnection,
  CarrierDriverDefinition,
  CarrierFieldDefinition,
  CarrierRateQuote,
} from './carrier-connections.models';
import {
  buildCarrierPayload,
  buildRateRequest,
  carrierFormValid,
  CarrierFormValue,
  CarrierRateForm,
  emptyCarrierForm,
  emptyRateForm,
  errorMessageOf,
  formOfCarrier,
  rateFormValid,
  senderFieldKeys,
} from './carrier-connections.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/**
 * Carrier connections: the carriers of the company with their driver, the credentials of the carrier account (stored encrypted, never shown
 * again), a connection test against the carrier and a rate quote for the carriers that have a rating API. Labels, tracking and cancellation of a
 * shipment are actions of the outbound shipping screen.
 */
@Component({
  selector: 'app-carrier-connections',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'NAV.CARRIER_CONNECTIONS' | translate"
      [subtitle]="'CARRIER_CONN.UI.hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-carrier"
        (click)="openNew()"
      >
        {{ 'CARRIER_CONN.UI.new_carrier' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="loading()">
      <nz-table
        nzSize="small"
        data-test="carriers-table"
        [nzData]="carriers()"
        [nzFrontPagination]="false"
        [nzNoResult]="'CARRIER_CONN.UI.no_carriers' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'CARRIER_CONN.UI.code' | translate }}</th>
            <th>{{ 'CARRIER_CONN.UI.name' | translate }}</th>
            <th>{{ 'CARRIER_CONN.UI.driver' | translate }}</th>
            <th>{{ 'CARRIER_CONN.UI.contract_number' | translate }}</th>
            <th>{{ 'CARRIER_CONN.UI.capabilities' | translate }}</th>
            <th>{{ 'CARRIER_CONN.UI.status' | translate }}</th>
            <th>{{ 'CARRIER_CONN.UI.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (carrier of carriers(); track carrier.id) {
            <tr>
              <td>{{ carrier.code }}</td>
              <td>{{ carrier.name }}</td>
              <td>{{ 'CARRIER_CONN.DRIVER.' + carrier.driver | translate }}</td>
              <td>{{ carrier.contract_number ?? '' }}</td>
              <td>
                @if (driverOf(carrier.driver); as driver) {
                  @if (driver.capabilities.rates) {
                    <nz-tag>{{ 'CARRIER_CONN.UI.cap_rates' | translate }}</nz-tag>
                  }
                  @if (driver.capabilities.cancel) {
                    <nz-tag>{{ 'CARRIER_CONN.UI.cap_cancel' | translate }}</nz-tag>
                  }
                  @for (format of driver.capabilities.label_formats; track format) {
                    <nz-tag>{{ 'CARRIER_CONN.VALUE.' + format | translate }}</nz-tag>
                  }
                }
              </td>
              <td>
                <nz-tag [nzColor]="carrier.is_active ? 'green' : 'default'">
                  {{ (carrier.is_active ? 'CARRIER_CONN.UI.active' : 'CARRIER_CONN.UI.inactive') | translate }}
                </nz-tag>
              </td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="edit-carrier"
                  [disabled]="carrier.tenant_id === null"
                  (click)="openEdit(carrier)"
                >
                  {{ 'CARRIER_CONN.UI.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="test-carrier"
                  [nzLoading]="testing() === carrier.id"
                  (click)="test(carrier)"
                >
                  {{ 'CARRIER_CONN.UI.test_connection' | translate }}
                </button>
                @if (driverOf(carrier.driver)?.capabilities?.rates) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="rates-carrier"
                    (click)="openRates(carrier)"
                  >
                    {{ 'CARRIER_CONN.UI.quote_rates' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="560"
      [nzTitle]="(creating() ? 'CARRIER_CONN.UI.new_carrier' : 'CARRIER_CONN.UI.edit_carrier') | translate"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        <form class="carrier-form" data-test="carrier-form" (ngSubmit)="save()">
          @if (creating()) {
            <label class="field">
              <span>{{ 'CARRIER_CONN.UI.driver' | translate }}</span>
              <nz-select
                name="driver"
                data-test="driver"
                [ngModel]="form().driver"
                (ngModelChange)="selectDriver($event)"
              >
                @for (driver of drivers(); track driver.driver) {
                  <nz-option
                    [nzValue]="driver.driver"
                    [nzLabel]="'CARRIER_CONN.DRIVER.' + driver.driver | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'CARRIER_CONN.UI.code' | translate }}</span>
              <input
                nz-input
                name="code"
                maxlength="50"
                data-test="code"
                [ngModel]="form().code"
                (ngModelChange)="patch('code', $event)"
              />
            </label>
          }
          <label class="field">
            <span>{{ 'CARRIER_CONN.UI.name' | translate }}</span>
            <input
              nz-input
              name="name"
              maxlength="150"
              data-test="name"
              [ngModel]="form().name"
              (ngModelChange)="patch('name', $event)"
            />
          </label>
          <label class="field">
            <span>{{ contractLabelKey() | translate }}</span>
            <input
              nz-input
              name="contract_number"
              maxlength="100"
              data-test="contract-number"
              [ngModel]="form().contract_number"
              (ngModelChange)="patch('contract_number', $event)"
            />
          </label>
          <label class="field">
            <span>{{ 'CARRIER_CONN.UI.tracking_url_template' | translate }}</span>
            <input
              nz-input
              name="tracking_url_template"
              maxlength="255"
              [ngModel]="form().tracking_url_template"
              (ngModelChange)="patch('tracking_url_template', $event)"
            />
          </label>
          <label class="field switch">
            <nz-switch
              name="is_active"
              [ngModel]="form().is_active"
              (ngModelChange)="patch('is_active', $event)"
            ></nz-switch>
            <span>{{ 'CARRIER_CONN.UI.active' | translate }}</span>
          </label>

          @if (definition(); as def) {
            @if (def.fields.length > 0) {
              <h4>{{ 'CARRIER_CONN.UI.credentials' | translate }}</h4>
              <p class="hint" data-test="secret-hint">{{ 'CARRIER_CONN.UI.credentials_hint' | translate }}</p>
              @for (field of def.fields; track field.key) {
                <div class="field">
                  <span>
                    {{ 'CARRIER_CONN.FIELD.' + field.key | translate }}
                    @if (field.required) {
                      <b>*</b>
                    }
                  </span>
                  @if (field.type === 'select') {
                    <nz-select
                      [attr.data-test]="'cred-' + field.key"
                      [name]="'cred-' + field.key"
                      nzAllowClear
                      [ngModel]="form().credentials[field.key] ?? null"
                      (ngModelChange)="setCredential(field.key, $event)"
                    >
                      @for (option of field.options ?? []; track option) {
                        <nz-option
                          [nzValue]="option"
                          [nzLabel]="'CARRIER_CONN.VALUE.' + option | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  } @else {
                    <input
                      nz-input
                      autocomplete="off"
                      maxlength="255"
                      [attr.data-test]="'cred-' + field.key"
                      [name]="'cred-' + field.key"
                      [type]="field.type === 'secret' ? 'password' : 'text'"
                      [placeholder]="placeholderOf(field)"
                      [ngModel]="form().credentials[field.key] ?? ''"
                      (ngModelChange)="setCredential(field.key, $event)"
                    />
                  }
                </div>
              }
            }
            @if (def.sender) {
              <h4>{{ 'CARRIER_CONN.UI.sender' | translate }}</h4>
              @for (key of senderKeys; track key) {
                <label class="field">
                  <span>{{ 'CARRIER_CONN.SENDER.' + key | translate }}</span>
                  <input
                    nz-input
                    maxlength="255"
                    [attr.data-test]="'sender-' + key"
                    [name]="'sender-' + key"
                    [ngModel]="form().sender[key] ?? ''"
                    (ngModelChange)="setSender(key, $event)"
                  />
                </label>
              }
            }
          }

          <div class="actions">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-carrier"
              [nzLoading]="saving()"
              [disabled]="!valid()"
            >
              {{ 'CARRIER_CONN.UI.save' | translate }}
            </button>
            <button nz-button type="button" (click)="closeDrawer()">
              {{ 'CARRIER_CONN.UI.close' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>

    <nz-drawer
      [nzVisible]="rateTarget() !== null"
      [nzWidth]="560"
      [nzTitle]="'CARRIER_CONN.UI.quote_rates' | translate"
      (nzOnClose)="closeRates()"
    >
      <ng-container *nzDrawerContent>
        <form class="carrier-form" data-test="rates-form" (ngSubmit)="quote()">
          <label class="field">
            <span>{{ 'CARRIER_CONN.RATE.name' | translate }}</span>
            <input nz-input name="r-name" [ngModel]="rateForm().name" (ngModelChange)="patchRate('name', $event)" />
          </label>
          <label class="field">
            <span>{{ 'CARRIER_CONN.RATE.address' | translate }}</span>
            <input nz-input name="r-address" [ngModel]="rateForm().address" (ngModelChange)="patchRate('address', $event)" />
          </label>
          <label class="field">
            <span>{{ 'CARRIER_CONN.RATE.postal_code' | translate }}</span>
            <input nz-input name="r-zip" [ngModel]="rateForm().postal_code" (ngModelChange)="patchRate('postal_code', $event)" />
          </label>
          <label class="field">
            <span>{{ 'CARRIER_CONN.RATE.city' | translate }}</span>
            <input nz-input name="r-city" [ngModel]="rateForm().city" (ngModelChange)="patchRate('city', $event)" />
          </label>
          <label class="field">
            <span>{{ 'CARRIER_CONN.RATE.country' | translate }}</span>
            <input nz-input name="r-country" maxlength="2" [ngModel]="rateForm().country" (ngModelChange)="patchRate('country', $event)" />
          </label>
          <label class="field">
            <span>{{ 'CARRIER_CONN.RATE.packages_count' | translate }}</span>
            <nz-input-number name="r-packages" [nzMin]="1" [ngModel]="rateForm().packages_count" (ngModelChange)="patchRate('packages_count', $event)" />
          </label>
          <label class="field">
            <span>{{ 'CARRIER_CONN.RATE.gross_weight_kg' | translate }}</span>
            <nz-input-number name="r-weight" [nzMin]="0" [nzStep]="0.5" [ngModel]="rateForm().gross_weight_kg" (ngModelChange)="patchRate('gross_weight_kg', $event)" />
          </label>
          <div class="actions">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="quote"
              [nzLoading]="quoting()"
              [disabled]="!rateValid()"
            >
              {{ 'CARRIER_CONN.UI.quote_rates' | translate }}
            </button>
          </div>
        </form>

        @if (rateError(); as problem) {
          <nz-alert data-test="rate-error" nzType="error" nzShowIcon [nzMessage]="problem.text ?? (problem.key | translate)"></nz-alert>
        }
        @if (rates(); as quotes) {
          <nz-table nzSize="small" data-test="rates-table" [nzData]="quotes" [nzFrontPagination]="false" [nzNoResult]="'CARRIER_CONN.RATE.none' | translate">
            <thead>
              <tr>
                <th>{{ 'CARRIER_CONN.RATE.service' | translate }}</th>
                <th>{{ 'CARRIER_CONN.RATE.price' | translate }}</th>
                <th>{{ 'CARRIER_CONN.RATE.transit_days' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (quote of quotes; track quote.service_code) {
                <tr>
                  <td>{{ quote.service_name }} ({{ quote.service_code }})</td>
                  <td>{{ quote.amount }} {{ quote.currency }}</td>
                  <td>{{ quote.transit_days ?? '' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .feedback {
      margin-bottom: 12px;
    }
    .carrier-form .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
    .carrier-form .field.switch {
      flex-direction: row;
      align-items: center;
      gap: 8px;
    }
    .carrier-form .hint {
      color: rgb(0 0 0 / 55%);
      margin-bottom: 12px;
    }
    .carrier-form .actions {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class CarrierConnectionsComponent implements OnInit {
  private readonly api = inject(CarrierConnectionsApiService);

  protected readonly senderKeys = senderFieldKeys;
  protected readonly carriers = signal<CarrierConnection[]>([]);
  protected readonly drivers = signal<CarrierDriverDefinition[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly testing = signal<string | null>(null);
  protected readonly feedback = signal<Feedback | null>(null);

  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<CarrierConnection | null>(null);
  protected readonly form = signal<CarrierFormValue>(emptyCarrierForm());
  protected readonly creating = computed(() => this.editing() === null);
  protected readonly definition = computed(() => this.driverOf(this.form().driver));
  protected readonly valid = computed(() =>
    carrierFormValid(
      this.form(),
      this.definition(),
      this.editing()?.configured_credentials ?? [],
      this.creating(),
    ),
  );
  protected readonly contractLabelKey = computed(() =>
    this.form().driver === 'dpd_ch' ? 'CARRIER_CONN.UI.invoicing_number' : 'CARRIER_CONN.UI.contract_number',
  );

  protected readonly rateTarget = signal<CarrierConnection | null>(null);
  protected readonly rateForm = signal<CarrierRateForm>(emptyRateForm());
  protected readonly rates = signal<CarrierRateQuote[] | null>(null);
  protected readonly rateError = signal<Feedback | null>(null);
  protected readonly quoting = signal(false);
  protected readonly rateValid = computed(() => rateFormValid(this.rateForm()));

  ngOnInit(): void {
    void this.load();
  }

  protected driverOf(driver: string): CarrierDriverDefinition | undefined {
    return this.drivers().find((definition) => definition.driver === driver);
  }

  protected placeholderOf(field: CarrierFieldDefinition): string {
    return this.editing()?.configured_credentials.includes(field.key) ? '••••••••' : '';
  }

  protected openNew(): void {
    this.editing.set(null);
    this.form.set(emptyCarrierForm());
    this.drawerOpen.set(true);
  }

  protected openEdit(carrier: CarrierConnection): void {
    this.editing.set(carrier);
    this.form.set(formOfCarrier(carrier));
    this.drawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  protected selectDriver(driver: string): void {
    this.form.update((value) => ({ ...value, driver, credentials: {} }));
  }

  protected patch<K extends 'code' | 'name' | 'contract_number' | 'tracking_url_template' | 'is_active'>(
    key: K,
    value: CarrierFormValue[K],
  ): void {
    this.form.update((current) => ({ ...current, [key]: value }));
  }

  protected setCredential(key: string, value: string | null): void {
    this.form.update((current) => ({ ...current, credentials: { ...current.credentials, [key]: value ?? '' } }));
  }

  protected setSender(key: string, value: string | null): void {
    this.form.update((current) => ({ ...current, sender: { ...current.sender, [key]: value ?? '' } }));
  }

  protected async save(): Promise<void> {
    if (!this.valid() || this.saving()) {
      return;
    }

    const existing = this.editing();
    const payload = buildCarrierPayload(this.form(), this.definition(), existing === null);
    this.saving.set(true);

    try {
      await firstValueFrom(
        existing === null ? this.api.createCarrier(payload) : this.api.updateCarrier(existing.id, payload),
      );
      this.drawerOpen.set(false);
      this.feedback.set({ type: 'success', key: 'CARRIER_CONN.UI.saved', text: null });
      await this.load();
    } catch (error) {
      this.feedback.set({ type: 'error', key: 'CARRIER_CONN.UI.save_error', text: errorMessageOf(error) });
    } finally {
      this.saving.set(false);
    }
  }

  protected async test(carrier: CarrierConnection): Promise<void> {
    this.testing.set(carrier.id);

    try {
      await firstValueFrom(this.api.testConnection(carrier.id));
      this.feedback.set({ type: 'success', key: 'CARRIER_CONN.UI.test_ok', text: null });
    } catch (error) {
      this.feedback.set({ type: 'error', key: 'CARRIER_CONN.UI.test_failed', text: errorMessageOf(error) });
    } finally {
      this.testing.set(null);
    }
  }

  protected openRates(carrier: CarrierConnection): void {
    this.rateTarget.set(carrier);
    this.rates.set(null);
    this.rateError.set(null);
  }

  protected closeRates(): void {
    this.rateTarget.set(null);
  }

  protected patchRate<K extends keyof CarrierRateForm>(key: K, value: CarrierRateForm[K]): void {
    this.rateForm.update((current) => ({ ...current, [key]: value }));
  }

  protected async quote(): Promise<void> {
    const carrier = this.rateTarget();

    if (carrier === null || !this.rateValid() || this.quoting()) {
      return;
    }

    this.quoting.set(true);
    this.rateError.set(null);

    try {
      const response = await firstValueFrom(this.api.quoteRates(carrier.id, buildRateRequest(this.rateForm())));
      this.rates.set(response.data);
    } catch (error) {
      this.rates.set(null);
      this.rateError.set({ type: 'error', key: 'CARRIER_CONN.RATE.error', text: errorMessageOf(error) });
    } finally {
      this.quoting.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);

    try {
      const [drivers, carriers] = await Promise.all([
        firstValueFrom(this.api.listDrivers()),
        firstValueFrom(this.api.listCarriers()),
      ]);
      this.drivers.set(drivers.data);
      this.carriers.set(carriers.data);
    } catch (error) {
      this.feedback.set({ type: 'error', key: 'CARRIER_CONN.UI.load_error', text: errorMessageOf(error) });
    } finally {
      this.loading.set(false);
    }
  }
}
