import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  I18nService,
  InventoryClosingStatus,
  InventoryPeriodClosing,
  InventoryPeriodClosingApiService,
  InventoryValuationApiService,
  InventoryWarehouseOption,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { httpStatus, inventoryErrorKey, isZeroAmount, serverMessage } from '../shared/inventory-valuation.utils';
import { PeriodClosingFacade } from './period-closing.facade';

/** Valuation area: monthly inventory closing per warehouse, ledger reconciliation and audited reopening. */
@Component({
  selector: 'app-period-closing',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzIconModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [PeriodClosingFacade],
  templateUrl: './period-closing.component.html',
  styleUrl: '../shared/inventory-valuation.scss',
})
export class PeriodClosingComponent implements OnInit {
  private readonly closings = inject(InventoryPeriodClosingApiService);
  private readonly valuation = inject(InventoryValuationApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  protected readonly facade = inject(PeriodClosingFacade);

  protected readonly isZero = isZeroAmount;

  readonly warehouses = signal<InventoryWarehouseOption[]>([]);
  readonly closeMonth = signal<Date | null>(null);
  readonly closeWarehouseId = signal<string | null>(null);
  readonly closing = signal(false);
  readonly closeError = signal<string | null>(null);

  readonly reopenTarget = signal<InventoryPeriodClosing | null>(null);
  readonly reopenReason = signal('');
  readonly reopening = signal(false);
  readonly reopenError = signal<string | null>(null);

  readonly detail = signal<InventoryPeriodClosing | null>(null);
  readonly detailLoading = signal(false);

  ngOnInit(): void {
    this.valuation.listWarehouses().subscribe({
      next: (list) => this.warehouses.set(list),
      error: () => this.warehouses.set([]),
    });
  }

  /** `YYYY-MM` of the month picked in the close form, or null. */
  closePeriod(): string | null {
    const month = this.closeMonth();
    return month ? `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}` : null;
  }

  setWarehouseFilter(id: string | null): void {
    this.facade.setFilter({ warehouse_id: id ?? undefined });
  }

  setStatusFilter(status: InventoryClosingStatus | null): void {
    this.facade.setFilter({ status: status ?? undefined });
  }

  closePeriodNow(): void {
    const period = this.closePeriod();
    if (!period || this.closing()) {
      return;
    }
    this.closing.set(true);
    this.closeError.set(null);
    this.closings.close({ period, warehouse_id: this.closeWarehouseId() }).subscribe({
      next: (made) => {
        this.closing.set(false);
        this.message.success(this.i18n.translate('INVENTORY.PERIOD_CLOSING.CLOSED_OK', { count: made.length }));
        this.facade.reload();
      },
      error: (err: unknown) => {
        this.closing.set(false);
        this.closeError.set(
          httpStatus(err) === 422
            ? (serverMessage(err) ?? this.i18n.translate('INVENTORY.ERRORS.VALIDATION'))
            : this.i18n.translate(inventoryErrorKey(err)),
        );
      },
    });
  }

  startReopen(closing: InventoryPeriodClosing): void {
    this.reopenTarget.set(closing);
    this.reopenReason.set('');
    this.reopenError.set(null);
  }

  cancelReopen(): void {
    this.reopenTarget.set(null);
  }

  confirmReopen(): void {
    const target = this.reopenTarget();
    const reason = this.reopenReason().trim();
    if (!target || reason.length < 5 || this.reopening()) {
      return;
    }
    this.reopening.set(true);
    this.reopenError.set(null);
    this.closings.reopen(target.id, reason).subscribe({
      next: () => {
        this.reopening.set(false);
        this.reopenTarget.set(null);
        this.message.success(this.i18n.translate('INVENTORY.PERIOD_CLOSING.REOPENED_OK'));
        this.facade.reload();
      },
      error: (err: unknown) => {
        this.reopening.set(false);
        this.reopenError.set(
          httpStatus(err) === 422
            ? (serverMessage(err) ?? this.i18n.translate('INVENTORY.ERRORS.VALIDATION'))
            : this.i18n.translate(inventoryErrorKey(err)),
        );
      },
    });
  }

  showLines(closing: InventoryPeriodClosing): void {
    this.detailLoading.set(true);
    this.closings.get(closing.id).subscribe({
      next: (full) => {
        this.detail.set(full);
        this.detailLoading.set(false);
      },
      error: () => {
        this.detail.set(null);
        this.detailLoading.set(false);
      },
    });
  }

  closeLines(): void {
    this.detail.set(null);
  }
}
