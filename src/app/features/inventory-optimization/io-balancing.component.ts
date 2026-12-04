import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { IO_TRANSFER_STATUSES, IoTransfer, IoTransferStatus } from '@core';
import { TranslatePipe } from '@shared';
import { InventoryOptimizationStore } from './io.store';

/** Tab 3: the branch balancing workbench (transfer versus buy): excess at the source, shortage at the destination and the saving. */
@Component({
  selector: 'app-io-balancing',
  imports: [
    DecimalPipe,
    FormsModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
    TranslatePipe,
  ],
  styleUrl: './io.scss',
  template: `
    <h3 class="section-title">{{ 'MEIO.UI.balancing.title' | translate }}</h3>
    <p class="hint">{{ 'MEIO.UI.balancing.hint' | translate }}</p>

    <div class="toolbar">
      <div class="field">
        <label for="io-bal-status">{{ 'MEIO.UI.balancing.filterStatus' | translate }}</label>
        <nz-select
          nzId="io-bal-status"
          nzAllowClear
          style="min-width: 190px"
          [ngModel]="store.transferFilters().status ?? null"
          (ngModelChange)="store.loadTransfers({ status: $event })"
          [nzPlaceHolder]="'MEIO.UI.balancing.allStatuses' | translate"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="'MEIO.V.status_' + status | translate"
            ></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="io-bal-search">{{ 'MEIO.UI.common.search' | translate }}</label>
        <input
          nz-input
          id="io-bal-search"
          data-test="transfers-search"
          [(ngModel)]="search"
          (keyup.enter)="store.loadTransfers({ search: search() })"
        />
      </div>
      <div class="spacer"></div>
      <span class="hint" data-test="total-savings">
        {{
          'MEIO.UI.balancing.totalSavings'
            | translate: { amount: (store.pendingSavings() | number: '1.0-0') ?? '' }
        }}
      </span>
      <button
        nz-button
        nzType="primary"
        data-test="bulk-approve"
        [disabled]="store.approvable().length === 0 || store.busy()"
        (click)="store.bulkApprove()"
      >
        <i class="fa-solid fa-check-double" aria-hidden="true"></i>
        {{ 'MEIO.UI.balancing.bulkApprove' | translate: { count: store.approvable().length } }}
      </button>
    </div>

    <nz-table
      #transfersTable
      nzSize="small"
      [nzData]="store.transfers()"
      [nzLoading]="store.transfersLoading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.transfersMeta().total"
      [nzPageSize]="store.transfersMeta().per_page"
      [nzPageIndex]="store.transfersMeta().current_page"
      (nzPageIndexChange)="store.loadTransfers({ page: $event })"
      [nzScroll]="{ x: '1400px' }"
    >
      <thead>
        <tr>
          <th nzWidth="48px" nzLeft>
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              nz-checkbox
              data-test="select-all"
              [nzChecked]="allSelected()"
              (nzCheckedChange)="store.selectAllPending($event)"
              [attr.aria-label]="
                'MEIO.UI.balancing.bulkApprove' | translate: { count: store.approvable().length }
              "
            ></label>
          </th>
          <th>{{ 'MEIO.UI.common.name' | translate }}</th>
          <th>{{ 'MEIO.UI.balancing.source' | translate }}</th>
          <th>{{ 'MEIO.UI.balancing.destination' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.balancing.quantity' | translate }}</th>
          <th class="num">
            <span nz-tooltip [nzTooltipTitle]="'MEIO.UI.balancing.excessTip' | translate">
              {{ 'MEIO.UI.balancing.sourceExcess' | translate }}
            </span>
          </th>
          <th class="num">{{ 'MEIO.UI.balancing.sourceAvailable' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.balancing.destinationStock' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.balancing.destinationRop' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.balancing.transferCost' | translate }}</th>
          <th class="num">{{ 'MEIO.UI.balancing.poSavings' | translate }}</th>
          <th>{{ 'MEIO.UI.balancing.status' | translate }}</th>
          <th nzRight>{{ 'MEIO.UI.common.actions' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of transfersTable.data; track row.id) {
          <tr>
            <td nzLeft>
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label
                nz-checkbox
                [attr.data-test]="'select-' + row.id"
                [nzDisabled]="row.status !== 'PENDING'"
                [nzChecked]="isSelected(row.id)"
                (nzCheckedChange)="store.toggleTransfer(row.id, $event)"
                [attr.aria-label]="'MEIO.UI.balancing.selectRow' | translate: { sku: row.sku }"
              ></label>
            </td>
            <td>
              <strong>{{ row.sku }}</strong> {{ row.name }}
            </td>
            <td>{{ row.source_warehouse_name }}</td>
            <td>{{ row.destination_warehouse_name }}</td>
            <td class="num">{{ row.suggested_qty | number: '1.0-2' }}</td>
            <td class="num">{{ row.source_excess_qty | number: '1.0-2' }}</td>
            <td class="num">{{ row.source_available_qty | number: '1.0-2' }}</td>
            <td class="num below-rop">{{ row.destination_current_qty | number: '1.0-2' }}</td>
            <td class="num">{{ row.destination_rop | number: '1.0-2' }}</td>
            <td class="num">{{ row.estimated_transfer_cost | number: '1.2-2' }}</td>
            <td class="num">{{ row.estimated_po_savings | number: '1.2-2' }}</td>
            <td>
              <nz-tag [nzColor]="statusColor(row.status)">
                {{ 'MEIO.V.status_' + row.status | translate }}
              </nz-tag>
              @if (row.generated_transfer_number) {
                <div class="hint">
                  {{
                    'MEIO.UI.balancing.transferOrder'
                      | translate: { number: row.generated_transfer_number }
                  }}
                </div>
              }
              @if (row.rejection_reason) {
                <div class="hint">{{ row.rejection_reason }}</div>
              }
            </td>
            <td nzRight>
              @if (row.status === 'PENDING') {
                <button
                  nz-button
                  nzSize="small"
                  nzType="primary"
                  [attr.data-test]="'approve-' + row.id"
                  [disabled]="store.busy()"
                  (click)="store.approveTransfer(row.id)"
                >
                  {{ 'MEIO.UI.balancing.approve' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  [attr.data-test]="'reject-' + row.id"
                  [disabled]="store.busy()"
                  (click)="askReject(row)"
                >
                  {{ 'MEIO.UI.balancing.reject' | translate }}
                </button>
              }
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="13" class="hint">{{ 'MEIO.UI.balancing.empty' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="rejecting() !== null"
      [nzTitle]="'MEIO.UI.balancing.rejectTitle' | translate"
      [nzOkText]="'MEIO.UI.balancing.confirmReject' | translate"
      [nzCancelText]="'MEIO.UI.common.cancel' | translate"
      [nzOkLoading]="store.busy()"
      nzOkDanger
      (nzOnCancel)="rejecting.set(null)"
      (nzOnOk)="confirmReject()"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'MEIO.UI.balancing.rejectHint' | translate }}</p>
        <label for="io-reject-reason">{{ 'MEIO.UI.balancing.rejectReason' | translate }}</label>
        <textarea
          nz-input
          id="io-reject-reason"
          rows="3"
          data-test="reject-reason"
          [(ngModel)]="reason"
        ></textarea>
      </ng-container>
    </nz-modal>
  `,
})
export class IoBalancingComponent {
  protected readonly store = inject(InventoryOptimizationStore);
  protected readonly statuses: readonly IoTransferStatus[] = IO_TRANSFER_STATUSES;
  protected readonly search = signal('');
  protected readonly rejecting = signal<IoTransfer | null>(null);
  protected readonly reason = signal('');

  protected allSelected(): boolean {
    const pending = this.store.transfers().filter((transfer) => transfer.status === 'PENDING');
    return pending.length > 0 && pending.length === this.store.approvable().length;
  }

  protected isSelected(id: string): boolean {
    return this.store.selectedTransferIds().includes(id);
  }

  protected statusColor(status: IoTransferStatus): string {
    switch (status) {
      case 'PENDING':
        return 'gold';
      case 'APPROVED':
        return 'blue';
      case 'EXECUTED':
        return 'green';
      default:
        return 'default';
    }
  }

  protected askReject(transfer: IoTransfer): void {
    this.reason.set('');
    this.rejecting.set(transfer);
  }

  protected async confirmReject(): Promise<void> {
    const transfer = this.rejecting();
    if (transfer === null) {
      return;
    }
    await this.store.rejectTransfer(transfer.id, this.reason());
    this.rejecting.set(null);
  }
}
