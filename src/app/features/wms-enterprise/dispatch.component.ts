import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { WeCarrierService, WeRateRow, WeShipment, WmsEnterpriseApiService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WeFeedbackComponent, WeTagComponent } from './we-shared.components';
import { WeDispatchStore, WeLookupStore } from './we.stores';
import { saveBlob, shipmentStatusColor, shipmentStatusIcon, toNumber } from './we.util';

interface ServiceForm {
  id: string | null;
  shipping_carrier_id: string | null;
  code: string;
  name: string;
  cutoff_time: string;
  volumetric_divisor: number;
  max_weight_kg: number | null;
  transit_days: number | null;
  tracking_url_template: string;
  currency: string;
  is_active: boolean;
  rate_card: WeRateRow[];
}

interface ShipmentForm {
  carrier_service_id: string | null;
  load_unit_ids: string[];
  name: string;
  address: string;
  postal_code: string;
  city: string;
  phone: string;
  destination_country: string;
  rate_zone: string;
}

const blankService = (): ServiceForm => ({
  id: null,
  shipping_carrier_id: null,
  code: '',
  name: '',
  cutoff_time: '17:00',
  volumetric_divisor: 5000,
  max_weight_kg: null,
  transit_days: null,
  tracking_url_template: '',
  currency: 'CHF',
  is_active: true,
  rate_card: [],
});

const blankShipment = (): ShipmentForm => ({
  carrier_service_id: null,
  load_unit_ids: [],
  name: '',
  address: '',
  postal_code: '',
  city: '',
  phone: '',
  destination_country: 'CH',
  rate_zone: '',
});

/** Carrier and service configuration, shipment assembly from staged load units, labels, manifests and dispatch. */
@Component({
  selector: 'app-we-dispatch',
  imports: [
    DecimalPipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    WeFeedbackComponent,
    WeTagComponent,
  ],
  styleUrl: './we.scss',
  template: `
    <app-page-header
      [title]="'WMSENT.UI.dispatch.title' | translate"
      [subtitle]="'WMSENT.UI.dispatch.subtitle' | translate"
    ></app-page-header>

    <app-we-feedback [feedback]="store.feedback()" (closed)="reload()"></app-we-feedback>

    <div class="toolbar">
      <div class="field">
        <label for="we-disp-warehouse">{{ 'WMSENT.UI.common.warehouse' | translate }}</label>
        <nz-select
          id="we-disp-warehouse"
          style="min-width: 260px"
          [ngModel]="warehouseId()"
          (ngModelChange)="warehouseId.set($event); reload()"
        >
          @for (option of lookups.warehouses(); track option.id) {
            <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </div>
      <div class="spacer"></div>
      <button nz-button (click)="reload()">
        <i class="fa-solid fa-rotate" aria-hidden="true"></i>
        {{ 'WMSENT.UI.common.refresh' | translate }}
      </button>
    </div>

    <nz-tabs>
      <nz-tab [nzTitle]="'WMSENT.UI.dispatch.shipments' | translate">
        <div class="toolbar">
          <button
            nz-button
            nzType="primary"
            (click)="openShipment()"
            [disabled]="warehouseId() === undefined || store.stagedUnits().length === 0"
          >
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            {{ 'WMSENT.UI.dispatch.newShipment' | translate }}
          </button>
          <span class="hint">{{
            'WMSENT.UI.dispatch.stagedCount' | translate: { count: store.stagedUnits().length }
          }}</span>
        </div>
        <nz-table
          #shipmentTable
          [nzData]="store.shipments()"
          [nzLoading]="store.loading()"
          nzSize="small"
          [nzPageSize]="15"
        >
          <thead>
            <tr>
              <th>{{ 'WMSENT.UI.dispatch.shipment' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.service' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.recipient' | translate }}</th>
              <th>{{ 'WMSENT.UI.common.status' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.packages' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.chargeable' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.cost' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.tracking' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (shipment of shipmentTable.data; track shipment.id) {
              <tr>
                <td>{{ shipment.shipment_number }}</td>
                <td>{{ shipment.service?.carrier?.name }} · {{ shipment.service?.name }}</td>
                <td>
                  {{ shipment.recipient?.name }}
                  <div class="hint">
                    {{ shipment.recipient?.city }} {{ shipment.destination_country }}
                  </div>
                </td>
                <td>
                  <app-we-tag
                    [value]="shipment.status"
                    [color]="color(shipment)"
                    [icon]="icon(shipment)"
                  ></app-we-tag>
                </td>
                <td>{{ shipment.parcels_count }} + {{ shipment.pallets_count }}</td>
                <td>{{ shipment.chargeable_weight_kg | number: '1.1-3' }} kg</td>
                <td>{{ shipment.estimated_cost ?? '-' }} {{ shipment.service?.currency }}</td>
                <td>
                  @if (shipment.tracking_url) {
                    <a [href]="shipment.tracking_url" target="_blank" rel="noopener noreferrer">{{
                      shipment.tracking_number
                    }}</a>
                  } @else {
                    {{ shipment.tracking_number ?? '-' }}
                  }
                </td>
                <td style="white-space: nowrap">
                  <button
                    nz-button
                    nzSize="small"
                    (click)="label(shipment, 'zpl')"
                    [disabled]="!canLabel(shipment)"
                  >
                    ZPL
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    (click)="label(shipment, 'pdf')"
                    [disabled]="!canLabel(shipment)"
                  >
                    PDF
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'WMSENT.UI.dispatch.confirmDispatch' | translate"
                    (nzOnConfirm)="dispatch(shipment)"
                    [disabled]="!canDispatch(shipment) || store.busy()"
                  >
                    {{ 'WMSENT.UI.dispatch.dispatch' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    (click)="cancel(shipment)"
                    [disabled]="!canCancel(shipment) || store.busy()"
                  >
                    {{ 'WMSENT.UI.common.cancel' | translate }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="9" class="hint">{{ 'WMSENT.UI.dispatch.noShipments' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'WMSENT.UI.dispatch.manifests' | translate">
        <div class="toolbar">
          <div class="field">
            <label for="we-disp-carrier">{{ 'WMSENT.UI.dispatch.carrier' | translate }}</label>
            <nz-select
              id="we-disp-carrier"
              style="min-width: 240px"
              [ngModel]="manifestCarrier()"
              (ngModelChange)="manifestCarrier.set($event)"
            >
              @for (option of lookups.carriers(); track option.id) {
                <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </div>
          <button
            nz-button
            nzType="primary"
            nz-popconfirm
            [nzPopconfirmTitle]="'WMSENT.UI.dispatch.confirmClose' | translate"
            (nzOnConfirm)="closeManifest()"
            [disabled]="
              warehouseId() === undefined || manifestCarrier() === undefined || store.busy()
            "
          >
            <i class="fa-solid fa-clipboard-check" aria-hidden="true"></i>
            {{ 'WMSENT.UI.dispatch.closeManifest' | translate }}
          </button>
        </div>
        <nz-table #manifestTable [nzData]="store.manifests()" nzSize="small" [nzPageSize]="15">
          <thead>
            <tr>
              <th>{{ 'WMSENT.UI.dispatch.manifest' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.carrier' | translate }}</th>
              <th>{{ 'WMSENT.UI.common.date' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.shipments' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.packages' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.weight' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (manifest of manifestTable.data; track manifest.id) {
              <tr>
                <td>{{ manifest.manifest_number }}</td>
                <td>{{ manifest.carrier?.name }}</td>
                <td>{{ manifest.manifest_date }}</td>
                <td>{{ manifest.shipments_count }}</td>
                <td>{{ manifest.parcels_count }}</td>
                <td>{{ manifest.total_weight_kg | number: '1.1-3' }} kg</td>
                <td style="white-space: nowrap">
                  <button
                    nz-button
                    nzSize="small"
                    (click)="print(manifest.id, manifest.manifest_number)"
                  >
                    PDF
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'WMSENT.UI.dispatch.confirmDispatchAll' | translate"
                    (nzOnConfirm)="dispatchManifest(manifest.id)"
                    [disabled]="store.busy()"
                  >
                    {{ 'WMSENT.UI.dispatch.dispatchAll' | translate }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="hint">{{ 'WMSENT.UI.dispatch.noManifests' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'WMSENT.UI.dispatch.services' | translate">
        <div class="toolbar">
          <button nz-button nzType="primary" (click)="openService(null)">
            <i class="fa-solid fa-plus" aria-hidden="true"></i>
            {{ 'WMSENT.UI.dispatch.newService' | translate }}
          </button>
        </div>
        <nz-table #serviceTable [nzData]="store.services()" nzSize="small" [nzPageSize]="15">
          <thead>
            <tr>
              <th>{{ 'WMSENT.UI.dispatch.carrier' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.service' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.cutoff' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.divisor' | translate }}</th>
              <th>{{ 'WMSENT.UI.dispatch.rates' | translate }}</th>
              <th>{{ 'WMSENT.UI.common.status' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (service of serviceTable.data; track service.id) {
              <tr>
                <td>{{ service.carrier?.name }}</td>
                <td>{{ service.code }} · {{ service.name }}</td>
                <td>{{ service.cutoff_time ?? '-' }}</td>
                <td>{{ service.volumetric_divisor }}</td>
                <td>{{ service.rate_card.length }}</td>
                <td>
                  <app-we-tag
                    [value]="service.is_active ? 'active' : 'inactive'"
                    [color]="service.is_active ? 'success' : 'default'"
                    [icon]="
                      service.is_active ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-pause'
                    "
                  ></app-we-tag>
                </td>
                <td style="white-space: nowrap">
                  <button nz-button nzSize="small" (click)="openService(service)">
                    {{ 'WMSENT.UI.common.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'WMSENT.UI.dispatch.confirmDeleteService' | translate"
                    (nzOnConfirm)="store.deleteService(service.id)"
                  >
                    {{ 'WMSENT.UI.common.delete' | translate }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="7" class="hint">{{ 'WMSENT.UI.dispatch.noServices' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      [nzVisible]="shipmentOpen()"
      [nzTitle]="'WMSENT.UI.dispatch.newShipment' | translate"
      [nzWidth]="720"
      [nzOkText]="'WMSENT.UI.common.save' | translate"
      [nzCancelText]="'WMSENT.UI.common.cancel' | translate"
      [nzOkDisabled]="!shipmentReady()"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="shipmentOpen.set(false)"
      (nzOnOk)="submitShipment()"
    >
      <ng-container *nzModalContent>
        <div class="form-grid">
          <div class="field">
            <label for="we-ship-service">{{ 'WMSENT.UI.dispatch.service' | translate }}</label>
            <nz-select id="we-ship-service" [(ngModel)]="shipment.carrier_service_id">
              @for (service of store.activeServices(); track service.id) {
                <nz-option
                  [nzValue]="service.id"
                  [nzLabel]="(service.carrier?.name ?? '') + ' · ' + service.name"
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field" style="grid-column: 1 / -1">
            <label for="we-ship-units">{{ 'WMSENT.UI.dispatch.stagedUnits' | translate }}</label>
            <nz-select id="we-ship-units" nzMode="multiple" [(ngModel)]="shipment.load_unit_ids">
              @for (unit of store.stagedUnits(); track unit.id) {
                <nz-option
                  [nzValue]="unit.id"
                  [nzLabel]="
                    unit.lpn +
                    ' · ' +
                    unit.sscc +
                    ' · ' +
                    (unit.metrics?.gross_weight_kg ?? '0') +
                    ' kg'
                  "
                ></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="we-ship-name">{{ 'WMSENT.UI.dispatch.recipient' | translate }}</label>
            <input id="we-ship-name" nz-input [(ngModel)]="shipment.name" maxlength="150" />
          </div>
          <div class="field">
            <label for="we-ship-address">{{ 'WMSENT.UI.dispatch.address' | translate }}</label>
            <input id="we-ship-address" nz-input [(ngModel)]="shipment.address" maxlength="255" />
          </div>
          <div class="field">
            <label for="we-ship-zip">{{ 'WMSENT.UI.dispatch.postalCode' | translate }}</label>
            <input id="we-ship-zip" nz-input [(ngModel)]="shipment.postal_code" maxlength="20" />
          </div>
          <div class="field">
            <label for="we-ship-city">{{ 'WMSENT.UI.dispatch.city' | translate }}</label>
            <input id="we-ship-city" nz-input [(ngModel)]="shipment.city" maxlength="100" />
          </div>
          <div class="field">
            <label for="we-ship-country">{{ 'WMSENT.UI.dispatch.country' | translate }}</label>
            <input
              id="we-ship-country"
              nz-input
              [(ngModel)]="shipment.destination_country"
              maxlength="2"
            />
          </div>
          <div class="field">
            <label for="we-ship-zone">{{ 'WMSENT.UI.dispatch.rateZone' | translate }}</label>
            <input id="we-ship-zone" nz-input [(ngModel)]="shipment.rate_zone" maxlength="40" />
          </div>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="serviceOpen()"
      [nzTitle]="'WMSENT.UI.dispatch.service' | translate"
      [nzWidth]="720"
      [nzOkText]="'WMSENT.UI.common.save' | translate"
      [nzCancelText]="'WMSENT.UI.common.cancel' | translate"
      [nzOkDisabled]="!serviceReady()"
      [nzOkLoading]="store.busy()"
      (nzOnCancel)="serviceOpen.set(false)"
      (nzOnOk)="submitService()"
    >
      <ng-container *nzModalContent>
        <div class="form-grid">
          <div class="field">
            <label for="we-svc-carrier">{{ 'WMSENT.UI.dispatch.carrier' | translate }}</label>
            <nz-select
              id="we-svc-carrier"
              [(ngModel)]="service.shipping_carrier_id"
              [nzDisabled]="service.id !== null"
            >
              @for (option of lookups.carriers(); track option.id) {
                <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="we-svc-code">{{ 'WMSENT.UI.dispatch.code' | translate }}</label>
            <input id="we-svc-code" nz-input [(ngModel)]="service.code" maxlength="40" />
          </div>
          <div class="field">
            <label for="we-svc-name">{{ 'WMSENT.UI.dispatch.name' | translate }}</label>
            <input id="we-svc-name" nz-input [(ngModel)]="service.name" maxlength="120" />
          </div>
          <div class="field">
            <label for="we-svc-cutoff">{{ 'WMSENT.UI.dispatch.cutoff' | translate }}</label>
            <input id="we-svc-cutoff" nz-input type="time" [(ngModel)]="service.cutoff_time" />
          </div>
          <div class="field">
            <label for="we-svc-divisor">{{ 'WMSENT.UI.dispatch.divisor' | translate }}</label>
            <nz-input-number
              id="we-svc-divisor"
              [(ngModel)]="service.volumetric_divisor"
              [nzMin]="1000"
              [nzMax]="20000"
              [nzPrecision]="0"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="we-svc-max">{{ 'WMSENT.UI.dispatch.maxWeight' | translate }}</label>
            <nz-input-number
              id="we-svc-max"
              [(ngModel)]="service.max_weight_kg"
              [nzMin]="0"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="we-svc-days">{{ 'WMSENT.UI.dispatch.transitDays' | translate }}</label>
            <nz-input-number
              id="we-svc-days"
              [(ngModel)]="service.transit_days"
              [nzMin]="0"
              [nzPrecision]="0"
            ></nz-input-number>
          </div>
          <div class="field">
            <label for="we-svc-currency">{{ 'WMSENT.UI.dispatch.currency' | translate }}</label>
            <input id="we-svc-currency" nz-input [(ngModel)]="service.currency" maxlength="3" />
          </div>
          <div class="field" style="grid-column: 1 / -1">
            <label for="we-svc-url">{{ 'WMSENT.UI.dispatch.trackingUrl' | translate }}</label>
            <input
              id="we-svc-url"
              nz-input
              [(ngModel)]="service.tracking_url_template"
              maxlength="255"
              placeholder="https://carrier.example/track/{tracking_number}"
            />
          </div>
          <div class="field">
            <label for="we-svc-active">{{ 'WMSENT.UI.dispatch.active' | translate }}</label>
            <nz-switch id="we-svc-active" [(ngModel)]="service.is_active"></nz-switch>
          </div>
        </div>

        <h4 class="section-title">{{ 'WMSENT.UI.dispatch.rates' | translate }}</h4>
        @for (row of service.rate_card; track $index) {
          <div class="toolbar" style="margin-bottom: 8px">
            <div class="field">
              <label [for]="'we-rate-zone-' + $index">{{
                'WMSENT.UI.dispatch.zone' | translate
              }}</label>
              <input
                [id]="'we-rate-zone-' + $index"
                nz-input
                [(ngModel)]="row.zone"
                maxlength="40"
              />
            </div>
            <div class="field">
              <label [for]="'we-rate-weight-' + $index">{{
                'WMSENT.UI.dispatch.upToKg' | translate
              }}</label>
              <nz-input-number
                [nzId]="'we-rate-weight-' + $index"
                [(ngModel)]="row.max_weight_kg"
                [nzMin]="0"
              ></nz-input-number>
            </div>
            <div class="field">
              <label [for]="'we-rate-price-' + $index">{{
                'WMSENT.UI.dispatch.price' | translate
              }}</label>
              <nz-input-number
                [nzId]="'we-rate-price-' + $index"
                [(ngModel)]="row.price"
                [nzMin]="0"
                [nzPrecision]="2"
              ></nz-input-number>
            </div>
            <button
              nz-button
              nzDanger
              type="button"
              (click)="removeRate($index)"
              [attr.aria-label]="'WMSENT.UI.common.delete' | translate"
            >
              <i class="fa-solid fa-trash" aria-hidden="true"></i>
            </button>
          </div>
        }
        <button nz-button type="button" (click)="addRate()">
          <i class="fa-solid fa-plus" aria-hidden="true"></i>
          {{ 'WMSENT.UI.dispatch.addRate' | translate }}
        </button>
      </ng-container>
    </nz-modal>
  `,
})
export class DispatchComponent implements OnInit {
  protected readonly store = inject(WeDispatchStore);
  protected readonly lookups = inject(WeLookupStore);
  private readonly api = inject(WmsEnterpriseApiService);

  protected readonly warehouseId = signal<string | undefined>(undefined);
  protected readonly manifestCarrier = signal<string | undefined>(undefined);

  protected readonly shipmentOpen = signal(false);
  protected shipment: ShipmentForm = blankShipment();
  protected readonly serviceOpen = signal(false);
  protected service: ServiceForm = blankService();

  ngOnInit(): void {
    void this.lookups.load().then(() => {
      const first = this.lookups.warehouses()[0];
      if (first !== undefined && this.warehouseId() === undefined) {
        this.warehouseId.set(first.id);
      }
      this.reload();
    });
  }

  protected reload(): void {
    void this.store.loadAll(this.warehouseId());
  }

  protected color(shipment: WeShipment): string {
    return shipmentStatusColor(shipment.status);
  }

  protected icon(shipment: WeShipment): string {
    return shipmentStatusIcon(shipment.status);
  }

  protected canLabel(shipment: WeShipment): boolean {
    return ['draft', 'labelled', 'manifested'].includes(shipment.status);
  }

  protected canDispatch(shipment: WeShipment): boolean {
    return ['labelled', 'manifested'].includes(shipment.status);
  }

  protected canCancel(shipment: WeShipment): boolean {
    return ['draft', 'labelled'].includes(shipment.status) && shipment.manifest_id === null;
  }

  // --- Shipments ---

  protected openShipment(): void {
    this.shipment = blankShipment();
    this.shipmentOpen.set(true);
  }

  protected shipmentReady(): boolean {
    const form = this.shipment;
    return (
      form.carrier_service_id !== null &&
      form.load_unit_ids.length > 0 &&
      form.name.trim() !== '' &&
      form.address.trim() !== '' &&
      form.postal_code.trim() !== '' &&
      form.city.trim() !== '' &&
      form.destination_country.trim().length === 2
    );
  }

  protected async submitShipment(): Promise<void> {
    const form = this.shipment;
    const warehouseId = this.warehouseId();
    if (warehouseId === undefined || form.carrier_service_id === null) {
      return;
    }
    const created = await this.store.createShipment({
      warehouse_id: warehouseId,
      carrier_service_id: form.carrier_service_id,
      load_unit_ids: form.load_unit_ids,
      recipient: {
        name: form.name.trim(),
        address: form.address.trim(),
        postal_code: form.postal_code.trim(),
        city: form.city.trim(),
        phone: form.phone.trim() || null,
      },
      destination_country: form.destination_country.trim().toUpperCase(),
      rate_zone: form.rate_zone.trim() || null,
    });
    if (created !== null) {
      this.shipmentOpen.set(false);
      this.reload();
    }
  }

  protected async label(shipment: WeShipment, format: 'zpl' | 'pdf'): Promise<void> {
    const blob = await firstValueFrom(this.api.downloadShipmentLabel(shipment.id, format));
    saveBlob(blob, `${shipment.shipment_number}.${format}`);
    await this.store.refreshShipment(shipment.id);
  }

  protected async dispatch(shipment: WeShipment): Promise<void> {
    await this.store.dispatchShipment(shipment.id);
    this.reload();
  }

  protected async cancel(shipment: WeShipment): Promise<void> {
    await this.store.cancelShipment(shipment.id);
    this.reload();
  }

  // --- Manifests ---

  protected async closeManifest(): Promise<void> {
    const warehouseId = this.warehouseId();
    const carrierId = this.manifestCarrier();
    if (warehouseId === undefined || carrierId === undefined) {
      return;
    }
    await this.store.closeManifest(warehouseId, carrierId);
    this.reload();
  }

  protected async print(id: string, number: string): Promise<void> {
    saveBlob(await firstValueFrom(this.api.downloadManifest(id)), `${number}.pdf`);
  }

  protected async dispatchManifest(id: string): Promise<void> {
    await this.store.dispatchManifest(id);
    this.reload();
  }

  // --- Services ---

  protected openService(service: WeCarrierService | null): void {
    this.service =
      service === null
        ? blankService()
        : {
            id: service.id,
            shipping_carrier_id: service.shipping_carrier_id,
            code: service.code,
            name: service.name,
            cutoff_time: service.cutoff_time ?? '',
            volumetric_divisor: service.volumetric_divisor,
            max_weight_kg: toNumber(service.max_weight_kg),
            transit_days: service.transit_days,
            tracking_url_template: service.tracking_url_template ?? '',
            currency: service.currency,
            is_active: service.is_active,
            rate_card: service.rate_card.map((row) => ({ ...row })),
          };
    this.serviceOpen.set(true);
  }

  protected addRate(): void {
    this.service.rate_card = [...this.service.rate_card, { zone: '', max_weight_kg: 30, price: 0 }];
  }

  protected removeRate(index: number): void {
    this.service.rate_card = this.service.rate_card.filter((_, position) => position !== index);
  }

  protected serviceReady(): boolean {
    const form = this.service;
    return (
      form.shipping_carrier_id !== null &&
      form.code.trim() !== '' &&
      form.name.trim() !== '' &&
      form.currency.trim().length === 3 &&
      form.rate_card.every((row) => row.zone.trim() !== '' && row.max_weight_kg > 0)
    );
  }

  protected async submitService(): Promise<void> {
    const form = this.service;
    const saved = await this.store.saveService(
      {
        ...(form.id === null && form.shipping_carrier_id !== null
          ? { shipping_carrier_id: form.shipping_carrier_id }
          : {}),
        code: form.code.trim(),
        name: form.name.trim(),
        cutoff_time: form.cutoff_time || null,
        volumetric_divisor: form.volumetric_divisor,
        max_weight_kg: toNumber(form.max_weight_kg),
        transit_days: toNumber(form.transit_days),
        tracking_url_template: form.tracking_url_template.trim() || null,
        currency: form.currency.trim().toUpperCase(),
        is_active: form.is_active,
        rate_card: form.rate_card,
      },
      form.id ?? undefined,
    );
    if (saved !== null) {
      this.serviceOpen.set(false);
    }
  }
}
