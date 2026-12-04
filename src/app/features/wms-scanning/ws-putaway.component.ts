import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTableModule } from 'ng-zorro-antd/table';
import { WsPutawaySource, WsPutawaySourceData, WsPutawaySuggestion, WsScanContext } from '@core';
import { TranslatePipe } from '@shared';
import { KeyboardWedgeService } from './keyboard-wedge.service';
import { OfflineQueueService } from './offline-queue.service';
import { handleScansInOrder } from './ws-mode.util';
import { WsScanActions } from './ws.actions';
import { toNumber } from './ws.util';

type PutawayKind = 'load_unit' | 'item';
type PutawayStep = 'bin' | 'source' | 'destination';

/** Putaway: scan a load unit (or an item with its source bin), see the suggested bins, scan the destination bin. */
@Component({
  selector: 'app-ws-putaway',
  imports: [
    FormsModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzTableModule,
    TranslatePipe,
  ],
  styleUrl: './ws.scss',
  template: `
    <div
      class="ws-actions"
      role="group"
      [attr.aria-label]="'WMSSCAN.UI.put.sourceKind' | translate"
    >
      <button
        type="button"
        nz-button
        class="ws-touch"
        [nzType]="kind() === 'load_unit' ? 'primary' : 'default'"
        [attr.aria-pressed]="kind() === 'load_unit'"
        (click)="setKind('load_unit')"
      >
        <i class="fa-solid fa-pallet" aria-hidden="true"></i>
        {{ 'WMSSCAN.UI.put.kindLoadUnit' | translate }}
      </button>
      <button
        type="button"
        nz-button
        class="ws-touch"
        [nzType]="kind() === 'item' ? 'primary' : 'default'"
        [attr.aria-pressed]="kind() === 'item'"
        (click)="setKind('item')"
      >
        <i class="fa-solid fa-box" aria-hidden="true"></i>
        {{ 'WMSSCAN.UI.put.kindItem' | translate }}
      </button>
    </div>

    <div class="ws-panel" style="margin-top: 16px">
      <p style="font-size: 18px; margin: 0">{{ 'WMSSCAN.UI.put.prompt_' + step() | translate }}</p>
      @if (kind() === 'item') {
        <dl class="ws-facts" style="margin-top: 12px">
          <div>
            <dt>{{ 'WMSSCAN.UI.put.sourceBin' | translate }}</dt>
            <dd class="mono">{{ sourceBin() ?? '—' }}</dd>
          </div>
        </dl>
        @if (sourceBin() !== null) {
          <div class="ws-actions">
            <button type="button" nz-button class="ws-touch" (click)="changeBin()">
              {{ 'WMSSCAN.UI.put.changeBin' | translate }}
            </button>
          </div>
        }
        <div class="field" style="margin-top: 12px; max-width: 220px">
          <label for="ws-put-qty">{{ 'WMSSCAN.UI.common.quantity' | translate }}</label>
          <input
            id="ws-put-qty"
            nz-input
            class="ws-touch"
            type="number"
            min="0"
            inputmode="decimal"
            [(ngModel)]="quantity"
          />
        </div>
      }
    </div>

    @if (source(); as current) {
      <div class="ws-panel">
        <h3 style="margin-top: 0">{{ 'WMSSCAN.UI.put.sourceTitle' | translate }}</h3>
        <dl class="ws-facts">
          @if (current.type === 'load_unit') {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.lpn' | translate }}</dt>
              <dd class="mono">{{ current.lpn }}</dd>
            </div>
            @if (current.sscc) {
              <div>
                <dt>{{ 'WMSSCAN.UI.res.sscc' | translate }}</dt>
                <dd class="mono">{{ current.sscc }}</dd>
              </div>
            }
          } @else {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.sku' | translate }}</dt>
              <dd class="mono">{{ current.sku }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.common.quantity' | translate }}</dt>
              <dd>{{ current.quantity }}</dd>
            </div>
          }
        </dl>

        <h4 style="margin: 16px 0 8px">{{ 'WMSSCAN.UI.put.suggested' | translate }}</h4>
        <nz-table
          #suggestionTable
          [nzData]="suggestions()"
          nzSize="small"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'WMSSCAN.UI.res.bin' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.put.zone' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.put.score' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of suggestionTable.data; track row.bin_id) {
              <tr [class.ws-selected]="selected() === row.code">
                <td class="mono">{{ row.full_path_code ?? row.code }}</td>
                <td>{{ row.zone_code ?? '' }}</td>
                <td>{{ row.score ?? '' }}</td>
                <td>
                  <button
                    type="button"
                    nz-button
                    class="ws-touch"
                    [nzType]="selected() === row.code ? 'primary' : 'default'"
                    (click)="select(row)"
                  >
                    {{ 'WMSSCAN.UI.put.choose' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <div class="ws-actions">
          <label
            for="ws-put-override"
            nzId="ws-put-override"
            nz-checkbox
            [(ngModel)]="allowOverride"
            >{{ 'WMSSCAN.UI.put.override' | translate }}</label
          >
        </div>
        <div class="ws-actions">
          <button type="button" nz-button class="ws-touch" (click)="reset()">
            {{ 'WMSSCAN.UI.common.cancel' | translate }}
          </button>
          <button
            type="button"
            nz-button
            nzType="primary"
            class="ws-touch"
            [disabled]="selected() === null"
            (click)="confirmSelected()"
          >
            <i class="fa-solid fa-check" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.put.confirm' | translate }}
          </button>
        </div>
      </div>
    }

    @if (done().length > 0) {
      <h3>{{ 'WMSSCAN.UI.put.log' | translate }}</h3>
      <ul class="ws-feed">
        @for (entry of done(); track $index) {
          <li>
            <span class="mono">{{ entry.what }}</span>
            <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
            <span class="mono">{{ entry.to }}</span>
          </li>
        }
      </ul>
    }
  `,
})
export class WsPutawayComponent {
  private readonly actions = inject(WsScanActions);
  private readonly queue = inject(OfflineQueueService);

  protected readonly kind = signal<PutawayKind>('load_unit');
  protected readonly step = signal<PutawayStep>('source');
  protected readonly sourceBin = signal<string | null>(null);
  protected readonly quantity = signal<number | null>(1);
  protected readonly source = signal<WsPutawaySource | null>(null);
  protected readonly sourceScan = signal<string | null>(null);
  protected readonly suggestions = signal<WsPutawaySuggestion[]>([]);
  protected readonly selected = signal<string | null>(null);
  protected readonly allowOverride = signal(false);
  protected readonly done = signal<{ what: string; to: string }[]>([]);

  protected readonly sourceContext = computed<WsScanContext>(() => {
    const current = this.source();
    if (current === null) {
      return {};
    }
    return current.type === 'load_unit'
      ? { load_unit_id: current.id }
      : {
          stock_item_id: current.stock_item_id,
          lot_id: current.lot_id ?? undefined,
          source_bin_code: this.sourceBin() ?? undefined,
        };
  });

  constructor() {
    handleScansInOrder(inject(KeyboardWedgeService), inject(DestroyRef), (input) =>
      this.onScan(input.value),
    );
  }

  protected setKind(kind: PutawayKind): void {
    this.kind.set(kind);
    this.reset();
  }

  protected reset(): void {
    this.source.set(null);
    this.sourceScan.set(null);
    this.suggestions.set([]);
    this.selected.set(null);
    this.allowOverride.set(false);
    this.step.set(this.kind() === 'item' && this.sourceBin() === null ? 'bin' : 'source');
  }

  protected changeBin(): void {
    this.sourceBin.set(null);
    this.reset();
  }

  protected select(row: WsPutawaySuggestion): void {
    this.selected.set(row.code);
  }

  protected async confirmSelected(): Promise<void> {
    const code = this.selected();
    if (code !== null) {
      await this.post(code, code);
    }
  }

  private async onScan(value: string): Promise<void> {
    if (this.kind() === 'item' && this.step() === 'bin') {
      await this.scanSourceBin(value);
    } else if (this.step() === 'destination' || this.source() !== null) {
      await this.scanDestination(value);
    } else {
      await this.scanSource(value);
    }
  }

  private async scanSourceBin(value: string): Promise<void> {
    if (!this.queue.online()) {
      this.sourceBin.set(value);
      this.step.set('source');
      return;
    }
    const found = await this.actions.resolveScan(value);
    const bin = found?.resolution.bin;
    if (bin) {
      this.sourceBin.set(bin.code);
      this.step.set('source');
    }
  }

  private async scanSource(value: string): Promise<void> {
    const result = await this.actions.verify<WsPutawaySourceData>('putaway', {
      scan: value,
      step: 'source',
      quantity: this.kind() === 'item' ? toNumber(this.quantity()) || undefined : undefined,
      context: this.kind() === 'item' ? { source_bin_code: this.sourceBin() ?? undefined } : {},
    });
    if (result === null || !result.accepted) {
      return;
    }
    if (result.offline) {
      // The source record and the suggestions come from the server: a move cannot be queued blind.
      this.actions.announceKey('error', 'WMSSCAN.UI.put.needsOnline');
      return;
    }
    this.source.set(result.data.source);
    this.sourceScan.set(value);
    this.suggestions.set(result.data.suggestions);
    this.selected.set(result.data.suggestions[0]?.code ?? null);
    this.step.set('destination');
  }

  private async scanDestination(value: string): Promise<void> {
    const check = await this.actions.verify<{ bin: { id: string; code: string } }>('putaway', {
      scan: value,
      step: 'destination',
      context: { ...this.sourceContext(), allow_override: this.allowOverride() || undefined },
    });
    if (check === null || !check.accepted) {
      return;
    }
    await this.post(value, check.offline ? value : check.data.bin.code);
  }

  private async post(scan: string, destinationCode: string): Promise<void> {
    const current = this.source();
    if (current === null) {
      return;
    }
    const outcome = await this.actions.commit('putaway', {
      scan,
      step: 'destination',
      quantity: current.type === 'item' ? toNumber(current.quantity) || undefined : undefined,
      context: {
        ...this.sourceContext(),
        destination_bin_code: destinationCode,
        allow_override: this.allowOverride() || undefined,
      },
    });
    if (outcome.status === 'refused') {
      return;
    }
    const what =
      current.type === 'load_unit' ? (current.lpn ?? current.id ?? '') : (current.sku ?? '');
    this.done.update((entries) => [{ what, to: destinationCode }, ...entries].slice(0, 15));
    this.reset();
  }
}
