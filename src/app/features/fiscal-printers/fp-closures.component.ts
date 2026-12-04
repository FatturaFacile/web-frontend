import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FiscalPrintersApiService,
  FP_CLOSURE_STATUSES,
  FpClosure,
  FpClosureKpis,
  FpClosureStatus,
  FpDevice,
  TranslateService,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { closureStatusColor, saveBlob, todayIso } from './fiscal-printers.util';
import { FpVatTableComponent } from './fp-shared.components';

/**
 * Daily corrispettivi and Z closures ledger: totals of the filtered closures, the status of the transmission to the Agenzia delle
 * Entrate, the VAT breakdown, the links to the corrispettivi register and the Prima Nota entry, the XML download, the retry of a
 * transmission and the manual run of a daily Z closure.
 */
@Component({
  selector: 'app-fp-closures',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    FpVatTableComponent,
    MoneyPipe,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'PAGE_TITLE.FISCAL_PRINTERS_CLOSURES' | translate" />

    <div class="fp-kpis">
      <nz-card>
        <nz-statistic
          [nzTitle]="'FISCAL_PRINTERS.KPI.total_cash' | translate"
          [nzValue]="(kpis().total_cash | money) || ''"
        />
      </nz-card>
      <nz-card>
        <nz-statistic
          [nzTitle]="'FISCAL_PRINTERS.KPI.total_electronic' | translate"
          [nzValue]="(kpis().total_electronic | money) || ''"
        />
      </nz-card>
      <nz-card>
        <nz-statistic
          [nzTitle]="'FISCAL_PRINTERS.KPI.pending_transmissions' | translate"
          [nzValue]="kpis().pending_transmissions"
        />
      </nz-card>
      <nz-card>
        <nz-statistic
          [nzTitle]="'FISCAL_PRINTERS.KPI.total_vat' | translate"
          [nzValue]="(kpis().total_vat | money) || ''"
        />
      </nz-card>
    </div>

    <nz-card>
      <div class="fp-toolbar">
        <input
          nz-input
          type="date"
          class="fp-date"
          [ngModel]="from()"
          (ngModelChange)="from.set($event); reload()"
          [attr.aria-label]="'FISCAL_PRINTERS.FILTER.from' | translate"
        />
        <input
          nz-input
          type="date"
          class="fp-date"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); reload()"
          [attr.aria-label]="'FISCAL_PRINTERS.FILTER.to' | translate"
        />
        <nz-select
          class="fp-filter"
          nzAllowClear
          [nzPlaceHolder]="'FISCAL_PRINTERS.F.device' | translate"
          [ngModel]="deviceId() || null"
          (ngModelChange)="deviceId.set($event ?? ''); reload()"
        >
          @for (device of devices(); track device.id) {
            <nz-option [nzValue]="device.id" [nzLabel]="device.name" />
          }
        </nz-select>
        <nz-select
          class="fp-filter"
          nzAllowClear
          [nzPlaceHolder]="'FISCAL_PRINTERS.F.transmission_status' | translate"
          [ngModel]="status() || null"
          (ngModelChange)="status.set($event ?? ''); reload()"
        >
          @for (value of statuses; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'FISCAL_PRINTERS.V.' + value | translate" />
          }
        </nz-select>
        <a nz-button routerLink="../devices">{{ 'NAV.FISCAL_PRINTERS_DEVICES' | translate }}</a>
        <button nz-button nzType="primary" type="button" (click)="openRun()">
          {{ 'FISCAL_PRINTERS.BTN.run_z_closure' | translate }}
        </button>
      </div>

      <nz-table
        #table
        [nzData]="closures()"
        [nzLoading]="loading()"
        [nzFrontPagination]="false"
        [nzTotal]="total()"
        [nzPageIndex]="page()"
        [nzPageSize]="perPage"
        (nzPageIndexChange)="changePage($event)"
        nzSize="middle"
      >
        <thead>
          <tr>
            <th></th>
            <th>{{ 'FISCAL_PRINTERS.F.closure_date' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.device' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.z_report_number' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.receipts_count' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.total_cash' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.total_electronic' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.total_amount' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.transmission_status' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.accounting' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (closure of table.data; track closure.id) {
            <tr>
              <td
                [nzExpand]="isExpanded(closure.id)"
                (nzExpandChange)="toggle(closure.id, $event)"
              ></td>
              <td>{{ closure.closure_date | date: 'mediumDate' }}</td>
              <td>{{ closure.device?.name ?? '–' }}</td>
              <td>{{ closure.z_report_number }}</td>
              <td>
                {{ closure.receipts_count }}
                <small>({{ closure.voids_count }} / {{ closure.returns_count }})</small>
              </td>
              <td>{{ closure.total_cash | money: currencyOf(closure) }}</td>
              <td>{{ closure.total_electronic_payment | money: currencyOf(closure) }}</td>
              <td>{{ closure.total_amount | money: currencyOf(closure) }}</td>
              <td>
                <nz-tag [nzColor]="color(closure.transmission_status)">
                  {{ 'FISCAL_PRINTERS.V.' + closure.transmission_status | translate }}
                </nz-tag>
              </td>
              <td>
                @if (closure.corrispettivi_register_entry_id) {
                  <a [routerLink]="['/retail']">
                    {{ 'FISCAL_PRINTERS.LINK.register' | translate }}
                  </a>
                }
                @if (closure.journal_entry_id) {
                  <a
                    [routerLink]="['/general-ledger/journals']"
                    [queryParams]="{ entry: closure.journal_entry_id }"
                  >
                    {{ 'FISCAL_PRINTERS.LINK.journal' | translate }}
                  </a>
                }
              </td>
              <td class="fp-actions">
                <button nz-button nzSize="small" type="button" (click)="download(closure)">
                  {{ 'FISCAL_PRINTERS.BTN.download_xml' | translate }}
                </button>
                @if (
                  closure.transmission_status === 'Pending' ||
                  closure.transmission_status === 'Rejected'
                ) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [nzLoading]="busy() === closure.id"
                    (click)="retry(closure)"
                  >
                    {{ 'FISCAL_PRINTERS.BTN.retry_transmission' | translate }}
                  </button>
                }
              </td>
            </tr>
            <tr [nzExpand]="isExpanded(closure.id)">
              <td colspan="11">
                <app-fp-vat-table
                  [lines]="closure.total_vat_breakdown"
                  [currency]="currencyOf(closure)"
                />
                @if (closure.rejection_reason) {
                  <p class="fp-rejection">
                    {{ 'FISCAL_PRINTERS.F.rejection_reason' | translate }}:
                    {{ closure.rejection_reason }}
                  </p>
                }
                @if (closure.ade_transmission_id) {
                  <p>
                    {{ 'FISCAL_PRINTERS.F.ade_transmission_id' | translate }}:
                    {{ closure.ade_transmission_id }}
                  </p>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="11">{{ 'FISCAL_PRINTERS.CLOSURE.empty' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-modal
      [nzVisible]="runOpen()"
      [nzTitle]="'FISCAL_PRINTERS.BTN.run_z_closure' | translate"
      [nzOkText]="'FISCAL_PRINTERS.BTN.run' | translate"
      [nzCancelText]="'FISCAL_PRINTERS.BTN.cancel' | translate"
      [nzOkDisabled]="runDevice() === ''"
      [nzOkLoading]="running()"
      (nzOnOk)="run()"
      (nzOnCancel)="runOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'FISCAL_PRINTERS.CLOSURE.run_hint' | translate }}</p>
        <nz-select
          class="fp-run-field"
          [nzPlaceHolder]="'FISCAL_PRINTERS.F.device' | translate"
          [ngModel]="runDevice() || null"
          (ngModelChange)="runDevice.set($event ?? '')"
        >
          @for (device of devices(); track device.id) {
            <nz-option [nzValue]="device.id" [nzLabel]="device.name" />
          }
        </nz-select>
        <input
          nz-input
          type="date"
          class="fp-run-field"
          [max]="today"
          [ngModel]="runDate()"
          (ngModelChange)="runDate.set($event)"
        />
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .fp-kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }
    .fp-toolbar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 16px;
      align-items: center;
    }
    .fp-date {
      max-width: 160px;
    }
    .fp-filter {
      min-width: 180px;
    }
    .fp-actions {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
    }
    .fp-run-field {
      display: block;
      width: 100%;
      margin-bottom: 12px;
    }
    .fp-rejection {
      color: #cf1322;
    }
    td a + a {
      margin-left: 8px;
    }
  `,
})
export class FpClosuresComponent implements OnInit {
  private readonly api = inject(FiscalPrintersApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly statuses = FP_CLOSURE_STATUSES;
  readonly perPage = 25;
  readonly today = todayIso();

  readonly closures = signal<FpClosure[]>([]);
  readonly devices = signal<FpDevice[]>([]);
  readonly kpiValues = signal<FpClosureKpis | null>(null);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly busy = signal<string | null>(null);
  readonly expanded = signal<ReadonlySet<string>>(new Set());

  readonly from = signal('');
  readonly to = signal('');
  readonly deviceId = signal('');
  readonly status = signal<FpClosureStatus | ''>('');

  readonly runOpen = signal(false);
  readonly runDevice = signal('');
  readonly runDate = signal(todayIso());
  readonly running = signal(false);

  readonly kpis = computed<FpClosureKpis>(
    () =>
      this.kpiValues() ?? {
        total_cash: '0.00',
        total_electronic: '0.00',
        total_amount: '0.00',
        total_vat: '0.00',
        pending_transmissions: 0,
      },
  );

  ngOnInit(): void {
    this.api
      .listDevices({ per_page: 100 })
      .subscribe({ next: (response) => this.devices.set(response.data) });
    this.reload();
  }

  color(status: FpClosureStatus): string {
    return closureStatusColor(status);
  }

  /** Italian closures are in EUR, Swiss ones in CHF. */
  currencyOf(closure: FpClosure): string {
    const country = this.devices().find(
      (device) => device.id === closure.fiscal_device_id,
    )?.country_code;

    return country === 'CH' ? 'CHF' : 'EUR';
  }

  isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }

  toggle(id: string, open: boolean): void {
    this.expanded.update((current) => {
      const next = new Set(current);

      if (open) {
        next.add(id);
      } else {
        next.delete(id);
      }

      return next;
    });
  }

  reload(): void {
    this.page.set(1);
    this.load();
  }

  changePage(page: number): void {
    this.page.set(page);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api
      .listClosures({
        from: this.from(),
        to: this.to(),
        fiscal_device_id: this.deviceId(),
        transmission_status: this.status(),
        per_page: this.perPage,
        page: this.page(),
      })
      .subscribe({
        next: (response) => {
          this.closures.set(response.data);
          this.total.set(response.meta?.total ?? response.data.length);
          this.kpiValues.set(response.meta?.kpis ?? null);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  download(closure: FpClosure): void {
    this.api.downloadClosureXml(closure.id).subscribe({
      next: (blob) =>
        saveBlob(blob, `z-report-${closure.closure_date}-${closure.z_report_number}.xml`),
    });
  }

  retry(closure: FpClosure): void {
    this.busy.set(closure.id);
    this.api.retryTransmission(closure.id).subscribe({
      next: () => {
        this.busy.set(null);
        this.message.success(this.translate.instant('FISCAL_PRINTERS.MSG.transmission_retried'));
        this.load();
      },
      error: () => this.busy.set(null),
    });
  }

  openRun(): void {
    this.runDevice.set(this.devices()[0]?.id ?? '');
    this.runDate.set(todayIso());
    this.runOpen.set(true);
  }

  run(): void {
    if (this.runDevice() === '') {
      return;
    }

    this.running.set(true);
    this.api.executeZClosure(this.runDevice(), this.runDate() || null).subscribe({
      next: () => {
        this.running.set(false);
        this.runOpen.set(false);
        this.message.success(this.translate.instant('FISCAL_PRINTERS.MSG.z_closure_done'));
        this.reload();
      },
      error: () => this.running.set(false),
    });
  }
}
