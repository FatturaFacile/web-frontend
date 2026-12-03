import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { firstValueFrom } from 'rxjs';
import {
  WmsScanningApiService,
  WsBurstData,
  WsBurstScan,
  WsCountLine,
  WsCountMode,
  WsCountSummary,
} from '@core';
import { TranslatePipe } from '@shared';
import { KeyboardWedgeService } from './keyboard-wedge.service';
import { OfflineQueueService } from './offline-queue.service';
import { handleScansInOrder } from './ws-mode.util';
import { WsScanActions } from './ws.actions';
import { WsTagComponent } from './ws-shared.components';
import { WsTerminalStore } from './ws.stores';
import { apiMessage, chunk, formatQuantity, parseEpcList, toNumber } from './ws.util';

type FeedState = 'pending' | 'sent' | 'unresolved' | 'queued' | 'refused';

interface FeedEntry {
  id: number;
  scan: string;
  state: FeedState;
}

const FEED_LIMIT = 50;
/** The scans collected from the scanner go to the API after this pause, or at once when the batch is this big. */
const FLUSH_DELAY_MS = 700;
const FLUSH_BATCH = 50;
/** A pasted list goes in requests of this size (the API takes up to 2000 scans in one). */
const PASTE_BATCH = 500;

const STATE_ICON: Record<FeedState, string> = {
  pending: 'fa-regular fa-clock',
  sent: 'fa-solid fa-check',
  unresolved: 'fa-solid fa-triangle-exclamation',
  queued: 'fa-solid fa-cloud-arrow-up',
  refused: 'fa-solid fa-circle-xmark',
};

/** Inventory count: pick an open session, burst-scan barcodes or RFID tags, paste tag lists and override a quantity. */
@Component({
  selector: 'app-ws-count',
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    TranslatePipe,
    WsTagComponent,
  ],
  styleUrl: './ws.scss',
  template: `
    <div class="ws-panel">
      <div class="toolbar" style="margin-bottom: 0">
        <div class="field" style="flex: 1">
          <label for="ws-count-session">{{ 'WMSSCAN.UI.count.session' | translate }}</label>
          <nz-select
            nzId="ws-count-session"
            nzSize="large"
            [ngModel]="sessionId()"
            (ngModelChange)="selectSession($event)"
            [nzPlaceHolder]="'WMSSCAN.UI.count.selectSession' | translate"
          >
            @for (session of sessions(); track session.id) {
              <nz-option [nzValue]="session.id" [nzLabel]="session.session_number"></nz-option>
            }
          </nz-select>
        </div>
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
      @if (sessions().length === 0) {
        <p class="hint" style="margin: 12px 0 0">{{ 'WMSSCAN.UI.count.noSessions' | translate }}</p>
      }
    </div>

    @if (sessionId() !== null) {
      <div class="ws-panel">
        <dl class="ws-facts">
          <div>
            <dt>{{ 'WMSSCAN.UI.count.counter' | translate }}</dt>
            <dd style="font-size: 36px" aria-live="polite">
              {{ counted() }}
              @if (pendingCount() > 0) {
                <span class="hint" style="font-size: 18px">
                  {{ 'WMSSCAN.UI.count.pending' | translate: { count: pendingCount() } }}
                </span>
              }
            </dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.count.currentBin' | translate }}</dt>
            <dd class="mono" style="font-size: 24px">{{ binCode() ?? '—' }}</dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.count.duplicates' | translate }}</dt>
            <dd>{{ duplicates() }}</dd>
          </div>
          @if (blind()) {
            <div>
              <dt>{{ 'WMSSCAN.UI.count.mode' | translate }}</dt>
              <dd>
                <app-ws-tag
                  value="blind"
                  group="count"
                  color="purple"
                  icon="fa-solid fa-eye-slash"
                ></app-ws-tag>
              </dd>
            </div>
          }
        </dl>
        <p class="hint" style="margin-bottom: 0">{{ 'WMSSCAN.UI.count.prompt' | translate }}</p>
      </div>

      <div class="ws-actions">
        <button type="button" nz-button class="ws-touch" (click)="pasteOpen.set(true)">
          <i class="fa-solid fa-tags" aria-hidden="true"></i>
          {{ 'WMSSCAN.UI.count.pasteTags' | translate }}
        </button>
        <button
          type="button"
          nz-button
          class="ws-touch"
          [disabled]="pendingCount() === 0"
          (click)="flush()"
        >
          <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
          {{ 'WMSSCAN.UI.count.sendNow' | translate }}
        </button>
      </div>

      <div class="ws-panel" style="margin-top: 16px">
        <h4 style="margin-top: 0">{{ 'WMSSCAN.UI.count.override' | translate }}</h4>
        <p class="hint">
          {{ 'WMSSCAN.UI.count.overrideFor' | translate }}
          <span class="mono">{{ lastItemScan() ?? '—' }}</span>
        </p>
        <div class="toolbar" style="margin-bottom: 0">
          <div class="field">
            <label for="ws-count-qty">{{ 'WMSSCAN.UI.common.quantity' | translate }}</label>
            <input
              id="ws-count-qty"
              nz-input
              class="ws-touch"
              type="number"
              min="0"
              inputmode="decimal"
              [(ngModel)]="overrideQuantity"
            />
          </div>
          <button
            type="button"
            nz-button
            nzType="primary"
            class="ws-touch"
            [disabled]="lastItemScan() === null || overrideQuantity() === null"
            (click)="applyOverride()"
          >
            {{ 'WMSSCAN.UI.count.setQuantity' | translate }}
          </button>
        </div>
      </div>

      <h3>{{ 'WMSSCAN.UI.count.feed' | translate }}</h3>
      @if (feed().length === 0) {
        <p class="hint">{{ 'WMSSCAN.UI.count.feedEmpty' | translate }}</p>
      } @else {
        <ul class="ws-feed" aria-live="off">
          @for (entry of feed(); track entry.id) {
            <li>
              <i [class]="icon(entry.state)" aria-hidden="true"></i>
              <span class="mono">{{ entry.scan }}</span>
              <span class="hint">{{ 'WMSSCAN.V.feed_' + entry.state | translate }}</span>
            </li>
          }
        </ul>
      }

      @if (lines().length > 0) {
        <h3>{{ 'WMSSCAN.UI.count.lines' | translate }}</h3>
        <nz-table #linesTable [nzData]="lines()" nzSize="small" [nzPageSize]="10">
          <thead>
            <tr>
              <th>{{ 'WMSSCAN.UI.res.bin' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.res.sku' | translate }}</th>
              <th>{{ 'WMSSCAN.UI.count.counted' | translate }}</th>
              @if (!blind()) {
                <th>{{ 'WMSSCAN.UI.count.system' | translate }}</th>
                <th>{{ 'WMSSCAN.UI.count.variance' | translate }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (line of linesTable.data; track line.line_id) {
              <tr>
                <td class="mono">{{ line.bin_code ?? '' }}</td>
                <td class="mono">{{ line.sku ?? '' }}</td>
                <td>{{ formatQuantity(line.counted_quantity) }}</td>
                @if (!blind()) {
                  <td>{{ formatQuantity(line.system_quantity) }}</td>
                  <td>{{ formatQuantity(line.discrepancy_quantity) }}</td>
                }
              </tr>
            }
          </tbody>
        </nz-table>
      }

      <div class="ws-actions">
        <button
          type="button"
          nz-button
          class="ws-touch"
          [nzLoading]="summaryLoading()"
          (click)="loadSummary()"
        >
          <i class="fa-solid fa-chart-column" aria-hidden="true"></i>
          {{ 'WMSSCAN.UI.count.summary' | translate }}
        </button>
      </div>

      @if (summary(); as report) {
        <div class="ws-panel">
          <h4 style="margin-top: 0">{{ report.session_number }}</h4>
          <dl class="ws-facts">
            <div>
              <dt>{{ 'WMSSCAN.UI.count.linesTotal' | translate }}</dt>
              <dd>{{ report.lines_total }}</dd>
            </div>
            <div>
              <dt>{{ 'WMSSCAN.UI.count.linesCounted' | translate }}</dt>
              <dd>{{ report.lines_counted }}</dd>
            </div>
            @if (!report.blind) {
              <div>
                <dt>{{ 'WMSSCAN.UI.count.linesVariance' | translate }}</dt>
                <dd>{{ report.lines_with_variance }}</dd>
              </div>
              <div>
                <dt>{{ 'WMSSCAN.UI.count.varianceValue' | translate }}</dt>
                <dd>{{ report.variance_value }}</dd>
              </div>
            }
            <div>
              <dt>{{ 'WMSSCAN.UI.count.recount' | translate }}</dt>
              <dd>{{ report.recount_required }}</dd>
            </div>
          </dl>
          <div class="ws-actions">
            <button
              type="button"
              nz-button
              nzType="primary"
              class="ws-touch"
              nz-popconfirm
              [nzPopconfirmTitle]="'WMSSCAN.UI.count.confirmReconcile' | translate"
              [disabled]="report.lines_counted === 0"
              (nzOnConfirm)="reconcile()"
            >
              <i class="fa-solid fa-clipboard-check" aria-hidden="true"></i>
              {{ 'WMSSCAN.UI.count.reconcile' | translate }}
            </button>
          </div>
        </div>
      }
    }

    <nz-modal
      [nzVisible]="pasteOpen()"
      [nzTitle]="'WMSSCAN.UI.count.pasteTitle' | translate"
      [nzOkText]="'WMSSCAN.UI.count.pasteSend' | translate"
      [nzCancelText]="'WMSSCAN.UI.common.cancel' | translate"
      [nzOkDisabled]="parsedTags().tags.length === 0"
      (nzOnCancel)="pasteOpen.set(false)"
      (nzOnOk)="sendTags()"
    >
      <ng-container *nzModalContent>
        <div class="field">
          <label for="ws-count-paste">{{ 'WMSSCAN.UI.count.pasteLabel' | translate }}</label>
          <textarea
            id="ws-count-paste"
            nz-input
            rows="8"
            class="mono"
            [(ngModel)]="pasteText"
          ></textarea>
        </div>
        <p class="hint" style="margin: 8px 0 0">
          {{
            'WMSSCAN.UI.count.pasteSummary'
              | translate
                : {
                    tags: parsedTags().tags.length,
                    duplicates: parsedTags().duplicates,
                    invalid: parsedTags().invalid.length,
                  }
          }}
        </p>
      </ng-container>
    </nz-modal>
  `,
})
export class WsCountComponent {
  private readonly actions = inject(WsScanActions);
  private readonly queue = inject(OfflineQueueService);
  private readonly api = inject(WmsScanningApiService);
  private readonly terminal = inject(WsTerminalStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly sessions = this.queue.countSessions;
  protected readonly formatQuantity = formatQuantity;

  protected readonly sessionId = signal<string | null>(null);
  protected readonly binCode = signal<string | null>(null);
  protected readonly feed = signal<FeedEntry[]>([]);
  protected readonly pendingCount = signal(0);
  protected readonly confirmed = signal(0);
  protected readonly queuedScans = signal(0);
  protected readonly duplicates = signal(0);
  protected readonly lines = signal<WsCountLine[]>([]);
  protected readonly lastItemScan = signal<string | null>(null);
  protected readonly overrideQuantity = signal<number | null>(null);
  protected readonly refreshing = signal(false);
  protected readonly pasteOpen = signal(false);
  protected readonly pasteText = signal('');
  protected readonly summary = signal<WsCountSummary | null>(null);
  protected readonly summaryLoading = signal(false);

  protected readonly blind = computed(
    () => this.sessions().find((session) => session.id === this.sessionId())?.is_blind ?? false,
  );
  protected readonly counted = computed(() => this.confirmed() + this.queuedScans());
  protected readonly parsedTags = computed(() => parseEpcList(this.pasteText()));

  private buffer: { id: number; scan: WsBurstScan }[] = [];
  private nextId = 1;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private flushing = false;

  constructor() {
    handleScansInOrder(inject(KeyboardWedgeService), this.destroyRef, (input) =>
      this.onScan(input.value),
    );
    this.destroyRef.onDestroy(() => {
      this.clearTimer();
      void this.flush();
    });
  }

  protected icon(state: FeedState): string {
    return STATE_ICON[state];
  }

  protected selectSession(id: string | null): void {
    this.clearTimer();
    void this.flush();
    this.sessionId.set(id);
    this.binCode.set(null);
    this.feed.set([]);
    this.lines.set([]);
    this.confirmed.set(0);
    this.queuedScans.set(0);
    this.duplicates.set(0);
    this.pendingCount.set(0);
    this.lastItemScan.set(null);
    this.summary.set(null);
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

  /** Sends the collected scans now. */
  protected async flush(): Promise<void> {
    const session = this.sessionId();
    if (session === null || this.flushing || this.buffer.length === 0) {
      return;
    }
    this.clearTimer();
    this.flushing = true;
    const batch = this.buffer;
    this.buffer = [];
    this.pendingCount.set(0);
    try {
      await this.send(
        session,
        batch.map((entry) => entry.scan),
        batch.map((entry) => entry.id),
        'add',
      );
    } finally {
      this.flushing = false;
    }
    if (this.buffer.length > 0) {
      this.scheduleFlush();
    }
  }

  protected async applyOverride(): Promise<void> {
    const session = this.sessionId();
    const scan = this.lastItemScan();
    const quantity = this.overrideQuantity();
    if (session === null || scan === null || quantity === null || quantity < 0) {
      return;
    }
    await this.flush();
    await this.send(session, [{ scan, quantity }], [], 'set');
    this.overrideQuantity.set(null);
  }

  protected async sendTags(): Promise<void> {
    const session = this.sessionId();
    const { tags } = this.parsedTags();
    if (session === null || tags.length === 0) {
      return;
    }
    this.pasteOpen.set(false);
    this.pasteText.set('');
    await this.flush();
    for (const batch of chunk(tags, PASTE_BATCH)) {
      const ids = batch.map((tag) => this.addFeed(tag, 'pending'));
      await this.send(
        session,
        batch.map((scan) => ({ scan })),
        ids,
        'add',
      );
    }
  }

  protected async loadSummary(): Promise<void> {
    const session = this.sessionId();
    if (session === null) {
      return;
    }
    await this.flush();
    this.summaryLoading.set(true);
    try {
      const response = await firstValueFrom(this.api.getCountSummary(session));
      this.summary.set(response.data);
    } catch (error) {
      this.actions.announceKey('error', 'WMSSCAN.UI.error.load', {}, apiMessage(error));
    } finally {
      this.summaryLoading.set(false);
    }
  }

  protected async reconcile(): Promise<void> {
    const session = this.sessionId();
    if (session === null) {
      return;
    }
    try {
      await firstValueFrom(this.api.reconcileCount(session));
      this.actions.announceKey('success', 'WMSSCAN.UI.count.reconciled');
      this.summary.set(null);
    } catch (error) {
      this.actions.announceKey('error', 'WMSSCAN.UI.count.reconcileFailed', {}, apiMessage(error));
    }
  }

  private async onScan(value: string): Promise<void> {
    if (this.sessionId() === null) {
      this.actions.announceKey('warning', 'WMSSCAN.UI.count.selectSession');
      return;
    }
    const id = this.addFeed(value, 'pending');
    this.buffer.push({ id, scan: { scan: value } });
    this.pendingCount.set(this.buffer.length);
    this.lastItemScan.set(value);
    if (this.buffer.length >= FLUSH_BATCH) {
      await this.flush();
    } else {
      this.scheduleFlush();
    }
  }

  private scheduleFlush(): void {
    this.clearTimer();
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, FLUSH_DELAY_MS);
  }

  private clearTimer(): void {
    if (this.flushTimer !== null) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
  }

  private addFeed(scan: string, state: FeedState): number {
    const id = this.nextId++;
    this.feed.update((entries) => [{ id, scan, state }, ...entries].slice(0, FEED_LIMIT));
    return id;
  }

  private markFeed(
    ids: number[],
    state: FeedState,
    unresolved: ReadonlySet<string> = new Set(),
  ): void {
    const wanted = new Set(ids);
    this.feed.update((entries) =>
      entries.map((entry) =>
        wanted.has(entry.id)
          ? { ...entry, state: unresolved.has(entry.scan) ? 'unresolved' : state }
          : entry,
      ),
    );
  }

  /** One burst to the API (or to the offline queue); updates the counter, the lines and the feed. */
  private async send(
    session: string,
    scans: WsBurstScan[],
    feedIds: number[],
    mode: WsCountMode,
  ): Promise<void> {
    const outcome = await this.actions.burst(session, {
      scans,
      binCode: this.binCode(),
      mode,
      blind: this.blind() || undefined,
    });

    if (outcome.status === 'queued') {
      this.queuedScans.update((count) => count + scans.length);
      this.markFeed(feedIds, 'queued');
      return;
    }
    if (outcome.status === 'refused') {
      this.markFeed(feedIds, 'refused');
      return;
    }

    const data = outcome.outcome?.data as WsBurstData | undefined;
    if (data === undefined) {
      this.markFeed(feedIds, 'sent');
      return;
    }
    this.confirmed.update((count) => count + toNumber(data.counted_units));
    this.duplicates.update((count) => count + data.duplicates);
    if (data.current_bin) {
      this.binCode.set(data.current_bin.code);
    }
    this.mergeLines(data.lines);
    this.markFeed(feedIds, 'sent', new Set(data.unresolved));
  }

  private mergeLines(incoming: WsCountLine[]): void {
    this.lines.update((current) => {
      const merged = new Map(current.map((line) => [line.line_id, line]));
      for (const line of incoming) {
        merged.set(line.line_id, line);
      }
      return [...merged.values()];
    });
  }
}
