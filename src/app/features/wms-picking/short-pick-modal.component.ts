import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { WP_SHORT_REASONS, WpShortPreview, WpShortReason, WpTaskLine } from '@core';
import { TranslatePipe } from '@shared';
import { toNumber, trimQuantity } from './wms-picking.util';

export interface WpShortConfirmation {
  quantity: string;
  reason: WpShortReason;
}

/**
 * The declaration of a short pick: the quantity found, the reason, and the reconciliation the book will get
 * (stock adjustment of the bin, the rest of the order to re-allocate) before it is confirmed.
 */
@Component({
  selector: 'app-short-pick-modal',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="'WMSPICK.UI.short.title' | translate"
      [nzFooter]="footer"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (line(); as current) {
          <p data-test="short-line">
            <strong>{{ current.item?.sku }}</strong>
            · {{ current.bin?.code }} · {{ 'WMSPICK.UI.short.requested' | translate }}:
            {{ requested() }}
          </p>

          <div class="field">
            <label for="short-found">{{ 'WMSPICK.UI.short.found' | translate }}</label>
            <nz-input-number
              nzId="short-found"
              [nzMin]="0"
              [nzMax]="maxFound()"
              [nzStep]="1"
              [ngModel]="found()"
              (ngModelChange)="setFound($event)"
            ></nz-input-number>
          </div>

          <div class="field">
            <label for="short-reason">{{ 'WMSPICK.UI.short.reason' | translate }}</label>
            <nz-select
              nzId="short-reason"
              [ngModel]="reason()"
              (ngModelChange)="reason.set($event)"
            >
              @for (option of reasons; track option) {
                <nz-option
                  [nzValue]="option"
                  [nzLabel]="'WMSPICK.V.' + option | translate"
                ></nz-option>
              }
            </nz-select>
          </div>

          @if (preview(); as data) {
            <div class="reconciliation" data-test="short-preview">
              <h4>{{ 'WMSPICK.UI.short.reconciliation' | translate }}</h4>
              <ul class="plain-list">
                <li>
                  {{ 'WMSPICK.UI.short.missing' | translate }}: {{ trim(data.quantity_short) }}
                </li>
                <li>
                  {{ 'WMSPICK.UI.short.bookBefore' | translate }}: {{ trim(data.book_on_hand) }}
                </li>
                <li>
                  {{ 'WMSPICK.UI.short.adjustment' | translate }}:
                  {{ trim(data.adjustment_quantity) }}
                </li>
                <li>{{ 'WMSPICK.UI.short.bookAfter' | translate }}: {{ trim(data.book_after) }}</li>
              </ul>
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'WMSPICK.UI.short.notice' | translate"
              ></nz-alert>
            </div>
          }
        }
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button (click)="closed.emit()">{{ 'WMSPICK.UI.action.close' | translate }}</button>
      <button
        nz-button
        data-test="short-preview-action"
        [disabled]="busy()"
        (click)="previewed.emit(quantity())"
      >
        {{ 'WMSPICK.UI.short.preview' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        nzDanger
        data-test="short-confirm"
        [disabled]="busy() || preview() === null"
        [nzLoading]="busy()"
        (click)="confirmed.emit({ quantity: quantity(), reason: reason() })"
      >
        {{ 'WMSPICK.UI.short.confirm' | translate }}
      </button>
    </ng-template>
  `,
  styles: [
    '.field{display:flex;flex-direction:column;gap:4px;margin-bottom:12px}',
    '.reconciliation{margin-top:16px}',
    '.plain-list{margin:0 0 12px;padding-left:18px}',
  ],
})
export class ShortPickModalComponent {
  readonly visible = input<boolean>(false);
  readonly line = input<WpTaskLine | null>(null);
  readonly preview = input<WpShortPreview | null>(null);
  readonly busy = input<boolean>(false);

  readonly closed = output<void>();
  /** Asks the book effect of the quantity found. */
  readonly previewed = output<string>();
  readonly confirmed = output<WpShortConfirmation>();

  protected readonly reasons = WP_SHORT_REASONS;
  protected readonly found = signal<number>(0);
  protected readonly reason = signal<WpShortReason>('out_of_stock');
  protected readonly requested = computed(() => trimQuantity(this.line()?.quantity_requested));
  protected readonly maxFound = computed(() =>
    Math.max(0, toNumber(this.line()?.quantity_requested) - 0.0001),
  );
  protected readonly quantity = computed(() => String(this.found()));

  constructor() {
    // A new stop starts from "nothing found".
    effect(() => {
      this.line();
      this.found.set(0);
      this.reason.set('out_of_stock');
    });
  }

  protected setFound(value: number | null): void {
    this.found.set(Math.max(0, value ?? 0));
  }

  protected trim(value: string): string {
    return trimQuantity(value);
  }
}
