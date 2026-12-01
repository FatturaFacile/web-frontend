import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { WS_CONTAINER_TYPES, WsContainerType, WsPackedUnit, WsPackingData } from '@core';
import { TranslatePipe } from '@shared';
import { KeyboardWedgeService } from './keyboard-wedge.service';
import { OfflineQueueService } from './offline-queue.service';
import { handleScansInOrder } from './ws-mode.util';
import { WsKeypadComponent, WsLabelPipe } from './ws-shared.components';
import { WsScanActions } from './ws.actions';
import { formatQuantity, toNumber } from './ws.util';

type PackingStep = 'container' | 'item' | 'weight' | 'sealed';
type ContainerMode = 'existing' | 'new';

interface PackedLine {
  sku: string;
  quantity: string;
}

/** Packing: open a parcel (SSCC), pack the items, weigh it and seal it. */
@Component({
  selector: 'app-ws-packing',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    TranslatePipe,
    WsKeypadComponent,
    WsLabelPipe,
  ],
  styleUrl: './ws.scss',
  template: `
    @if (unit(); as current) {
      <div class="ws-panel">
        <dl class="ws-facts">
          <div>
            <dt>{{ 'WMSSCAN.UI.res.sscc' | translate }}</dt>
            <dd class="mono" style="font-size: 20px">{{ current.sscc ?? '—' }}</dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.res.lpn' | translate }}</dt>
            <dd class="mono">{{ current.lpn }}</dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.res.unitStatus' | translate }}</dt>
            <dd>{{ current.status }}</dd>
          </div>
          @if (current.rollup.gross_weight_kg; as weight) {
            <div>
              <dt>{{ 'WMSSCAN.UI.pack.expectedWeight' | translate }}</dt>
              <dd>{{ weight }} kg</dd>
            </div>
          }
        </dl>
      </div>
    }

    @switch (step()) {
      @case ('container') {
        <div class="ws-panel">
          <div class="ws-actions" style="margin-top: 0" role="group">
            <button
              type="button"
              nz-button
              class="ws-touch"
              [nzType]="containerMode() === 'existing' ? 'primary' : 'default'"
              [attr.aria-pressed]="containerMode() === 'existing'"
              (click)="containerMode.set('existing')"
            >
              {{ 'WMSSCAN.UI.pack.existing' | translate }}
            </button>
            <button
              type="button"
              nz-button
              class="ws-touch"
              [nzType]="containerMode() === 'new' ? 'primary' : 'default'"
              [attr.aria-pressed]="containerMode() === 'new'"
              (click)="containerMode.set('new')"
            >
              {{ 'WMSSCAN.UI.pack.openNew' | translate }}
            </button>
          </div>

          @if (containerMode() === 'existing') {
            <p style="font-size: 18px; margin: 12px 0 0">
              {{ 'WMSSCAN.UI.pack.scanContainer' | translate }}
            </p>
          } @else {
            <p style="font-size: 18px; margin: 12px 0">
              {{ 'WMSSCAN.UI.pack.scanBin' | translate }}
            </p>
            <div class="form-grid">
              <div class="field">
                <label for="ws-pack-bin">{{ 'WMSSCAN.UI.pack.bin' | translate }}</label>
                <input id="ws-pack-bin" nz-input class="ws-touch" [(ngModel)]="binCode" />
              </div>
              <div class="field">
                <label for="ws-pack-type">{{ 'WMSSCAN.UI.recv.container' | translate }}</label>
                <nz-select nzId="ws-pack-type" nzSize="large" [(ngModel)]="containerType">
                  @for (type of containerTypes; track type) {
                    <nz-option [nzValue]="type" [nzLabel]="type | wsLabel: 'container'"></nz-option>
                  }
                </nz-select>
              </div>
            </div>
            <div class="ws-actions">
              <button
                type="button"
                nz-button
                nzType="primary"
                class="ws-touch"
                [disabled]="binCode().trim() === ''"
                (click)="openParcel()"
              >
                <i class="fa-solid fa-box-open" aria-hidden="true"></i>
                {{ 'WMSSCAN.UI.pack.open' | translate }}
              </button>
            </div>
          }
        </div>
      }
      @case ('item') {
        <div class="ws-panel">
          <p style="font-size: 18px; margin: 0">{{ 'WMSSCAN.UI.pack.scanItem' | translate }}</p>
          @if (itemScan(); as scanned) {
            <dl class="ws-facts" style="margin-top: 12px">
              <div>
                <dt>{{ 'WMSSCAN.UI.recv.scanned' | translate }}</dt>
                <dd class="mono">{{ scanned }}</dd>
              </div>
              @if (itemSku(); as sku) {
                <div>
                  <dt>{{ 'WMSSCAN.UI.res.sku' | translate }}</dt>
                  <dd class="mono">{{ sku }}</dd>
                </div>
              }
            </dl>
            <h4 style="margin: 16px 0 8px">{{ 'WMSSCAN.UI.common.quantity' | translate }}</h4>
            <app-ws-keypad [(value)]="quantity" (confirmed)="pack()"></app-ws-keypad>
            <div class="ws-actions">
              <button type="button" nz-button class="ws-touch" (click)="clearItem()">
                {{ 'WMSSCAN.UI.common.cancel' | translate }}
              </button>
              <button
                type="button"
                nz-button
                nzType="primary"
                class="ws-touch"
                [disabled]="toNumber(quantity()) <= 0"
                (click)="pack()"
              >
                <i class="fa-solid fa-plus" aria-hidden="true"></i>
                {{ 'WMSSCAN.UI.pack.add' | translate }}
              </button>
            </div>
          }
          <div class="ws-actions">
            <button type="button" nz-button class="ws-touch" (click)="step.set('weight')">
              <i class="fa-solid fa-weight-scale" aria-hidden="true"></i>
              {{ 'WMSSCAN.UI.pack.toWeight' | translate }}
            </button>
          </div>
        </div>
      }
      @case ('weight') {
        <div class="ws-panel">
          <p style="font-size: 18px; margin: 0">{{ 'WMSSCAN.UI.pack.weigh' | translate }}</p>
          <div class="form-grid" style="margin-top: 12px">
            <div class="field">
              <label for="ws-pack-weight">{{ 'WMSSCAN.UI.pack.grossWeight' | translate }}</label>
              <input
                id="ws-pack-weight"
                nz-input
                class="ws-touch"
                type="number"
                min="0"
                step="0.001"
                inputmode="decimal"
                [(ngModel)]="grossWeight"
              />
            </div>
            <div class="field">
              <label for="ws-pack-seal">{{ 'WMSSCAN.UI.pack.sealNumber' | translate }}</label>
              <input id="ws-pack-seal" nz-input class="ws-touch" [(ngModel)]="sealNumber" />
            </div>
          </div>
          <div class="ws-actions">
            <button type="button" nz-button class="ws-touch" (click)="step.set('item')">
              {{ 'WMSSCAN.UI.pack.backToItems' | translate }}
            </button>
            <button
              type="button"
              nz-button
              class="ws-touch"
              [disabled]="!hasWeight()"
              (click)="checkWeight()"
            >
              <i class="fa-solid fa-scale-balanced" aria-hidden="true"></i>
              {{ 'WMSSCAN.UI.pack.checkWeight' | translate }}
            </button>
            <button
              type="button"
              nz-button
              nzType="primary"
              class="ws-touch"
              [disabled]="!hasWeight()"
              (click)="seal()"
            >
              <i class="fa-solid fa-lock" aria-hidden="true"></i>
              {{ 'WMSSCAN.UI.pack.seal' | translate }}
            </button>
          </div>
        </div>
      }
      @default {
        <div class="ws-panel">
          <p style="font-size: 18px; margin: 0">
            <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.pack.sealed' | translate }}
          </p>
          <div class="ws-actions">
            <button type="button" nz-button nzType="primary" class="ws-touch" (click)="newParcel()">
              {{ 'WMSSCAN.UI.pack.next' | translate }}
            </button>
          </div>
        </div>
      }
    }

    @if (packed().length > 0) {
      <h3>{{ 'WMSSCAN.UI.pack.log' | translate }}</h3>
      <ul class="ws-feed">
        @for (line of packed(); track $index) {
          <li>
            <strong>{{ line.quantity }}</strong>
            <span class="mono">{{ line.sku }}</span>
          </li>
        }
      </ul>
    }
  `,
})
export class WsPackingComponent {
  private readonly actions = inject(WsScanActions);
  private readonly queue = inject(OfflineQueueService);

  protected readonly containerTypes = WS_CONTAINER_TYPES;
  protected readonly toNumber = toNumber;

  protected readonly step = signal<PackingStep>('container');
  protected readonly containerMode = signal<ContainerMode>('existing');
  protected readonly unit = signal<WsPackedUnit | null>(null);
  protected readonly binCode = signal('');
  protected readonly containerType = signal<WsContainerType>('carton');
  protected readonly itemScan = signal<string | null>(null);
  protected readonly itemSku = signal<string | null>(null);
  protected readonly quantity = signal('');
  protected readonly grossWeight = signal<number | null>(null);
  protected readonly sealNumber = signal('');
  protected readonly packed = signal<PackedLine[]>([]);

  protected readonly hasWeight = computed(() => toNumber(this.grossWeight()) > 0);

  constructor() {
    handleScansInOrder(inject(KeyboardWedgeService), inject(DestroyRef), (input) =>
      this.onScan(input.value),
    );
  }

  protected async openParcel(): Promise<void> {
    const bin = this.binCode().trim();
    if (bin === '') {
      return;
    }
    if (!this.queue.online()) {
      this.actions.announceKey('error', 'WMSSCAN.UI.pack.needsOnline');
      return;
    }
    const outcome = await this.actions.commit('packing', {
      scan: bin,
      step: 'container',
      context: { action: 'open', bin_code: bin, container_type: this.containerType() },
    });
    const data = outcome.outcome?.data as WsPackingData | undefined;
    if (outcome.status === 'posted' && data?.load_unit) {
      this.unit.set(data.load_unit);
      this.step.set('item');
    }
  }

  protected async pack(): Promise<void> {
    const current = this.unit();
    const scan = this.itemScan();
    const quantity = toNumber(this.quantity());
    if (current === null || scan === null || quantity <= 0) {
      return;
    }
    const outcome = await this.actions.commit('packing', {
      scan,
      step: 'item',
      quantity,
      context: { action: 'pack', load_unit_id: current.id },
    });
    if (outcome.status === 'refused') {
      return;
    }
    const data = outcome.outcome?.data as WsPackingData | undefined;
    if (data?.load_unit) {
      this.unit.set(data.load_unit);
    }
    this.packed.update((lines) =>
      [{ sku: this.itemSku() ?? scan, quantity: formatQuantity(quantity) }, ...lines].slice(0, 20),
    );
    this.clearItem();
  }

  protected clearItem(): void {
    this.itemScan.set(null);
    this.itemSku.set(null);
    this.quantity.set('');
  }

  protected async checkWeight(): Promise<void> {
    const current = this.unit();
    if (current === null || !this.hasWeight()) {
      return;
    }
    await this.actions.verify('packing', {
      scan: current.sscc ?? current.lpn,
      step: 'weight',
      context: { load_unit_id: current.id, gross_weight_kg: toNumber(this.grossWeight()) },
    });
  }

  protected async seal(): Promise<void> {
    const current = this.unit();
    if (current === null || !this.hasWeight()) {
      return;
    }
    const outcome = await this.actions.commit('packing', {
      scan: current.sscc ?? current.lpn,
      step: 'seal',
      context: {
        action: 'seal',
        load_unit_id: current.id,
        gross_weight_kg: toNumber(this.grossWeight()),
        seal_number: this.sealNumber().trim() || undefined,
      },
    });
    if (outcome.status === 'refused') {
      return;
    }
    const data = outcome.outcome?.data as WsPackingData | undefined;
    if (data?.load_unit) {
      this.unit.set(data.load_unit);
    }
    this.step.set('sealed');
  }

  protected newParcel(): void {
    this.unit.set(null);
    this.binCode.set('');
    this.grossWeight.set(null);
    this.sealNumber.set('');
    this.packed.set([]);
    this.clearItem();
    this.step.set('container');
  }

  private async onScan(value: string): Promise<void> {
    switch (this.step()) {
      case 'container':
        if (this.containerMode() === 'new') {
          this.binCode.set(value);
        } else {
          await this.openExisting(value);
        }
        break;
      case 'item':
        await this.checkItem(value);
        break;
      default:
        break;
    }
  }

  private async openExisting(value: string): Promise<void> {
    const result = await this.actions.verify<{ load_unit: WsPackedUnit }>('packing', {
      scan: value,
      step: 'container',
    });
    if (result === null || !result.accepted) {
      return;
    }
    if (result.offline) {
      this.actions.announceKey('error', 'WMSSCAN.UI.pack.needsOnline');
      return;
    }
    this.unit.set(result.data.load_unit);
    this.step.set('item');
  }

  private async checkItem(value: string): Promise<void> {
    const current = this.unit();
    if (current === null) {
      return;
    }
    const result = await this.actions.verify<{ quantity?: string }>('packing', {
      scan: value,
      step: 'item',
      context: { load_unit_id: current.id },
    });
    if (result === null || !result.accepted) {
      return;
    }
    this.itemScan.set(value);
    this.itemSku.set(result.resolution?.item?.sku ?? null);
    this.quantity.set(formatQuantity(result.data.quantity ?? '1'));
  }
}
