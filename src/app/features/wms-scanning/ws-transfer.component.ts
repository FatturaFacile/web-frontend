import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  WS_TRANSFER_LEGS,
  WsScanContext,
  WsTransferItemData,
  WsTransferLeg,
  WsTransferOrder,
  WsTransferOrderData,
  WsTransferScanLine,
} from '@core';
import { TranslatePipe } from '@shared';
import { KeyboardWedgeService } from './keyboard-wedge.service';
import { OfflineQueueService } from './offline-queue.service';
import { handleScansInOrder } from './ws-mode.util';
import { WsLabelPipe } from './ws-shared.components';
import {
  addScanned,
  findOrderByNumber,
  firstTransferStep,
  orderSuitsLeg,
  transferComplete,
  transferRows,
  WsTransferRow,
  WsTransferStep,
} from './ws-transfer.util';
import { WsScanActions } from './ws.actions';
import { formatQuantity, toNumber } from './ws.util';

interface DoneEntry {
  leg: WsTransferLeg;
  what: string;
  to: string;
}

/**
 * Transfer: move stock between two bins, ship an approved transfer order or receive one in transit. A move is source bin, item with
 * its quantity, destination bin. A shipment or a receipt starts at the order, lists its lines with what is still open and takes
 * every scanned item (or a tap on a line when offline); the destination bin and one confirmation post it. Offline, the order comes
 * from the snapshot and the post waits in the queue.
 */
@Component({
  selector: 'app-ws-transfer',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzTableModule,
    TranslatePipe,
    WsLabelPipe,
  ],
  styleUrl: './ws.scss',
  template: `
    <div class="ws-actions" role="group" [attr.aria-label]="'WMSSCAN.UI.xfer.legKind' | translate">
      @for (option of legs; track option) {
        <button
          type="button"
          nz-button
          class="ws-touch"
          [nzType]="leg() === option ? 'primary' : 'default'"
          [attr.aria-pressed]="leg() === option"
          (click)="setLeg(option)"
        >
          {{ option | wsLabel: 'leg' }}
        </button>
      }
    </div>

    <div class="ws-panel" style="margin-top: 16px">
      <p style="font-size: 18px; margin: 0">{{ 'WMSSCAN.UI.xfer.prompt_' + step() | translate }}</p>
      <dl class="ws-facts" style="margin-top: 12px">
        @if (order(); as current) {
          <div>
            <dt>{{ 'WMSSCAN.UI.xfer.order' | translate }}</dt>
            <dd class="mono">{{ current.transfer_number }}</dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.xfer.status' | translate }}</dt>
            <dd>{{ current.status | wsLabel: 'transfer' }}</dd>
          </div>
        }
        @if (leg() !== 'receive') {
          <div>
            <dt>{{ 'WMSSCAN.UI.xfer.sourceBin' | translate }}</dt>
            <dd class="mono">{{ sourceBin() ?? '—' }}</dd>
          </div>
        }
        @if (leg() !== 'move') {
          <div>
            <dt>{{ 'WMSSCAN.UI.xfer.destinationBin' | translate }}</dt>
            <dd class="mono">{{ destinationBin() ?? '—' }}</dd>
          </div>
        }
        @if (moveItem(); as item) {
          <div>
            <dt>{{ 'WMSSCAN.UI.xfer.moveItem' | translate }}</dt>
            <dd class="mono">{{ item }}</dd>
          </div>
        }
      </dl>

      <div class="ws-actions">
        @if (sourceBin() !== null && leg() !== 'receive') {
          <button type="button" nz-button class="ws-touch" (click)="changeSource()">
            {{ 'WMSSCAN.UI.xfer.changeBin' | translate }}
          </button>
        }
        <button type="button" nz-button class="ws-touch" (click)="reset()">
          {{ 'WMSSCAN.UI.common.cancel' | translate }}
        </button>
      </div>

      <div class="form-grid" style="margin-top: 12px">
        <div class="field" style="max-width: 220px">
          <label for="ws-xfer-qty">{{ 'WMSSCAN.UI.common.quantity' | translate }}</label>
          <input
            id="ws-xfer-qty"
            nz-input
            class="ws-touch"
            type="number"
            min="0"
            inputmode="decimal"
            [(ngModel)]="quantity"
          />
        </div>
        @if (leg() === 'receive') {
          <div class="field" style="max-width: 220px">
            <label for="ws-xfer-damaged">{{ 'WMSSCAN.UI.xfer.damaged' | translate }}</label>
            <input
              id="ws-xfer-damaged"
              nz-input
              class="ws-touch"
              type="number"
              min="0"
              inputmode="decimal"
              [(ngModel)]="damaged"
            />
          </div>
        }
      </div>
    </div>

    @if (order() !== null) {
      <div class="ws-panel">
        <h3 style="margin-top: 0">{{ 'WMSSCAN.UI.xfer.linesTitle' | translate }}</h3>
        <nz-table #rowsTable [nzData]="rows()" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'WMSSCAN.UI.res.sku' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.res.lot' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.xfer.open' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.xfer.scanned' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of rowsTable.data; track row.line.id) {
              <tr [class.ws-selected]="row.open > 0 && row.scanned >= row.open">
                <td class="mono">{{ row.line.sku ?? '' }}</td>
                <td class="mono">{{ row.line.lot_number ?? '' }}</td>
                <td>{{ format(row.open) }}</td>
                <td>{{ format(row.scanned) }}</td>
                <td>
                  <button
                    type="button"
                    nz-button
                    class="ws-touch"
                    [disabled]="row.scanned >= row.open"
                    (click)="addRow(row)"
                  >
                    {{ 'WMSSCAN.UI.xfer.addOpen' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="ws-actions">
          @if (leg() === 'ship') {
            <label for="ws-xfer-override" nzId="ws-xfer-override" nz-checkbox [(ngModel)]="allowOverride">{{
              'WMSSCAN.UI.xfer.override' | translate
            }}</label>
          } @else {
            <label for="ws-xfer-final" nzId="ws-xfer-final" nz-checkbox [(ngModel)]="finalReceipt">{{
              'WMSSCAN.UI.xfer.final' | translate
            }}</label>
          }
        </div>
        <div class="ws-actions">
          <button
            type="button"
            nz-button
            nzType="primary"
            class="ws-touch"
            [disabled]="!canConfirm()"
            (click)="confirmOrder()"
          >
            <i class="fa-solid fa-check" aria-hidden="true"></i>
            {{ (leg() === 'ship' ? 'WMSSCAN.UI.xfer.confirmShip' : 'WMSSCAN.UI.xfer.confirmReceive') | translate }}
          </button>
        </div>
      </div>
    }

    @if (done().length > 0) {
      <h3>{{ 'WMSSCAN.UI.xfer.log' | translate }}</h3>
      <ul class="ws-feed">
        @for (entry of done(); track $index) {
          <li>
            <span class="mono">{{ entry.leg | wsLabel: 'leg' }}: {{ entry.what }}</span>
            <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
            <span class="mono">{{ entry.to }}</span>
          </li>
        }
      </ul>
    }
  `,
})
export class WsTransferComponent {
  private readonly actions = inject(WsScanActions);
  private readonly queue = inject(OfflineQueueService);

  protected readonly legs = WS_TRANSFER_LEGS;

  protected readonly leg = signal<WsTransferLeg>('move');
  protected readonly step = signal<WsTransferStep>('source');
  protected readonly order = signal<WsTransferOrder | null>(null);
  protected readonly sourceBin = signal<string | null>(null);
  protected readonly destinationBin = signal<string | null>(null);
  protected readonly lines = signal<WsTransferScanLine[]>([]);
  /** The item of a move, as read (its scan and its SKU for the log). */
  protected readonly moveScan = signal<{ scan: string; sku: string } | null>(null);
  protected readonly quantity = signal<number | null>(1);
  protected readonly damaged = signal<number | null>(0);
  protected readonly allowOverride = signal(false);
  protected readonly finalReceipt = signal(false);
  protected readonly done = signal<DoneEntry[]>([]);

  protected readonly moveItem = computed(() => this.moveScan()?.sku ?? null);

  protected readonly rows = computed<WsTransferRow[]>(() => {
    const current = this.order();
    return current === null || this.leg() === 'move'
      ? []
      : transferRows(current, this.leg(), this.lines());
  });

  protected readonly canConfirm = computed(() => {
    const leg = this.leg();
    if (this.order() === null || leg === 'move' || this.lines().length === 0) {
      return false;
    }
    if (leg === 'receive') {
      return this.destinationBin() !== null;
    }
    return transferComplete(this.rows()) || this.allowOverride();
  });

  constructor() {
    handleScansInOrder(inject(KeyboardWedgeService), inject(DestroyRef), (input) =>
      this.onScan(input.value),
    );
  }

  protected format(value: number): string {
    return formatQuantity(value);
  }

  protected setLeg(leg: WsTransferLeg): void {
    this.leg.set(leg);
    this.sourceBin.set(null);
    this.reset();
  }

  protected reset(): void {
    this.order.set(null);
    this.lines.set([]);
    this.moveScan.set(null);
    this.destinationBin.set(null);
    this.allowOverride.set(false);
    this.finalReceipt.set(false);
    this.step.set(
      this.leg() === 'move' && this.sourceBin() !== null ? 'item' : firstTransferStep(this.leg()),
    );
  }

  protected changeSource(): void {
    this.sourceBin.set(null);
    this.moveScan.set(null);
    this.step.set(this.leg() === 'move' ? 'source' : this.order() === null ? 'order' : 'source');
  }

  /** Takes everything still open of a line without scanning (the offline way, and the quick way for a full carton). */
  protected addRow(row: WsTransferRow): void {
    const remaining = row.open - row.scanned;
    if (remaining <= 0) {
      return;
    }
    this.lines.update((current) =>
      addScanned(current, {
        stock_item_id: row.line.stock_item_id,
        lot_id: row.line.lot_id,
        quantity: remaining,
      }),
    );
  }

  protected async confirmOrder(): Promise<void> {
    await this.postOrder();
  }

  private async onScan(value: string): Promise<void> {
    switch (this.step()) {
      case 'order':
        await this.scanOrder(value);
        break;
      case 'source':
        await this.scanSource(value);
        break;
      case 'item':
        await this.scanItem(value);
        break;
      case 'destination':
        await this.scanDestination(value);
        break;
    }
  }

  private legContext(): WsScanContext {
    const current = this.order();
    return {
      leg: this.leg(),
      transfer_order_id: current?.id,
      source_bin_code: this.sourceBin() ?? undefined,
    };
  }

  private async scanOrder(value: string): Promise<void> {
    const leg = this.leg();
    const result = await this.actions.verify<WsTransferOrderData>('transfer', {
      scan: value,
      step: 'order',
      context: { leg },
    });
    if (result === null || !result.accepted) {
      return;
    }
    let found: WsTransferOrder | null = null;
    if (result.offline) {
      found = findOrderByNumber(this.queue.transferOrders(), value);
      if (found === null || !orderSuitsLeg(found, leg)) {
        this.actions.announceKey('error', 'WMSSCAN.UI.xfer.orderUnknownOffline');
        return;
      }
    } else {
      found = result.data.order;
    }
    this.order.set(found);
    this.lines.set([]);
    this.step.set(leg === 'ship' ? 'source' : 'item');
  }

  private async scanSource(value: string): Promise<void> {
    const result = await this.actions.verify<{ bin: { code: string } }>('transfer', {
      scan: value,
      step: 'source',
      context: this.legContext(),
    });
    if (result === null || !result.accepted) {
      return;
    }
    this.sourceBin.set(result.offline ? value : result.data.bin.code);
    this.step.set('item');
  }

  private async scanItem(value: string): Promise<void> {
    const leg = this.leg();
    const quantity = toNumber(this.quantity()) || undefined;
    const damaged = leg === 'receive' ? toNumber(this.damaged()) || undefined : undefined;
    const result = await this.actions.verify<WsTransferItemData>('transfer', {
      scan: value,
      step: 'item',
      quantity,
      context: { ...this.legContext(), lines: leg === 'move' ? undefined : this.lines(), damaged_qty: damaged },
    });
    if (result === null || !result.accepted) {
      return;
    }

    if (leg === 'move') {
      this.moveScan.set({ scan: value, sku: result.resolution?.item?.sku ?? value });
      this.step.set('destination');
      return;
    }

    if (result.offline) {
      // The item is known only to the server: offline the lines are taken from the list.
      this.actions.announceKey('warning', 'WMSSCAN.UI.xfer.needsOnlineItems');
      return;
    }

    const entry = result.data.entry;
    this.lines.update((current) =>
      addScanned(current, {
        stock_item_id: entry.stock_item_id,
        lot_id: entry.lot_id,
        quantity: toNumber(entry.quantity),
        damaged_qty: toNumber(entry.damaged_qty),
      }),
    );
    if (result.data.complete) {
      this.step.set('destination');
    }
  }

  private async scanDestination(value: string): Promise<void> {
    const result = await this.actions.verify<{ bin: { code: string } }>('transfer', {
      scan: value,
      step: 'destination',
      context: { ...this.legContext(), lines: undefined },
    });
    if (result === null || !result.accepted) {
      return;
    }
    const code = result.offline ? value : result.data.bin.code;
    if (this.leg() === 'move') {
      await this.postMove(code);
      return;
    }
    // A shipment and a receipt wait for the confirmation of the lines.
    this.destinationBin.set(code);
    this.step.set('item');
  }

  private async postMove(destinationCode: string): Promise<void> {
    const item = this.moveScan();
    if (item === null) {
      return;
    }
    const outcome = await this.actions.commit('transfer', {
      scan: item.scan,
      step: 'destination',
      quantity: toNumber(this.quantity()) || undefined,
      context: {
        leg: 'move',
        source_bin_code: this.sourceBin() ?? undefined,
        destination_bin_code: destinationCode,
      },
    });
    if (outcome.status === 'refused') {
      return;
    }
    this.done.update((entries) =>
      [{ leg: 'move' as const, what: item.sku, to: destinationCode }, ...entries].slice(0, 15),
    );
    this.moveScan.set(null);
    this.step.set('item');
  }

  private async postOrder(): Promise<void> {
    const current = this.order();
    const leg = this.leg();
    if (current === null || leg === 'move') {
      return;
    }
    const outcome = await this.actions.commit('transfer', {
      scan: '',
      step: 'confirm',
      context: {
        leg,
        transfer_order_id: current.id,
        lines: this.lines(),
        destination_bin_code: this.destinationBin() ?? undefined,
        allow_override: leg === 'ship' ? this.allowOverride() || undefined : undefined,
        final: leg === 'receive' ? this.finalReceipt() || undefined : undefined,
      },
    });
    if (outcome.status === 'refused') {
      return;
    }
    if (leg === 'ship' || this.finalReceipt()) {
      this.queue.completeTransferOrder(current.id);
    }
    this.done.update((entries) =>
      [
        { leg, what: current.transfer_number, to: this.destinationBin() ?? '—' },
        ...entries,
      ].slice(0, 15),
    );
    this.reset();
  }
}
