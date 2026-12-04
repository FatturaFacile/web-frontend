import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { WpLabelFormat, WpParcel } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CartonizePanelComponent } from '../wms-logistics/cartonize-panel.component';
import { PackingWorkbenchStore, WavePickingLookupStore } from './wms-picking.stores';
import {
  openBlob,
  packedElsewhere,
  parcelWeight,
  remainingUnits,
  saveBlob,
  theoreticalWeight,
  toNumber,
  trimQuantity,
} from './wms-picking.util';
import { WpTagComponent } from './wp-tag.component';

/** Poll interval of a connected scale (milliseconds). */
const SCALE_POLL_MS = 1500;

/**
 * Packing workbench for a touch screen: one universal scan (order, wave, tote or cart compartment) opens the packing of
 * an order, the picked goods go into one or more parcels, the weight comes from the scale (or is typed, or is the
 * theoretical one) and a single click closes the order: delivery note, SSCC labels and packing list.
 */
@Component({
  selector: 'app-packing-workbench',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
    WpTagComponent,
    CartonizePanelComponent,
  ],
  providers: [PackingWorkbenchStore],
  styleUrl: './wms-picking.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.WMS_PACKING_WORKBENCH' | translate"
      [subtitle]="'WMSPICK.UI.pack.subtitle' | translate"
    ></app-page-header>

    @if (store.feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="pack-feedback"
        role="alert"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <div class="toolbar pack-toolbar">
      <label class="field" for="pack-station">
        <span>{{ 'WMSPICK.UI.field.station' | translate }}</span>
        <nz-select
          nzId="pack-station"
          [ngModel]="store.stationId()"
          (ngModelChange)="selectStation($event)"
        >
          @for (station of lookups.activeStations(); track station.id) {
            <nz-option
              [nzValue]="station.id"
              [nzLabel]="station.code + ' · ' + station.name"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field wide" for="pack-scan">
        <span>{{ 'WMSPICK.UI.pack.scanPrompt' | translate }}</span>
        <input
          #scanInput
          id="pack-scan"
          class="pack-input mono"
          type="text"
          autocomplete="off"
          inputmode="none"
          data-test="pack-scan"
          [disabled]="store.stationId() === null || store.busy()"
          [(ngModel)]="code"
          (keydown.enter)="submitScan()"
        />
      </label>
      <button nz-button nzSize="large" data-test="pack-fullscreen" (click)="toggleFullscreen()">
        <i class="fa-solid fa-expand" aria-hidden="true"></i>
        {{ 'WMSPICK.UI.pack.fullscreen' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.busy()">
      @if (store.lastClose(); as closed) {
        <div class="pack-card" data-test="pack-closed">
          <h2>{{ 'WMSPICK.UI.pack.orderClosed' | translate }}</h2>
          <p>
            {{ 'WMSPICK.UI.pack.deliveryNote' | translate }}:
            <strong class="mono">{{ closed.delivery_note.number }}</strong> ·
            {{ 'WMSPICK.UI.pack.parcels' | translate }}: {{ closed.packing_list.parcel_count }} ·
            {{ closed.packing_list.total_weight_kg }} kg
          </p>
          <div class="pack-actions">
            <button nz-button nzSize="large" (click)="downloadPackingList(closed.session.id)">
              {{ 'WMSPICK.UI.pack.packingList' | translate }}
            </button>
            @if (closed.next_order; as next) {
              <button
                nz-button
                nzSize="large"
                nzType="primary"
                data-test="pack-next"
                (click)="scanNext(next.order_number)"
              >
                {{ 'WMSPICK.UI.pack.nextOrder' | translate }} {{ next.order_number }}
              </button>
            }
          </div>
        </div>
      } @else if (store.session(); as session) {
        <div class="pack-card" data-test="pack-order">
          <div class="pack-head">
            <h2>{{ session.order?.order_number }}</h2>
            <span>{{ session.order?.customer }}</span>
            @if (session.wave_order?.cart_slot_code; as slot) {
              <span class="mono">{{ slot }}</span>
            }
            <span class="spacer"></span>
            <button nz-button nzDanger data-test="pack-cancel" (click)="store.cancelSession()">
              {{ 'WMSPICK.UI.pack.cancelSession' | translate }}
            </button>
          </div>
          <address class="hint">
            @for (line of session.order?.address_lines ?? []; track $index) {
              <div>{{ line }}</div>
            }
          </address>

          <nz-table
            #lines
            nzSize="small"
            data-test="pack-lines"
            [nzData]="session.lines"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>{{ 'WMSPICK.UI.column.item' | translate }}</th>
                <th>{{ 'WMSPICK.UI.column.ordered' | translate }}</th>
                <th>{{ 'WMSPICK.UI.column.picked' | translate }}</th>
                <th>{{ 'WMSPICK.UI.column.packed' | translate }}</th>
                <th>{{ 'WMSPICK.UI.column.remaining' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of lines.data; track line.sales_order_line_id) {
                <tr>
                  <td>
                    {{ line.sku }}
                    <div class="hint">{{ line.description }}</div>
                  </td>
                  <td>{{ trim(line.ordered) }}</td>
                  <td>{{ trim(line.picked) }}</td>
                  <td>{{ trim(line.packed) }}</td>
                  <td>{{ trim(line.remaining) }}</td>
                </tr>
              }
            </tbody>
          </nz-table>

          @if (session.picking_wave_id !== null) {
            <div class="pack-ventilation" data-test="pack-ventilation">
              <label class="field wide" for="pack-ventilate">
                <span>{{ 'WMSPICK.UI.pack.ventilate' | translate }}</span>
                <input
                  id="pack-ventilate"
                  class="pack-input mono"
                  type="text"
                  autocomplete="off"
                  inputmode="none"
                  [(ngModel)]="ventilateCode"
                  (keydown.enter)="ventilate()"
                />
              </label>
              @if (store.ventilation(); as ventilation) {
                <div class="hint">{{ ventilation.sku }} · {{ ventilation.name }}</div>
                <ul class="plain-list">
                  @for (target of ventilation.targets; track target.sales_order_line_id) {
                    <li>
                      <strong class="mono">{{
                        target.cart_slot_code ?? target.tote_barcode ?? '-'
                      }}</strong>
                      · {{ target.order_number }} · {{ trim(target.remaining) }}
                    </li>
                  }
                </ul>
              }
            </div>
          }

          @if (session.status === 'open' || session.status === 'weighing') {
            <app-cartonize-panel
              [sessionId]="session.id"
              (applied)="store.refreshSession()"
            ></app-cartonize-panel>
          }

          <h3 class="section-title">{{ 'WMSPICK.UI.pack.parcels' | translate }}</h3>
          <div class="pack-actions" data-test="pack-parcels">
            @for (parcel of store.parcels(); track parcel.id) {
              <button
                nz-button
                nzSize="large"
                [nzType]="parcel.id === store.selectedParcelId() ? 'primary' : 'default'"
                (click)="store.selectParcel(parcel.id)"
              >
                #{{ parcel.parcel_number }}
                <app-wp-tag
                  [value]="parcel.status"
                  [color]="parcel.status === 'closed' ? 'success' : 'default'"
                  [icon]="parcel.status === 'closed' ? 'fa-solid fa-lock' : 'fa-solid fa-box-open'"
                />
              </button>
            }
            <button
              nz-button
              nzSize="large"
              data-test="pack-add-parcel"
              (click)="store.addParcel(null)"
            >
              <i class="fa-solid fa-plus" aria-hidden="true"></i>
              {{ 'WMSPICK.UI.pack.addParcel' | translate }}
            </button>
          </div>

          @if (store.selectedParcel(); as parcel) {
            <div class="pack-parcel" data-test="pack-parcel">
              @if (parcel.status === 'open') {
                <div class="toolbar">
                  <label class="field" for="pack-packaging">
                    <span>{{ 'WMSPICK.UI.pack.packaging' | translate }}</span>
                    <nz-select
                      nzId="pack-packaging"
                      nzAllowClear
                      [ngModel]="packaging()"
                      (ngModelChange)="packaging.set($event)"
                    >
                      @for (type of session.packaging_types; track type.code) {
                        <nz-option
                          [nzValue]="type.code"
                          [nzLabel]="
                            type.code +
                            ' (' +
                            type.length_cm +
                            '×' +
                            type.width_cm +
                            '×' +
                            type.height_cm +
                            ')'
                          "
                        ></nz-option>
                      }
                    </nz-select>
                  </label>
                </div>

                <div class="pack-content">
                  @for (line of session.lines; track line.sales_order_line_id) {
                    <label class="field" [for]="'pack-qty-' + line.sales_order_line_id">
                      <span>{{ line.sku }}</span>
                      <nz-input-number
                        [nzId]="'pack-qty-' + line.sales_order_line_id"
                        [nzMin]="0"
                        [nzMax]="maxFor(line.sales_order_line_id, line.picked)"
                        [nzStep]="1"
                        [ngModel]="content()[line.sales_order_line_id] ?? 0"
                        (ngModelChange)="setQuantity(line.sales_order_line_id, $event)"
                      ></nz-input-number>
                    </label>
                  }
                </div>

                <div class="pack-weight" data-test="pack-weight">
                  <span
                    >{{ 'WMSPICK.UI.pack.theoretical' | translate }}:
                    <strong>{{ theoretical() }} kg</strong></span
                  >
                  <span>
                    {{ 'WMSPICK.UI.pack.scale' | translate }}:
                    <strong>{{
                      store.scale()?.available
                        ? store.scale()?.weight_kg + ' kg'
                        : ('WMSPICK.UI.pack.scaleOffline' | translate)
                    }}</strong>
                  </span>
                  <span
                    >{{ 'WMSPICK.UI.pack.recorded' | translate }}:
                    <strong>{{ recorded(parcel) }} kg</strong>
                    <app-wp-tag [value]="parcel.weight_source"
                  /></span>
                </div>

                <div class="pack-actions">
                  <button
                    nz-button
                    nzSize="large"
                    data-test="pack-save-content"
                    (click)="saveContent(parcel.id)"
                  >
                    {{ 'WMSPICK.UI.pack.saveContent' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="large"
                    [disabled]="!store.scale()?.available"
                    data-test="pack-weigh-scale"
                    (click)="store.recordWeight(parcel.id, 'scale')"
                  >
                    {{ 'WMSPICK.UI.pack.useScale' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="large"
                    data-test="pack-weigh-theoretical"
                    (click)="store.recordWeight(parcel.id, 'theoretical')"
                  >
                    {{ 'WMSPICK.UI.pack.useTheoretical' | translate }}
                  </button>
                  <label class="field" for="pack-manual">
                    <span>{{ 'WMSPICK.UI.pack.manualWeight' | translate }}</span>
                    <nz-input-number
                      nzId="pack-manual"
                      [nzMin]="0"
                      [nzStep]="0.1"
                      [nzPrecision]="3"
                      [ngModel]="manualWeight()"
                      (ngModelChange)="manualWeight.set($event)"
                    ></nz-input-number>
                  </label>
                  <button
                    nz-button
                    nzSize="large"
                    [disabled]="!manualWeight()"
                    data-test="pack-weigh-manual"
                    (click)="store.recordWeight(parcel.id, 'manual', manualWeight() ?? undefined)"
                  >
                    {{ 'WMSPICK.UI.pack.saveWeight' | translate }}
                  </button>
                  <button nz-button nzSize="large" nzDanger (click)="store.deleteParcel(parcel.id)">
                    {{ 'WMSPICK.UI.pack.deleteParcel' | translate }}
                  </button>
                </div>
              } @else {
                <p>
                  <span class="mono">{{ parcel.sscc_code }}</span> · {{ recorded(parcel) }} kg
                </p>
                <div class="pack-actions">
                  <button nz-button nzSize="large" (click)="downloadLabel(parcel, 'zpl')">
                    {{ 'WMSPICK.UI.pack.labelZpl' | translate }}
                  </button>
                  <button nz-button nzSize="large" (click)="downloadLabel(parcel, 'pdf')">
                    {{ 'WMSPICK.UI.pack.labelPdf' | translate }}
                  </button>
                </div>
              }
            </div>
          }

          <div class="pack-actions pack-finish">
            <label class="field" for="pack-format">
              <span>{{ 'WMSPICK.UI.pack.labelFormat' | translate }}</span>
              <nz-select
                nzId="pack-format"
                [ngModel]="format()"
                (ngModelChange)="format.set($event)"
              >
                <nz-option nzValue="ZPL" nzLabel="ZPL"></nz-option>
                <nz-option nzValue="PDF" nzLabel="PDF"></nz-option>
              </nz-select>
            </label>
            <button
              nz-button
              nzSize="large"
              nzType="primary"
              data-test="pack-close-order"
              [disabled]="remaining() > 0 && !hasDraftContent()"
              (click)="closeOrder()"
            >
              <i class="fa-solid fa-check" aria-hidden="true"></i>
              {{ 'WMSPICK.UI.pack.closeOrder' | translate }}
            </button>
          </div>
        </div>
      }
    </nz-spin>
  `,
  styles: [
    `
      .pack-card {
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 20px;
        border: 1px solid var(--ff-color-border, var(--ant-color-border));
        border-radius: 12px;
      }
      .pack-head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 12px;
      }
      .pack-head h2 {
        margin: 0;
      }
      .pack-input {
        min-height: 56px;
        padding: 8px 12px;
        font-size: 22px;
        border: 2px solid var(--ff-color-primary, var(--ant-color-primary));
        border-radius: 8px;
      }
      .pack-actions,
      .pack-content,
      .pack-weight {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: 12px;
      }
      .pack-actions button,
      .pack-toolbar button {
        min-height: 48px;
        min-width: 48px;
      }
    `,
  ],
})
export class PackingWorkbenchComponent {
  /** Query parameter `?scan=`: a wave, order or tote to open on arrival (from the wave detail page). */
  readonly scan = input<string | undefined>(undefined);

  protected readonly store = inject(PackingWorkbenchStore);
  protected readonly lookups = inject(WavePickingLookupStore);

  protected code = '';
  protected ventilateCode = '';
  protected readonly format = signal<WpLabelFormat>('ZPL');
  protected readonly packaging = signal<string | null>(null);
  protected readonly manualWeight = signal<number | null>(null);
  protected readonly content = signal<Record<string, number>>({});

  private readonly scanInput = viewChild<ElementRef<HTMLInputElement>>('scanInput');
  private readonly destroyRef = inject(DestroyRef);
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private autoScanned = false;

  protected readonly remaining = computed(() => remainingUnits(this.store.session()?.lines ?? []));
  protected readonly hasDraftContent = computed(() =>
    Object.values(this.content()).some((quantity) => quantity > 0),
  );
  protected readonly theoretical = computed(() => {
    const session = this.store.session();
    const tare =
      session?.packaging_types.find((type) => type.code === this.packaging())?.tare_kg ?? 0;
    const items = Object.entries(this.content()).map(([id, quantity]) => ({
      sales_order_line_id: id,
      quantity,
    }));
    return theoreticalWeight(items, session?.lines ?? [], tare).toFixed(3);
  });

  constructor() {
    void this.lookups.load();
    this.destroyRef.onDestroy(() => this.stopPolling());

    // Opens the order a link points to, once the stations are known.
    effect(() => {
      const target = this.scan();
      const stations = this.lookups.activeStations();

      if (target && !this.autoScanned && stations.length > 0) {
        this.autoScanned = true;
        this.store.selectStation(this.store.stationId() ?? stations[0].id);
        void this.store.scan(target);
      }
    });

    // The content editor follows the selected parcel.
    effect(() => {
      const parcel = this.store.selectedParcel();
      const next: Record<string, number> = {};
      for (const item of parcel?.items ?? []) {
        next[item.sales_order_line_id] = toNumber(item.quantity);
      }
      this.content.set(next);
      this.packaging.set(parcel?.packaging_type_code ?? null);
    });

    // A connected scale is polled while a parcel is being weighed.
    effect(() => {
      const station = this.lookups
        .stations()
        .find((candidate) => candidate.id === this.store.stationId());
      const weighing = this.store.selectedParcel()?.status === 'open';
      this.stopPolling();

      if (
        station &&
        weighing &&
        (station.scale_mode === 'serial_bridge' || station.scale_mode === 'network_tcp')
      ) {
        void this.store.pollScale();
        this.pollTimer = setInterval(() => void this.store.pollScale(), SCALE_POLL_MS);
      }
    });

    effect(() => {
      this.store.session();
      this.store.lastClose();
      queueMicrotask(() => this.scanInput()?.nativeElement.focus());
    });
  }

  protected selectStation(stationId: string | null): void {
    this.store.selectStation(stationId);
  }

  protected async submitScan(): Promise<void> {
    const barcode = this.code;
    this.code = '';
    await this.store.scan(barcode);
  }

  protected scanNext(orderNumber: string): void {
    void this.store.scan(orderNumber);
  }

  protected async ventilate(): Promise<void> {
    const barcode = this.ventilateCode;
    this.ventilateCode = '';
    await this.store.ventilate(barcode);
  }

  protected maxFor(lineId: string, picked: string): number {
    const parcelId = this.store.selectedParcelId();
    return Math.max(0, toNumber(picked) - packedElsewhere(lineId, this.store.parcels(), parcelId));
  }

  protected setQuantity(lineId: string, value: number | null): void {
    this.content.update((current) => ({ ...current, [lineId]: Math.max(0, value ?? 0) }));
  }

  protected async saveContent(parcelId: string): Promise<void> {
    await this.store.updateParcel(parcelId, {
      packaging_type_code: this.packaging(),
      items: this.draftItems(),
    });
  }

  protected recorded(parcel: WpParcel): string {
    return parcelWeight(parcel).toFixed(3);
  }

  protected trim(value: string): string {
    return trimQuantity(value);
  }

  /** One click: saves the open parcel, closes the order and hands out the labels and the packing list. */
  protected async closeOrder(): Promise<void> {
    const open = this.store.selectedParcel();

    if (
      open?.status === 'open' &&
      this.hasDraftContent() &&
      !(await this.store.updateParcel(open.id, {
        packaging_type_code: this.packaging(),
        items: this.draftItems(),
      }))
    ) {
      return;
    }

    const result = await this.store.closeOrder(this.format());

    if (result === null) {
      return;
    }

    const list = await this.store.downloadPackingList(result.session.id);
    if (list !== null) {
      openBlob(list);
    }

    const extension = this.format() === 'PDF' ? 'pdf' : 'zpl';
    for (const parcel of result.session.parcels) {
      const label = await this.store.downloadLabel(parcel.id, extension);
      if (label !== null) {
        saveBlob(label, `${parcel.sscc_code ?? parcel.id}.${extension}`);
      }
    }
  }

  protected async downloadLabel(parcel: WpParcel, format: 'zpl' | 'pdf'): Promise<void> {
    const blob = await this.store.downloadLabel(parcel.id, format);
    if (blob !== null) {
      saveBlob(blob, `${parcel.sscc_code ?? parcel.id}.${format}`);
    }
  }

  protected async downloadPackingList(sessionId: string): Promise<void> {
    const blob = await this.store.downloadPackingList(sessionId);
    if (blob !== null) {
      openBlob(blob);
    }
  }

  protected toggleFullscreen(): void {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  }

  private draftItems(): { sales_order_line_id: string; quantity: number }[] {
    return Object.entries(this.content())
      .filter(([, quantity]) => quantity > 0)
      .map(([sales_order_line_id, quantity]) => ({ sales_order_line_id, quantity }));
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }
}
