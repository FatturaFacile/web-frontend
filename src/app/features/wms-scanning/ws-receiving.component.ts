import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  WS_CONTAINER_TYPES,
  WsContainerType,
  WsOrder,
  WsReceivingDocumentData,
  WsReceivingItemData,
  WsReceivingLocationData,
  WsScanContext,
} from '@core';
import { TranslatePipe } from '@shared';
import { KeyboardWedgeService } from './keyboard-wedge.service';
import { followNext, handleScansInOrder } from './ws-mode.util';
import { WsKeypadComponent, WsLabelPipe } from './ws-shared.components';
import { WsScanActions } from './ws.actions';
import { formatQuantity, toNumber } from './ws.util';

type ReceivingStep = 'document' | 'location' | 'item';
const STEPS: readonly ReceivingStep[] = ['document', 'location', 'item'];

interface ReceivedLine {
  sku: string;
  quantity: string;
  queued: boolean;
}

/** Receiving: the purchase order, the receiving location, then each item (checked first, posted with the quantity keypad). */
@Component({
  selector: 'app-ws-receiving',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    TranslatePipe,
    WsKeypadComponent,
    WsLabelPipe,
  ],
  styleUrl: './ws.scss',
  template: `
    <ol class="ws-steps" style="list-style: none; padding: 0">
      @for (entry of steps; track entry; let index = $index) {
        <li>
          <button
            type="button"
            class="ws-step ws-touch"
            [class.ws-step--active]="step() === entry"
            [class.ws-step--done]="isDone(entry)"
            [attr.aria-current]="step() === entry ? 'step' : null"
            (click)="goTo(entry)"
          >
            <span>{{ index + 1 }}</span>
            {{ 'WMSSCAN.UI.recv.step_' + entry | translate }}
            @if (isDone(entry)) {
              <i class="fa-solid fa-check" aria-hidden="true"></i>
            }
          </button>
        </li>
      }
    </ol>

    <div class="ws-panel">
      @switch (step()) {
        @case ('document') {
          <p style="font-size: 18px; margin: 0">{{ 'WMSSCAN.UI.recv.scanDocument' | translate }}</p>
          <div class="ws-actions">
            <button nz-button class="ws-touch" type="button" (click)="skipDocument()">
              {{ 'WMSSCAN.UI.recv.withoutOrder' | translate }}
            </button>
          </div>
        }
        @case ('location') {
          <p style="font-size: 18px; margin: 0">{{ 'WMSSCAN.UI.recv.scanLocation' | translate }}</p>
        }
        @default {
          <p style="font-size: 18px; margin: 0">{{ 'WMSSCAN.UI.recv.scanItem' | translate }}</p>
        }
      }
    </div>

    @if (order(); as current) {
      <div class="ws-panel">
        <dl class="ws-facts">
          <div>
            <dt>{{ 'WMSSCAN.UI.recv.order' | translate }}</dt>
            <dd class="mono">{{ current.number }}</dd>
          </div>
          @if (binCode(); as bin) {
            <div>
              <dt>{{ 'WMSSCAN.UI.recv.location' | translate }}</dt>
              <dd class="mono">{{ bin }}</dd>
            </div>
          }
        </dl>
        <nz-table #linesTable [nzData]="current.lines" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'WMSSCAN.UI.recv.sku' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.recv.ordered' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.recv.received' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.recv.remaining' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of linesTable.data; track line.line_id) {
              <tr>
                <td class="mono">{{ line.sku }}</td>
                <td>{{ line.ordered }}</td>
                <td>{{ line.received }}</td>
                <td>{{ line.remaining }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </div>
    } @else if (binCode(); as bin) {
      <p class="hint">
        {{ 'WMSSCAN.UI.recv.location' | translate }}: <span class="mono">{{ bin }}</span>
      </p>
    }

    @if (itemScan(); as scanned) {
      <div class="ws-panel">
        <h3 style="margin-top: 0">{{ 'WMSSCAN.UI.recv.itemTitle' | translate }}</h3>
        <dl class="ws-facts">
          <div>
            <dt>{{ 'WMSSCAN.UI.recv.scanned' | translate }}</dt>
            <dd class="mono">{{ scanned }}</dd>
          </div>
          @if (itemData(); as data) {
            <div>
              <dt>{{ 'WMSSCAN.UI.recv.sku' | translate }}</dt>
              <dd class="mono">{{ data.item.sku }} · {{ data.item.name }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.res.tracking' | translate }}</dt>
              <dd>{{ data.item.tracking_type | wsLabel: 'tracking' }}</dd>
            </div>
            @if (data.line; as line) {
              <div>
                <dt>{{ 'WMSSCAN.UI.recv.remaining' | translate }}</dt>
                <dd>{{ line.remaining }}</dd>
              </div>
            }
          }
        </dl>

        <div class="form-grid" style="margin-top: 12px">
          <div class="field">
            <label for="ws-recv-lot">{{ 'WMSSCAN.UI.recv.lotNumber' | translate }}</label>
            <input id="ws-recv-lot" nz-input class="ws-touch" [(ngModel)]="lotNumber" />
          </div>
          <div class="field">
            <label for="ws-recv-expiry">{{ 'WMSSCAN.UI.recv.expiry' | translate }}</label>
            <input
              id="ws-recv-expiry"
              type="date"
              nz-input
              class="ws-touch"
              [(ngModel)]="expirationDate"
            />
          </div>
          <div class="field">
            <label for="ws-recv-serial">{{ 'WMSSCAN.UI.recv.serial' | translate }}</label>
            <input id="ws-recv-serial" nz-input class="ws-touch" [(ngModel)]="serialNumber" />
          </div>
          <div class="field">
            <label for="ws-recv-note">{{ 'WMSSCAN.UI.recv.deliveryNote' | translate }}</label>
            <input id="ws-recv-note" nz-input class="ws-touch" [(ngModel)]="deliveryNote" />
          </div>
        </div>

        <div class="ws-actions">
          <label for="ws-recv-over" nzId="ws-recv-over" nz-checkbox [(ngModel)]="allowOver">{{
            'WMSSCAN.UI.recv.allowOver' | translate
          }}</label>
          <label for="ws-recv-lpn" nzId="ws-recv-lpn" nz-checkbox [(ngModel)]="createLoadUnit">{{
            'WMSSCAN.UI.recv.createLoadUnit' | translate
          }}</label>
          @if (createLoadUnit()) {
            <nz-select
              nzId="ws-recv-container"
              style="min-width: 220px"
              [(ngModel)]="containerType"
              [attr.aria-label]="'WMSSCAN.UI.recv.container' | translate"
            >
              @for (type of containerTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="type | wsLabel: 'container'"></nz-option>
              }
            </nz-select>
          }
        </div>

        <h4 style="margin: 16px 0 8px">{{ 'WMSSCAN.UI.common.quantity' | translate }}</h4>
        <app-ws-keypad [(value)]="quantity" (confirmed)="confirm()"></app-ws-keypad>

        <div class="ws-actions">
          <button nz-button class="ws-touch" type="button" (click)="recheck()">
            <i class="fa-solid fa-rotate" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.recv.check' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            class="ws-touch"
            type="button"
            [disabled]="!canConfirm()"
            (click)="confirm()"
          >
            <i class="fa-solid fa-check" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.recv.confirm' | translate }}
          </button>
        </div>
      </div>
    }

    @if (received().length > 0) {
      <h3>{{ 'WMSSCAN.UI.recv.log' | translate }}</h3>
      <ul class="ws-feed">
        @for (line of received(); track $index) {
          <li>
            <strong>{{ line.quantity }}</strong>
            <span class="mono">{{ line.sku }}</span>
            @if (line.queued) {
              <span class="hint">{{ 'WMSSCAN.UI.common.queuedTag' | translate }}</span>
            }
          </li>
        }
      </ul>
    }
  `,
})
export class WsReceivingComponent {
  private readonly actions = inject(WsScanActions);

  protected readonly steps = STEPS;
  protected readonly containerTypes = WS_CONTAINER_TYPES;

  protected readonly step = signal<ReceivingStep>('document');
  protected readonly order = signal<WsOrder | null>(null);
  protected readonly binCode = signal<string | null>(null);
  protected readonly itemScan = signal<string | null>(null);
  protected readonly itemData = signal<WsReceivingItemData | null>(null);
  protected readonly itemAccepted = signal(false);
  protected readonly quantity = signal('');
  protected readonly lotNumber = signal('');
  protected readonly expirationDate = signal('');
  protected readonly serialNumber = signal('');
  protected readonly deliveryNote = signal('');
  protected readonly allowOver = signal(false);
  protected readonly createLoadUnit = signal(false);
  protected readonly containerType = signal<WsContainerType>('euro_pallet');
  protected readonly received = signal<ReceivedLine[]>([]);

  protected readonly canConfirm = computed(
    () =>
      this.itemScan() !== null &&
      this.itemAccepted() &&
      this.binCode() !== null &&
      toNumber(this.quantity()) > 0,
  );

  constructor() {
    handleScansInOrder(inject(KeyboardWedgeService), inject(DestroyRef), (input) =>
      this.onScan(input.value),
    );
  }

  protected isDone(step: ReceivingStep): boolean {
    return (
      (step === 'document' && (this.order() !== null || this.step() !== 'document')) ||
      (step === 'location' && this.binCode() !== null)
    );
  }

  protected goTo(step: ReceivingStep): void {
    this.step.set(step);
  }

  protected skipDocument(): void {
    this.order.set(null);
    this.step.set('location');
  }

  protected async recheck(): Promise<void> {
    const scan = this.itemScan();
    if (scan !== null) {
      await this.checkItem(scan);
    }
  }

  protected async confirm(): Promise<void> {
    const scan = this.itemScan();
    const bin = this.binCode();
    if (scan === null || bin === null || !this.canConfirm()) {
      return;
    }
    const quantity = toNumber(this.quantity());
    const outcome = await this.actions.commit('receiving', {
      scan,
      step: 'item',
      quantity,
      context: { ...this.itemContext(), bin_code: bin },
    });
    if (outcome.status === 'refused') {
      return;
    }
    this.received.update((lines) =>
      [
        {
          sku: this.itemData()?.item.sku ?? scan,
          quantity: formatQuantity(quantity),
          queued: outcome.status === 'queued',
        },
        ...lines,
      ].slice(0, 20),
    );
    this.clearItem();
  }

  private async onScan(value: string): Promise<void> {
    switch (this.step()) {
      case 'document':
        await this.checkDocument(value);
        break;
      case 'location':
        await this.checkLocation(value);
        break;
      default:
        await this.checkItem(value);
    }
  }

  private async checkDocument(value: string): Promise<void> {
    const result = await this.actions.verify<WsReceivingDocumentData>('receiving', {
      scan: value,
      step: 'document',
    });
    if (result === null || !result.accepted) {
      return;
    }
    this.order.set(result.offline ? null : result.data.order);
    this.step.set(followNext(result.feedback.next_expected_scan, STEPS, 'location'));
  }

  private async checkLocation(value: string): Promise<void> {
    const result = await this.actions.verify<WsReceivingLocationData>('receiving', {
      scan: value,
      step: 'location',
    });
    if (result === null || !result.accepted) {
      return;
    }
    this.binCode.set(result.offline ? value : result.data.bin.code);
    this.step.set(followNext(result.feedback.next_expected_scan, STEPS, 'item'));
  }

  private async checkItem(value: string): Promise<void> {
    this.itemScan.set(value);
    const result = await this.actions.verify<WsReceivingItemData>('receiving', {
      scan: value,
      step: 'item',
      quantity: toNumber(this.quantity()) > 0 ? toNumber(this.quantity()) : undefined,
      context: this.itemContext(),
    });
    if (result === null) {
      return;
    }
    this.itemAccepted.set(result.accepted);
    if (!result.accepted) {
      this.itemData.set(null);
      return;
    }
    if (result.offline) {
      this.itemData.set(null);
      this.quantity.update((current) => current || '1');
      return;
    }
    this.itemData.set(result.data);
    this.quantity.set(formatQuantity(result.data.quantity));
    if (this.lotNumber() === '' && result.data.lot_number) {
      this.lotNumber.set(result.data.lot_number);
    }
    if (this.expirationDate() === '' && result.data.expiration_date) {
      this.expirationDate.set(result.data.expiration_date.slice(0, 10));
    }
    if (this.serialNumber() === '' && result.data.serial_number) {
      this.serialNumber.set(result.data.serial_number);
    }
  }

  /** The keys of the flow that depend on what the operator filled in. */
  private itemContext(): WsScanContext {
    return {
      purchase_order_id: this.order()?.id,
      lot_number: this.lotNumber() || undefined,
      expiration_date: this.expirationDate() || undefined,
      serial_number: this.serialNumber() || undefined,
      delivery_note_ref: this.deliveryNote() || undefined,
      allow_over_receipt: this.allowOver() || undefined,
      create_load_unit: this.createLoadUnit() || undefined,
      container_type: this.createLoadUnit() ? this.containerType() : undefined,
    };
  }

  private clearItem(): void {
    this.itemScan.set(null);
    this.itemData.set(null);
    this.itemAccepted.set(false);
    this.quantity.set('');
    this.lotNumber.set('');
    this.expirationDate.set('');
    this.serialNumber.set('');
  }
}
