import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FiscalPrintersApiService,
  FP_COUNTRIES,
  FP_DEVICE_STATUSES,
  FpCountry,
  FpDevice,
  FpDeviceStatus,
  FpDeviceStatusReport,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { FpDeviceDrawerComponent } from './fp-device-drawer.component';
import { deviceStatusColor } from './fiscal-printers.util';

/**
 * Fiscal printers and EFT/POS devices: the configured devices with the live status, the connection test, the status check,
 * the daily Z closure and the create / edit drawer.
 */
@Component({
  selector: 'app-fp-devices',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    FpDeviceDrawerComponent,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'PAGE_TITLE.FISCAL_PRINTERS_DEVICES' | translate" />

    <nz-card>
      <div class="fp-toolbar">
        <input
          nz-input
          class="fp-search"
          [placeholder]="'FISCAL_PRINTERS.FILTER.search' | translate"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="load()"
        />
        <nz-select
          class="fp-filter"
          nzAllowClear
          [nzPlaceHolder]="'FISCAL_PRINTERS.F.country_code' | translate"
          [ngModel]="country()"
          (ngModelChange)="country.set($event ?? ''); load()"
        >
          @for (code of countries; track code) {
            <nz-option [nzValue]="code" [nzLabel]="'FISCAL_PRINTERS.V.' + code | translate" />
          }
        </nz-select>
        <nz-select
          class="fp-filter"
          nzAllowClear
          [nzPlaceHolder]="'FISCAL_PRINTERS.F.status' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? ''); load()"
        >
          @for (value of statuses; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'FISCAL_PRINTERS.V.' + value | translate" />
          }
        </nz-select>
        <a nz-button routerLink="../closures">{{ 'NAV.FISCAL_PRINTERS_CLOSURES' | translate }}</a>
        <a nz-button routerLink="../receipts">{{ 'NAV.FISCAL_PRINTERS_RECEIPTS' | translate }}</a>
        <button nz-button nzType="primary" type="button" (click)="openDrawer(null)">
          {{ 'FISCAL_PRINTERS.DEVICE.create' | translate }}
        </button>
      </div>

      <nz-table
        #table
        [nzData]="devices()"
        [nzLoading]="loading()"
        nzSize="middle"
        [nzShowPagination]="false"
      >
        <thead>
          <tr>
            <th>{{ 'FISCAL_PRINTERS.F.name' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.country_code' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.driver_protocol' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.matricola_rt' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.endpoint' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.status' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.last_z_closure_at' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (device of table.data; track device.id) {
            <tr>
              <td>{{ device.name }}</td>
              <td>
                <nz-tag [nzColor]="device.country_code === 'IT' ? 'green' : 'red'">
                  {{ device.country_code }}
                </nz-tag>
              </td>
              <td>
                <nz-tag>{{ 'FISCAL_PRINTERS.V.' + device.driver_protocol | translate }}</nz-tag>
              </td>
              <td>{{ device.matricola_rt ?? '–' }}</td>
              <td>
                {{ device.ip_address_or_serial_port }}{{ device.port ? ':' + device.port : '' }}
              </td>
              <td>
                <nz-tag [nzColor]="color(device.status)">
                  <nz-badge
                    nzStatus="processing"
                    [nzText]="'FISCAL_PRINTERS.V.' + device.status | translate"
                  />
                </nz-tag>
              </td>
              <td>
                {{ device.last_z_closure_at ? (device.last_z_closure_at | date: 'short') : '–' }}
              </td>
              <td class="fp-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [nzLoading]="busy() === device.id + ':test'"
                  (click)="test(device)"
                >
                  {{ 'FISCAL_PRINTERS.BTN.test_connection' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [nzLoading]="busy() === device.id + ':status'"
                  (click)="check(device)"
                >
                  {{ 'FISCAL_PRINTERS.BTN.check_status' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'FISCAL_PRINTERS.CONFIRM.z_closure' | translate"
                  [nzLoading]="busy() === device.id + ':z'"
                  (nzOnConfirm)="zClosure(device)"
                >
                  {{ 'FISCAL_PRINTERS.BTN.z_closure' | translate }}
                </button>
                <button nz-button nzSize="small" type="button" (click)="openDrawer(device)">
                  {{ 'FISCAL_PRINTERS.BTN.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'FISCAL_PRINTERS.CONFIRM.delete' | translate"
                  (nzOnConfirm)="remove(device)"
                >
                  {{ 'FISCAL_PRINTERS.BTN.delete' | translate }}
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="8">{{ 'FISCAL_PRINTERS.DEVICE.empty' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <app-fp-device-drawer
      [visible]="drawerOpen()"
      [device]="editing()"
      (closed)="drawerOpen.set(false)"
      (saved)="onSaved()"
    />

    <nz-modal
      [nzVisible]="report() !== null"
      [nzTitle]="'FISCAL_PRINTERS.DEVICE.status_report' | translate"
      [nzFooter]="null"
      (nzOnCancel)="report.set(null)"
    >
      <ng-container *nzModalContent>
        @if (report(); as current) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.F.status' | translate">
              <nz-tag [nzColor]="color(current.status)">{{
                'FISCAL_PRINTERS.V.' + current.status | translate
              }}</nz-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.STATUS.firmware' | translate">
              {{ current.firmware_version ?? '–' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.STATUS.memory' | translate">
              {{ current.fiscal_memory_used_percent ?? '–' }}%
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.STATUS.paper' | translate">
              {{
                (current.paper_ok
                  ? 'FISCAL_PRINTERS.STATUS.paper_ok'
                  : 'FISCAL_PRINTERS.STATUS.paper_out'
                ) | translate
              }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.STATUS.z_required' | translate">
              {{
                (current.z_closure_required
                  ? 'FISCAL_PRINTERS.STATUS.yes'
                  : 'FISCAL_PRINTERS.STATUS.no'
                ) | translate
              }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.STATUS.pending_dates' | translate">
              {{ current.pending_z_closure_dates.join(', ') || '–' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.STATUS.transport' | translate">
              {{ 'FISCAL_PRINTERS.V.' + current.transport | translate }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.STATUS.checked_at' | translate">
              {{ current.checked_at | date: 'medium' }}
            </nz-descriptions-item>
          </nz-descriptions>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .fp-toolbar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 16px;
      align-items: center;
    }
    .fp-search {
      max-width: 260px;
    }
    .fp-filter {
      min-width: 170px;
    }
    .fp-actions {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }
  `,
})
export class FpDevicesComponent implements OnInit {
  private readonly api = inject(FiscalPrintersApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly countries = FP_COUNTRIES;
  readonly statuses = FP_DEVICE_STATUSES;

  readonly devices = signal<FpDevice[]>([]);
  readonly loading = signal(false);
  readonly busy = signal<string | null>(null);
  readonly query = signal('');
  readonly country = signal<FpCountry | ''>('');
  readonly status = signal<FpDeviceStatus | ''>('');
  readonly drawerOpen = signal(false);
  readonly editing = signal<FpDevice | null>(null);
  readonly report = signal<FpDeviceStatusReport | null>(null);

  ngOnInit(): void {
    this.load();
  }

  color(status: FpDeviceStatus): string {
    return deviceStatusColor(status);
  }

  load(): void {
    this.loading.set(true);
    this.api
      .listDevices({
        q: this.query(),
        country_code: this.country(),
        status: this.status(),
        per_page: 100,
      })
      .subscribe({
        next: (response) => {
          this.devices.set(response.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  openDrawer(device: FpDevice | null): void {
    this.editing.set(device);
    this.drawerOpen.set(true);
  }

  onSaved(): void {
    this.drawerOpen.set(false);
    this.load();
  }

  test(device: FpDevice): void {
    this.busy.set(`${device.id}:test`);
    this.api.testConnection(device.id).subscribe({
      next: (response) => {
        this.busy.set(null);
        const result = response.data;
        const text = this.translate.instant(
          result.reachable
            ? 'FISCAL_PRINTERS.MSG.connection_ok'
            : 'FISCAL_PRINTERS.MSG.connection_failed',
        );

        if (result.reachable) {
          this.message.success(`${text} (${result.latency_ms ?? 0} ms) ${result.message}`);
        } else {
          this.message.error(`${text} ${result.message}`);
        }
        this.load();
      },
      error: () => this.busy.set(null),
    });
  }

  check(device: FpDevice): void {
    this.busy.set(`${device.id}:status`);
    this.api.getDeviceStatus(device.id).subscribe({
      next: (response) => {
        this.busy.set(null);
        this.report.set(response.data);
        this.load();
      },
      error: () => this.busy.set(null),
    });
  }

  zClosure(device: FpDevice): void {
    this.busy.set(`${device.id}:z`);
    this.api.executeZClosure(device.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.message.success(this.translate.instant('FISCAL_PRINTERS.MSG.z_closure_done'));
        this.load();
      },
      error: () => this.busy.set(null),
    });
  }

  remove(device: FpDevice): void {
    this.api.deleteDevice(device.id).subscribe({
      next: () => {
        this.message.success(this.translate.instant('FISCAL_PRINTERS.MSG.device_deleted'));
        this.load();
      },
    });
  }
}
