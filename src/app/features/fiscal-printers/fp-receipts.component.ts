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
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  FiscalPrintersApiService,
  FP_DOCUMENT_TYPES,
  FpDevice,
  FpDocumentType,
  FpReceipt,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { transmissionStatusColor } from './fiscal-printers.util';
import { FpReversalKind, FpReversalModalComponent } from './fp-reversal-modal.component';
import { FpPayloadInspectorComponent, FpVatTableComponent } from './fp-shared.components';

/**
 * Fiscal receipts emitted by the devices: the list to find the receipt to void (annullo) or return (reso), and the inspector with the
 * VAT breakdown and the raw payload sent to the device.
 */
@Component({
  selector: 'app-fp-receipts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    FpPayloadInspectorComponent,
    FpReversalModalComponent,
    FpVatTableComponent,
    MoneyPipe,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'PAGE_TITLE.FISCAL_PRINTERS_RECEIPTS' | translate" />

    <nz-card>
      <div class="fp-toolbar">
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
          [nzPlaceHolder]="'FISCAL_PRINTERS.F.document_type' | translate"
          [ngModel]="documentType() || null"
          (ngModelChange)="documentType.set($event ?? ''); reload()"
        >
          @for (type of documentTypes; track type) {
            <nz-option [nzValue]="type" [nzLabel]="'FISCAL_PRINTERS.V.' + type | translate" />
          }
        </nz-select>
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
        <a nz-button routerLink="../devices">{{ 'NAV.FISCAL_PRINTERS_DEVICES' | translate }}</a>
      </div>

      <nz-table
        #table
        [nzData]="receipts()"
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
            <th>{{ 'FISCAL_PRINTERS.F.emitted_at' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.device' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.document_type' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.z_closure_number' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.receipt_progressive_number' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.total_amount' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.transmission_status' | translate }}</th>
            <th>{{ 'FISCAL_PRINTERS.F.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (receipt of table.data; track receipt.id) {
            <tr>
              <td>{{ receipt.emitted_at ? (receipt.emitted_at | date: 'short') : '–' }}</td>
              <td>{{ receipt.device?.name ?? '–' }}</td>
              <td>
                <nz-tag>{{ 'FISCAL_PRINTERS.V.' + receipt.document_type | translate }}</nz-tag>
                @if (receipt.voided) {
                  <nz-tag nzColor="red">{{ 'FISCAL_PRINTERS.RECEIPT.voided' | translate }}</nz-tag>
                }
              </td>
              <td>{{ receipt.z_closure_number ?? '–' }}</td>
              <td>{{ receipt.receipt_progressive_number ?? '–' }}</td>
              <td>{{ receipt.total_amount | money: currencyOf(receipt) }}</td>
              <td>
                <nz-tag [nzColor]="color(receipt.transmission_status)">
                  {{ 'FISCAL_PRINTERS.V.' + receipt.transmission_status | translate }}
                </nz-tag>
              </td>
              <td class="fp-actions">
                <button nz-button nzSize="small" type="button" (click)="inspect(receipt)">
                  {{ 'FISCAL_PRINTERS.BTN.inspect' | translate }}
                </button>
                @if (receipt.transmission_status === 'Pending') {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'confirm-' + receipt.id"
                    (click)="askConfirm(receipt)"
                  >
                    {{ 'FISCAL_PRINTERS.BTN.confirm_receipt' | translate }}
                  </button>
                }
                @if (reversible(receipt)) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    (click)="reverse(receipt, 'void')"
                  >
                    {{ 'FISCAL_PRINTERS.BTN.void' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    (click)="reverse(receipt, 'return')"
                  >
                    {{ 'FISCAL_PRINTERS.BTN.return' | translate }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="8">{{ 'FISCAL_PRINTERS.RECEIPT.empty' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <app-fp-reversal-modal
      [receipt]="reversing()"
      [kind]="kind()"
      [device]="deviceOf(reversing())"
      (closed)="reversing.set(null)"
      (done)="onReversed()"
    />

    <nz-modal
      [nzVisible]="confirming() !== null"
      [nzTitle]="'FISCAL_PRINTERS.BTN.confirm_receipt' | translate"
      [nzOkText]="'FISCAL_PRINTERS.BTN.confirm_receipt' | translate"
      [nzCancelText]="'FISCAL_PRINTERS.BTN.cancel' | translate"
      [nzOkDisabled]="deviceResponse().trim() === ''"
      [nzOkLoading]="saving()"
      (nzOnOk)="confirmReceipt()"
      (nzOnCancel)="confirming.set(null)"
    >
      <ng-container *nzModalContent>
        <label for="fp-device-response">{{
          'FISCAL_PRINTERS.F.raw_device_response' | translate
        }}</label>
        <textarea
          id="fp-device-response"
          nz-input
          rows="6"
          maxlength="65535"
          [ngModel]="deviceResponse()"
          (ngModelChange)="deviceResponse.set($event)"
        ></textarea>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="detail() !== null"
      [nzTitle]="'FISCAL_PRINTERS.RECEIPT.inspector' | translate"
      [nzFooter]="null"
      [nzWidth]="720"
      (nzOnCancel)="detail.set(null)"
    >
      <ng-container *nzModalContent>
        @if (detail(); as current) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="2">
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.F.document_type' | translate">{{
              'FISCAL_PRINTERS.V.' + current.document_type | translate
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.F.total_amount' | translate">{{
              current.total_amount | money: currencyOf(current)
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.F.cash_amount' | translate">{{
              current.cash_amount | money: currencyOf(current)
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.F.electronic_amount' | translate">{{
              current.electronic_amount | money: currencyOf(current)
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.F.cash_rounding_delta' | translate">{{
              current.cash_rounding_delta
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'FISCAL_PRINTERS.F.lottery_code' | translate">{{
              current.lottery_code ?? '–'
            }}</nz-descriptions-item>
            @if (current.original_emission_id) {
              <nz-descriptions-item
                [nzTitle]="'FISCAL_PRINTERS.F.original_matricola_rt' | translate"
                >{{ current.original_matricola_rt ?? '–' }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'FISCAL_PRINTERS.F.original_emission_date' | translate"
                >{{ current.original_emission_date ?? '–' }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'FISCAL_PRINTERS.F.original_z_closure_number' | translate"
                >{{ current.original_z_closure_number ?? '–' }}</nz-descriptions-item
              >
              <nz-descriptions-item
                [nzTitle]="'FISCAL_PRINTERS.F.original_receipt_number' | translate"
                >{{ current.original_receipt_number ?? '–' }}</nz-descriptions-item
              >
            }
          </nz-descriptions>
          <app-fp-vat-table [lines]="current.vat_breakdown" [currency]="currencyOf(current)" />
          <app-fp-payload-inspector
            [request]="current.raw_request_payload ?? null"
            [response]="current.raw_device_response ?? null"
          />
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
  `,
})
export class FpReceiptsComponent implements OnInit {
  private readonly api = inject(FiscalPrintersApiService);

  readonly documentTypes = FP_DOCUMENT_TYPES;
  readonly perPage = 25;

  readonly receipts = signal<FpReceipt[]>([]);
  readonly devices = signal<FpDevice[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly loading = signal(false);
  readonly deviceId = signal('');
  readonly documentType = signal<FpDocumentType | ''>('');
  readonly from = signal('');
  readonly to = signal('');
  readonly detail = signal<FpReceipt | null>(null);
  readonly reversing = signal<FpReceipt | null>(null);
  /** The pending receipt whose device answer is being recorded. */
  readonly confirming = signal<FpReceipt | null>(null);
  readonly deviceResponse = signal('');
  readonly saving = signal(false);
  readonly kind = signal<FpReversalKind>('void');

  private readonly devicesById = computed(
    () => new Map(this.devices().map((device) => [device.id, device])),
  );

  ngOnInit(): void {
    this.api
      .listDevices({ per_page: 100 })
      .subscribe({ next: (response) => this.devices.set(response.data) });
    this.reload();
  }

  color(status: FpReceipt['transmission_status']): string {
    return transmissionStatusColor(status);
  }

  currencyOf(receipt: FpReceipt): string {
    return this.devicesById().get(receipt.fiscal_device_id)?.country_code === 'CH' ? 'CHF' : 'EUR';
  }

  deviceOf(receipt: FpReceipt | null): FpDevice | null {
    return receipt === null ? null : (this.devicesById().get(receipt.fiscal_device_id) ?? null);
  }

  /** Only a sale receipt that was not voided yet can be voided or returned. */
  reversible(receipt: FpReceipt): boolean {
    return receipt.document_type === 'SaleReceipt' && !receipt.voided;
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
      .listReceipts({
        fiscal_device_id: this.deviceId(),
        document_type: this.documentType(),
        from: this.from(),
        to: this.to(),
        per_page: this.perPage,
        page: this.page(),
      })
      .subscribe({
        next: (response) => {
          this.receipts.set(response.data);
          this.total.set(response.meta?.total ?? response.data.length);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  inspect(receipt: FpReceipt): void {
    this.api
      .getReceipt(receipt.id)
      .subscribe({ next: (response) => this.detail.set(response.data) });
  }

  reverse(receipt: FpReceipt, kind: FpReversalKind): void {
    this.kind.set(kind);
    this.reversing.set(receipt);
  }

  askConfirm(receipt: FpReceipt): void {
    this.deviceResponse.set('');
    this.confirming.set(receipt);
  }

  confirmReceipt(): void {
    const receipt = this.confirming();
    const response = this.deviceResponse().trim();
    if (receipt === null || response === '') {
      return;
    }
    this.saving.set(true);
    this.api.confirmReceipt(receipt.id, response).subscribe({
      next: () => {
        this.saving.set(false);
        this.confirming.set(null);
        this.load();
      },
      error: () => this.saving.set(false),
    });
  }

  onReversed(): void {
    this.reversing.set(null);
    this.load();
  }
}
