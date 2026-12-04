import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { TranslatePipe } from '@shared';
import { PosTerminalFacade } from './pos-terminal.facade';
import { PosLot, PosProduct, PosSerial } from './pos-terminal.models';

export interface PosLotChoice {
  lot: PosLot | null;
  serial: PosSerial | null;
}

/** Picks the lot or the serial number of a tracked product from the offline snapshot. */
@Component({
  selector: 'app-pos-lot-picker',
  imports: [DatePipe, FormsModule, NzButtonModule, NzInputModule, NzModalModule, TranslatePipe],
  template: `
    <nz-modal
      [nzVisible]="product() !== null"
      [nzTitle]="title() | translate"
      [nzFooter]="null"
      nzWidth="520px"
      (nzOnCancel)="cancelled.emit()"
    >
      <ng-container *nzModalContent>
        @if (product()?.tracking_type === 'serial') {
          <input
            nz-input
            nzSize="large"
            type="search"
            data-testid="serial-filter"
            [placeholder]="'POSTERMINAL.UI.lot.searchSerial' | translate"
            [ngModel]="filter()"
            (ngModelChange)="filter.set($event)"
          />
        }
        <ul class="options" data-testid="lot-options">
          @for (lot of lots(); track lot.id) {
            <li>
              <button
                nz-button
                nzSize="large"
                type="button"
                class="option"
                data-testid="lot-option"
                (click)="chooseLot(lot)"
              >
                <strong>{{ lot.lot_number }}</strong>
                <span>
                  @if (lot.expiration_date) {
                    {{ 'POSTERMINAL.UI.lot.expires' | translate }}
                    {{ lot.expiration_date | date: 'mediumDate' }} ·
                  }
                  {{ 'POSTERMINAL.UI.lot.available' | translate: { qty: lot.quantity } }}
                </span>
              </button>
            </li>
          }
          @for (serial of serials(); track serial.id) {
            <li>
              <button
                nz-button
                nzSize="large"
                type="button"
                class="option"
                data-testid="serial-option"
                (click)="chooseSerial(serial)"
              >
                <strong>{{ serial.serial_number }}</strong>
              </button>
            </li>
          }
          @if (lots().length === 0 && serials().length === 0) {
            <li class="empty" data-testid="lot-empty">
              {{ 'POSTERMINAL.UI.lot.none' | translate }}
            </li>
          }
        </ul>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .options {
      margin: 12px 0 0;
      padding: 0;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 50vh;
      overflow-y: auto;
    }
    .option {
      width: 100%;
      height: auto;
      display: flex;
      justify-content: space-between;
      text-align: left;
    }
    .empty {
      text-align: center;
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
  `,
})
export class PosLotPickerComponent {
  private readonly facade = inject(PosTerminalFacade);

  /** The product to pick for; `null` closes the picker. */
  readonly product = input<PosProduct | null>(null);
  readonly chosen = output<PosLotChoice>();
  readonly cancelled = output<void>();

  protected readonly filter = signal('');

  protected readonly title = computed(() =>
    this.product()?.tracking_type === 'serial'
      ? 'POSTERMINAL.UI.lot.titleSerial'
      : 'POSTERMINAL.UI.lot.titleLot',
  );

  private readonly usedSerials = computed(
    () => new Set(this.facade.cart.lines().map((line) => line.lot_or_serial_id)),
  );

  protected readonly lots = computed(() => {
    const product = this.product();
    if (product?.tracking_type !== 'lot') {
      return [];
    }
    return (this.facade.catalog()?.lots ?? [])
      .filter((lot) => lot.product_id === product.id)
      .sort((a, b) => (a.expiration_date ?? '9999').localeCompare(b.expiration_date ?? '9999'));
  });

  protected readonly serials = computed(() => {
    const product = this.product();
    if (product?.tracking_type !== 'serial') {
      return [];
    }
    const needle = this.filter().trim().toLowerCase();
    return (this.facade.catalog()?.serials ?? [])
      .filter((serial) => serial.product_id === product.id && !this.usedSerials().has(serial.id))
      .filter((serial) => needle === '' || serial.serial_number.toLowerCase().includes(needle))
      .slice(0, 50);
  });

  protected chooseLot(lot: PosLot): void {
    this.filter.set('');
    this.chosen.emit({ lot, serial: null });
  }

  protected chooseSerial(serial: PosSerial): void {
    this.filter.set('');
    this.chosen.emit({ lot: null, serial });
  }
}
