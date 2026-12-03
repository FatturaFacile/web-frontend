import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ADR_HAZARD_CLASSES,
  ADR_TUNNEL_CODES,
  AdrDriverCertificate,
  AdrVehicleProfile,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AdrEquipmentStore, AdrOutcome } from './dangerous-goods.stores';
import { isoDate, splitList } from './dangerous-goods.util';

interface DriverDraft {
  id: string | null;
  driver_name: string;
  cfp_adr_number: string;
  cfp_adr_classes: string[];
  cfp_adr_expiry_date: Date | null;
}

interface VehicleDraft {
  id: string | null;
  license_plate: string;
  has_orange_plates: boolean;
  has_adr_equipment_kit: boolean;
  adr_vehicle_certificate_expiry: Date | null;
  tunnel_permit_category: string | null;
}

const parseDate = (value: string | null): Date | null =>
  value === null ? null : new Date(`${value}T00:00:00`);

/** ADR drivers (CFP certificate with the classes it covers) and vehicles (orange plates, equipment kit, ADR certificate, tunnel permit). */
@Component({
  selector: 'app-adr-equipment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [AdrEquipmentStore],
  styleUrl: './dangerous-goods.scss',
  template: `
    <app-page-header [title]="'ADR.UI.equipment_title' | translate"></app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('ADR.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <h3 class="section-title">{{ 'ADR.UI.drivers_title' | translate }}</h3>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="new-driver"
        (click)="openDriver(null)"
      >
        {{ 'ADR.UI.add' | translate }}
      </button>
      <nz-table
        nzSize="small"
        data-test="drivers-table"
        [nzData]="store.drivers()"
        [nzShowPagination]="false"
        [nzNoResult]="'ADR.UI.empty' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'ADR.UI.driver_name' | translate }}</th>
            <th>{{ 'ADR.UI.cfp_number' | translate }}</th>
            <th>{{ 'ADR.UI.cfp_classes' | translate }}</th>
            <th>{{ 'ADR.UI.cfp_expiry' | translate }}</th>
            <th>{{ 'ADR.UI.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (driver of store.drivers(); track driver.id) {
            <tr>
              <td>{{ driver.driver_name }}</td>
              <td class="mono">{{ driver.cfp_adr_number }}</td>
              <td>{{ driver.cfp_adr_classes.join(', ') }}</td>
              <td>
                {{ driver.cfp_adr_expiry_date }}
                @if (driver.is_expired) {
                  <nz-tag nzColor="red">{{ 'ADR.UI.expired' | translate }}</nz-tag>
                }
              </td>
              <td>
                <button nz-button nzSize="small" type="button" (click)="openDriver(driver)">
                  {{ 'ADR.UI.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'ADR.UI.delete' | translate"
                  (nzOnConfirm)="removeDriver(driver)"
                >
                  {{ 'ADR.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <h3 class="section-title">{{ 'ADR.UI.vehicles_title' | translate }}</h3>
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="new-vehicle"
        (click)="openVehicle(null)"
      >
        {{ 'ADR.UI.add' | translate }}
      </button>
      <nz-table
        nzSize="small"
        data-test="vehicles-table"
        [nzData]="store.vehicles()"
        [nzShowPagination]="false"
        [nzNoResult]="'ADR.UI.empty' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'ADR.UI.plate' | translate }}</th>
            <th>{{ 'ADR.UI.orange_plates' | translate }}</th>
            <th>{{ 'ADR.UI.adr_kit' | translate }}</th>
            <th>{{ 'ADR.UI.vehicle_cert_expiry' | translate }}</th>
            <th>{{ 'ADR.UI.tunnel_permit' | translate }}</th>
            <th>{{ 'ADR.UI.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (vehicle of store.vehicles(); track vehicle.id) {
            <tr>
              <td class="mono">{{ vehicle.license_plate }}</td>
              <td>{{ (vehicle.has_orange_plates ? 'ADR.UI.yes' : 'ADR.UI.no') | translate }}</td>
              <td>
                {{ (vehicle.has_adr_equipment_kit ? 'ADR.UI.yes' : 'ADR.UI.no') | translate }}
              </td>
              <td>{{ vehicle.adr_vehicle_certificate_expiry ?? '—' }}</td>
              <td>{{ vehicle.tunnel_permit_category ?? '—' }}</td>
              <td>
                <button nz-button nzSize="small" type="button" (click)="openVehicle(vehicle)">
                  {{ 'ADR.UI.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'ADR.UI.delete' | translate"
                  (nzOnConfirm)="removeVehicle(vehicle)"
                >
                  {{ 'ADR.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="driver() !== null"
      [nzTitle]="'ADR.UI.driver_title' | translate"
      [nzOkText]="'ADR.UI.save' | translate"
      [nzCancelText]="'ADR.UI.cancel' | translate"
      [nzOkDisabled]="!driverValid()"
      (nzOnOk)="saveDriver()"
      (nzOnCancel)="driver.set(null)"
    >
      <ng-container *nzModalContent>
        @if (driver(); as d) {
          <div class="form-grid">
            <label class="field wide">
              <span>{{ 'ADR.UI.driver_name' | translate }}</span>
              <input
                nz-input
                [ngModel]="d.driver_name"
                (ngModelChange)="patchDriver({ driver_name: $event })"
              />
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.cfp_number' | translate }}</span>
              <input
                nz-input
                [ngModel]="d.cfp_adr_number"
                (ngModelChange)="patchDriver({ cfp_adr_number: $event })"
              />
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.cfp_expiry' | translate }}</span>
              <nz-date-picker
                [ngModel]="d.cfp_adr_expiry_date"
                (ngModelChange)="patchDriver({ cfp_adr_expiry_date: $event })"
              ></nz-date-picker>
            </label>
            <label class="field wide">
              <span>{{ 'ADR.UI.cfp_classes' | translate }}</span>
              <nz-select
                nzMode="tags"
                [ngModel]="d.cfp_adr_classes"
                (ngModelChange)="patchDriver({ cfp_adr_classes: $event })"
              >
                @for (value of classes; track value) {
                  <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                }
              </nz-select>
              <span class="hint">{{ 'ADR.UI.cfp_classes_hint' | translate }}</span>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="vehicle() !== null"
      [nzTitle]="'ADR.UI.vehicles_title' | translate"
      [nzOkText]="'ADR.UI.save' | translate"
      [nzCancelText]="'ADR.UI.cancel' | translate"
      [nzOkDisabled]="(vehicle()?.license_plate ?? '').trim() === ''"
      (nzOnOk)="saveVehicle()"
      (nzOnCancel)="vehicle.set(null)"
    >
      <ng-container *nzModalContent>
        @if (vehicle(); as v) {
          <div class="form-grid">
            <label class="field">
              <span>{{ 'ADR.UI.plate' | translate }}</span>
              <input
                nz-input
                [ngModel]="v.license_plate"
                (ngModelChange)="patchVehicle({ license_plate: $event })"
              />
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.vehicle_cert_expiry' | translate }}</span>
              <nz-date-picker
                [ngModel]="v.adr_vehicle_certificate_expiry"
                (ngModelChange)="patchVehicle({ adr_vehicle_certificate_expiry: $event })"
              ></nz-date-picker>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.tunnel_permit' | translate }}</span>
              <nz-select
                nzAllowClear
                [ngModel]="v.tunnel_permit_category"
                (ngModelChange)="patchVehicle({ tunnel_permit_category: $event ?? null })"
              >
                @for (value of tunnelCodes; track value) {
                  <nz-option [nzValue]="value" [nzLabel]="value"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.orange_plates' | translate }}</span>
              <nz-switch
                [ngModel]="v.has_orange_plates"
                (ngModelChange)="patchVehicle({ has_orange_plates: $event })"
              ></nz-switch>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.adr_kit' | translate }}</span>
              <nz-switch
                [ngModel]="v.has_adr_equipment_kit"
                (ngModelChange)="patchVehicle({ has_adr_equipment_kit: $event })"
              ></nz-switch>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class AdrEquipmentComponent implements OnInit {
  protected readonly store = inject(AdrEquipmentStore);

  protected readonly classes = ADR_HAZARD_CLASSES.map(
    (value) => value.split('.')[0] as string,
  ).filter((value, index, all) => all.indexOf(value) === index);
  protected readonly tunnelCodes = ADR_TUNNEL_CODES;

  protected readonly driver = signal<DriverDraft | null>(null);
  protected readonly vehicle = signal<VehicleDraft | null>(null);
  protected readonly feedback = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  protected driverValid(): boolean {
    const draft = this.driver();
    return (
      draft !== null &&
      draft.driver_name.trim() !== '' &&
      draft.cfp_adr_number.trim() !== '' &&
      draft.cfp_adr_expiry_date !== null
    );
  }

  protected openDriver(driver: AdrDriverCertificate | null): void {
    this.driver.set({
      id: driver?.id ?? null,
      driver_name: driver?.driver_name ?? '',
      cfp_adr_number: driver?.cfp_adr_number ?? '',
      cfp_adr_classes: driver?.cfp_adr_classes ?? [],
      cfp_adr_expiry_date: parseDate(driver?.cfp_adr_expiry_date ?? null),
    });
  }

  protected openVehicle(vehicle: AdrVehicleProfile | null): void {
    this.vehicle.set({
      id: vehicle?.id ?? null,
      license_plate: vehicle?.license_plate ?? '',
      has_orange_plates: vehicle?.has_orange_plates ?? false,
      has_adr_equipment_kit: vehicle?.has_adr_equipment_kit ?? false,
      adr_vehicle_certificate_expiry: parseDate(vehicle?.adr_vehicle_certificate_expiry ?? null),
      tunnel_permit_category: vehicle?.tunnel_permit_category ?? null,
    });
  }

  protected patchDriver(changes: Partial<DriverDraft>): void {
    this.driver.update((draft) => (draft === null ? draft : { ...draft, ...changes }));
  }

  protected patchVehicle(changes: Partial<VehicleDraft>): void {
    this.vehicle.update((draft) => (draft === null ? draft : { ...draft, ...changes }));
  }

  protected async saveDriver(): Promise<void> {
    const draft = this.driver();
    if (draft === null || draft.cfp_adr_expiry_date === null) {
      return;
    }
    const outcome = await this.store.saveDriver(
      {
        driver_name: draft.driver_name.trim(),
        cfp_adr_number: draft.cfp_adr_number.trim(),
        cfp_adr_classes: splitList(draft.cfp_adr_classes.join(',')),
        cfp_adr_expiry_date: isoDate(draft.cfp_adr_expiry_date),
      },
      draft.id,
    );
    if (outcome.ok) {
      this.driver.set(null);
    }
    this.report(outcome);
  }

  protected async saveVehicle(): Promise<void> {
    const draft = this.vehicle();
    if (draft === null) {
      return;
    }
    const outcome = await this.store.saveVehicle(
      {
        license_plate: draft.license_plate.trim(),
        has_orange_plates: draft.has_orange_plates,
        has_adr_equipment_kit: draft.has_adr_equipment_kit,
        adr_vehicle_certificate_expiry:
          draft.adr_vehicle_certificate_expiry === null
            ? null
            : isoDate(draft.adr_vehicle_certificate_expiry),
        tunnel_permit_category: draft.tunnel_permit_category,
      },
      draft.id,
    );
    if (outcome.ok) {
      this.vehicle.set(null);
    }
    this.report(outcome);
  }

  protected async removeDriver(driver: AdrDriverCertificate): Promise<void> {
    this.report(await this.store.removeDriver(driver.id));
  }

  protected async removeVehicle(vehicle: AdrVehicleProfile): Promise<void> {
    this.report(await this.store.removeVehicle(vehicle.id));
  }

  private report(outcome: AdrOutcome): void {
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'ADR.UI.saved', text: null }
        : { type: 'error', key: 'ADR.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }
}
