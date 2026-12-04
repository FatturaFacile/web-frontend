import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { WS_SHORT_REASONS, WsPickItemData, WsShortReason, WsSnapshotPickLine } from '@core';
import { TranslatePipe } from '@shared';
import { KeyboardWedgeService } from './keyboard-wedge.service';
import { OfflineQueueService } from './offline-queue.service';
import { handleScansInOrder } from './ws-mode.util';
import { WsLabelPipe, WsTagComponent } from './ws-shared.components';
import { WsScanActions } from './ws.actions';
import { formatQuantity, stubPickLine, toNumber } from './ws.util';
import { WsTerminalStore } from './ws.stores';

/** Guided picking: the lines in route order, the bin and the item each checked before the quantity is confirmed. */
@Component({
  selector: 'app-ws-picking',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzProgressModule,
    NzSelectModule,
    NzTableModule,
    TranslatePipe,
    WsLabelPipe,
    WsTagComponent,
  ],
  styleUrl: './ws.scss',
  template: `
    @if (line(); as current) {
      <div class="ws-panel">
        <div class="ws-actions" style="margin-top: 0">
          <app-ws-tag
            [value]="binVerified() ? 'verified' : 'pending'"
            group="check_bin"
            [color]="binVerified() ? 'green' : 'default'"
            [icon]="binVerified() ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle'"
          ></app-ws-tag>
          <app-ws-tag
            [value]="itemVerified() ? 'verified' : 'pending'"
            group="check_item"
            [color]="itemVerified() ? 'green' : 'default'"
            [icon]="itemVerified() ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle'"
          ></app-ws-tag>
        </div>

        <dl class="ws-facts" style="margin-top: 12px">
          <div>
            <dt>{{ 'WMSSCAN.UI.pick.list' | translate }}</dt>
            <dd class="mono">{{ current.pick_list_number ?? '—' }}</dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.res.bin' | translate }}</dt>
            <dd class="mono" style="font-size: 24px">{{ current.bin_code ?? '—' }}</dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.res.sku' | translate }}</dt>
            <dd class="mono" style="font-size: 24px">{{ current.sku ?? '—' }}</dd>
          </div>
          @if (current.lot_number) {
            <div>
              <dt>{{ 'WMSSCAN.UI.res.lot' | translate }}</dt>
              <dd class="mono">{{ current.lot_number }}</dd>
            </div>
          }
          <div>
            <dt>{{ 'WMSSCAN.UI.pick.toPick' | translate }}</dt>
            <dd style="font-size: 24px">{{ toPick() }}</dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.pick.scanned' | translate }}</dt>
            <dd style="font-size: 24px">{{ scanned() }}</dd>
          </div>
        </dl>
        <nz-progress
          style="margin-top: 12px"
          [nzPercent]="progress()"
          [nzStatus]="progress() >= 100 ? 'success' : 'active'"
        ></nz-progress>

        <p style="font-size: 18px; margin: 12px 0 0">
          {{ (binVerified() ? 'WMSSCAN.UI.pick.scanItem' : 'WMSSCAN.UI.pick.scanBin') | translate }}
        </p>

        <div class="field" style="margin-top: 12px">
          <label for="ws-pick-step">{{ 'WMSSCAN.UI.pick.perScan' | translate }}</label>
          <div class="ws-actions" style="margin: 0">
            <button
              type="button"
              nz-button
              class="ws-touch"
              [attr.aria-label]="'WMSSCAN.UI.common.decrease' | translate"
              (click)="stepPerScan(-1)"
            >
              <i class="fa-solid fa-minus" aria-hidden="true"></i>
            </button>
            <input
              id="ws-pick-step"
              nz-input
              class="ws-touch"
              style="width: 96px; text-align: center"
              type="number"
              min="1"
              inputmode="decimal"
              [(ngModel)]="perScan"
            />
            <button
              type="button"
              nz-button
              class="ws-touch"
              [attr.aria-label]="'WMSSCAN.UI.common.increase' | translate"
              (click)="stepPerScan(1)"
            >
              <i class="fa-solid fa-plus" aria-hidden="true"></i>
            </button>
          </div>
        </div>

        <div class="ws-actions">
          <button type="button" nz-button class="ws-touch" (click)="back()">
            <i class="fa-solid fa-list" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.pick.backToList' | translate }}
          </button>
          <button
            type="button"
            nz-button
            nzDanger
            class="ws-touch"
            [disabled]="!binVerified()"
            (click)="openShort()"
          >
            <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.pick.short' | translate }}
          </button>
          <button
            type="button"
            nz-button
            nzType="primary"
            class="ws-touch"
            [disabled]="!canConfirm()"
            (click)="confirm()"
          >
            <i class="fa-solid fa-check" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.pick.confirm' | translate }}
          </button>
        </div>
      </div>
    } @else {
      <div class="ws-panel">
        <p style="font-size: 18px; margin: 0">{{ 'WMSSCAN.UI.pick.chooseLine' | translate }}</p>
        <div class="toolbar" style="margin: 12px 0 0">
          <div class="field">
            <label for="ws-pick-id">{{ 'WMSSCAN.UI.pick.lineId' | translate }}</label>
            <input id="ws-pick-id" nz-input class="ws-touch" [(ngModel)]="lineIdText" />
          </div>
          <button
            type="button"
            nz-button
            class="ws-touch"
            [disabled]="lineIdText().trim() === ''"
            (click)="useTypedLine()"
          >
            {{ 'WMSSCAN.UI.pick.useLine' | translate }}
          </button>
          <button
            type="button"
            nz-button
            class="ws-touch"
            [nzLoading]="refreshing()"
            (click)="refresh()"
          >
            <i class="fa-solid fa-rotate" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.pick.refresh' | translate }}
          </button>
        </div>
      </div>

      @if (lines().length === 0) {
        <p class="hint">{{ 'WMSSCAN.UI.pick.noLines' | translate }}</p>
      } @else {
        <nz-table #linesTable [nzData]="lines()" nzSize="small" [nzPageSize]="10">
          <thead>
            <tr>
              <th>{{ 'WMSSCAN.UI.pick.list' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.pick.sequence' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.res.bin' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.res.sku' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.pick.toPick' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of linesTable.data; track row.pick_line_id) {
              <tr>
                <td class="mono">{{ row.pick_list_number ?? '' }}</td>
                <td>{{ row.sequence ?? '' }}</td>
                <td class="mono">{{ row.bin_code ?? '' }}</td>
                <td class="mono">
                  {{ row.sku ?? '' }}
                  @if (row.lot_number) {
                    <span class="hint"> · {{ row.lot_number }}</span>
                  }
                </td>
                <td>{{ formatQuantity(row.quantity_to_pick) }}</td>
                <td>
                  <button
                    type="button"
                    nz-button
                    nzType="primary"
                    class="ws-touch"
                    (click)="select(row)"
                  >
                    {{ 'WMSSCAN.UI.pick.start' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    }

    <nz-modal
      [nzVisible]="shortOpen()"
      [nzTitle]="'WMSSCAN.UI.pick.shortTitle' | translate"
      [nzOkText]="'WMSSCAN.UI.pick.shortConfirm' | translate"
      [nzCancelText]="'WMSSCAN.UI.common.cancel' | translate"
      [nzOkDisabled]="shortReason() === null"
      [nzOkLoading]="terminal.busy()"
      (nzOnCancel)="shortOpen.set(false)"
      (nzOnOk)="confirmShort()"
    >
      <ng-container *nzModalContent>
        <div class="form-grid">
          <div class="field">
            <label for="ws-pick-reason">{{ 'WMSSCAN.UI.pick.reason' | translate }}</label>
            <nz-select nzId="ws-pick-reason" [(ngModel)]="shortReason" nzSize="large">
              @for (reason of reasons; track reason) {
                <nz-option [nzValue]="reason" [nzLabel]="reason | wsLabel: 'reason'"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="ws-pick-short-qty">{{ 'WMSSCAN.UI.pick.shortQuantity' | translate }}</label>
            <input
              id="ws-pick-short-qty"
              nz-input
              class="ws-touch"
              type="number"
              min="0"
              inputmode="decimal"
              [(ngModel)]="shortQuantity"
            />
          </div>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class WsPickingComponent {
  private readonly actions = inject(WsScanActions);
  private readonly queue = inject(OfflineQueueService);
  protected readonly terminal = inject(WsTerminalStore);

  protected readonly reasons = WS_SHORT_REASONS;
  protected readonly lines = this.queue.pickLines;
  protected readonly formatQuantity = formatQuantity;

  protected readonly line = signal<WsSnapshotPickLine | null>(null);
  protected readonly lineIdText = signal('');
  protected readonly binScan = signal<string | null>(null);
  protected readonly itemScan = signal<string | null>(null);
  protected readonly binVerified = signal(false);
  protected readonly itemVerified = signal(false);
  protected readonly scanned = signal(0);
  protected readonly perScan = signal<number | null>(1);
  protected readonly refreshing = signal(false);
  protected readonly shortOpen = signal(false);
  protected readonly shortReason = signal<WsShortReason | null>(null);
  protected readonly shortQuantity = signal<number | null>(0);

  protected readonly toPick = computed(() => toNumber(this.line()?.quantity_to_pick));
  protected readonly progress = computed(() =>
    this.toPick() > 0 ? Math.min(100, Math.round((this.scanned() / this.toPick()) * 100)) : 0,
  );
  protected readonly canConfirm = computed(
    () => this.binVerified() && this.itemVerified() && this.scanned() > 0,
  );

  constructor() {
    handleScansInOrder(inject(KeyboardWedgeService), inject(DestroyRef), (input) =>
      this.onScan(input.value),
    );
  }

  protected select(line: WsSnapshotPickLine): void {
    this.line.set(line);
    this.resetProgress();
  }

  protected useTypedLine(): void {
    const id = this.lineIdText().trim();
    if (id !== '') {
      this.select(stubPickLine(id));
      this.lineIdText.set('');
    }
  }

  protected back(): void {
    this.line.set(null);
    this.resetProgress();
  }

  protected async refresh(): Promise<void> {
    this.refreshing.set(true);
    try {
      const snapshot = await this.queue.pull(
        this.terminal.deviceUid(),
        this.terminal.warehouseId(),
      );
      if (snapshot === null) {
        this.actions.announceKey('warning', 'WMSSCAN.UI.term.snapshotFailed');
      }
    } finally {
      this.refreshing.set(false);
    }
  }

  protected stepPerScan(delta: number): void {
    this.perScan.update((value) => Math.max(1, (value ?? 1) + delta));
  }

  protected openShort(): void {
    this.shortQuantity.set(this.scanned());
    this.shortReason.set(null);
    this.shortOpen.set(true);
  }

  protected async confirm(): Promise<void> {
    await this.post(this.scanned(), undefined);
  }

  protected async confirmShort(): Promise<void> {
    const reason = this.shortReason();
    if (reason === null) {
      return;
    }
    const posted = await this.post(Math.max(0, toNumber(this.shortQuantity())), reason);
    if (posted) {
      this.shortOpen.set(false);
    }
  }

  private async onScan(value: string): Promise<void> {
    const current = this.line();
    if (current === null) {
      // A bin label scanned while the list is shown starts the first line of that bin.
      const match = this.lines().find(
        (candidate) => candidate.bin_code === value || candidate.bin_barcode === value,
      );
      if (match === undefined) {
        this.actions.announceKey('warning', 'WMSSCAN.UI.pick.chooseLine');
        return;
      }
      this.select(match);
    }
    const target = this.line();
    if (target === null) {
      return;
    }
    if (!this.binVerified()) {
      await this.checkBin(target, value);
    } else {
      await this.checkItem(target, value);
    }
  }

  private async checkBin(line: WsSnapshotPickLine, value: string): Promise<void> {
    const result = await this.actions.verify('picking', {
      scan: value,
      step: 'bin',
      context: { pick_line_id: line.pick_line_id },
    });
    if (result?.accepted === true) {
      this.binScan.set(value);
      this.binVerified.set(true);
    }
  }

  private async checkItem(line: WsSnapshotPickLine, value: string): Promise<void> {
    const step = Math.max(1, toNumber(this.perScan()));
    const result = await this.actions.verify<WsPickItemData>('picking', {
      scan: value,
      step: 'item',
      quantity: step,
      context: { pick_line_id: line.pick_line_id, scanned_quantity: this.scanned() },
    });
    if (result?.accepted !== true) {
      return;
    }
    this.itemScan.set(value);
    this.itemVerified.set(true);
    this.scanned.set(
      result.offline
        ? Math.min(this.toPick() || Number.MAX_SAFE_INTEGER, this.scanned() + step)
        : toNumber(result.data.scanned_quantity),
    );
  }

  private async post(quantity: number, shortReason: WsShortReason | undefined): Promise<boolean> {
    const current = this.line();
    if (current === null) {
      return false;
    }
    const outcome = await this.actions.commit('picking', {
      // Without an item scan (nothing was there to pick) the SKU of the line stands for it.
      scan: this.itemScan() ?? current.sku ?? current.pick_line_id,
      step: 'item',
      quantity,
      context: {
        pick_line_id: current.pick_line_id,
        bin_code: this.binScan() ?? current.bin_barcode ?? current.bin_code ?? undefined,
        short_reason: shortReason,
      },
    });
    if (outcome.status === 'refused') {
      return false;
    }
    this.queue.completePickLine(current.pick_line_id);
    this.line.set(null);
    this.resetProgress();
    const next = this.lines()[0];
    if (next !== undefined) {
      this.select(next);
    }
    return true;
  }

  private resetProgress(): void {
    this.binScan.set(null);
    this.itemScan.set(null);
    this.binVerified.set(false);
    this.itemVerified.set(false);
    this.scanned.set(0);
  }
}
