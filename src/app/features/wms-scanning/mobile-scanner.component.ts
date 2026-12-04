import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { WS_WORKFLOWS, WsDriver, WsSignal } from '@core';
import { I18nService } from '@core/i18n/i18n.service';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { DEFAULT_WEDGE_CONFIG, WedgeSuffix } from './keyboard-wedge.parser';
import { KeyboardWedgeService } from './keyboard-wedge.service';
import { OfflineQueueService } from './offline-queue.service';
import { ScanFeedbackService } from './scan-feedback.service';
import { WsCountComponent } from './ws-count.component';
import { WsInspectorComponent } from './ws-inspector.component';
import { WsPackingComponent } from './ws-packing.component';
import { WsPickingComponent } from './ws-picking.component';
import { WsPutawayComponent } from './ws-putaway.component';
import { WsReceivingComponent } from './ws-receiving.component';
import { WsBannerComponent, WsLabelPipe, WsTagComponent } from './ws-shared.components';
import { WsTransferComponent } from './ws-transfer.component';
import { WsTerminalStore } from './ws.stores';
import { CLIENT_CUES } from './ws.util';

const HEARTBEAT_MS = 60_000;
const REGISTRABLE_DRIVERS: readonly WsDriver[] = ['keyboard_wedge', 'mobile_camera'];
const SUFFIXES: readonly WedgeSuffix[] = ['Enter', 'Tab', 'none'];
const TEST_SIGNALS: readonly WsSignal[] = ['success', 'warning', 'error'];

interface BatteryManager {
  level: number;
  charging: boolean;
}

/**
 * The handheld terminal: a glove-friendly screen driven by a barcode scanner that works as a keyboard (or the entry bar).
 * One status banner (green, amber or red, with icon and words) shows what the API answered; the sound and the vibration of the
 * directive play with it; posts wait in the offline queue when the link is down.
 */
@Component({
  selector: 'app-ws-mobile-scanner',
  imports: [
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzSegmentedModule,
    NzSelectModule,
    NzSwitchModule,
    PageHeaderComponent,
    TranslatePipe,
    WsBannerComponent,
    WsCountComponent,
    WsInspectorComponent,
    WsLabelPipe,
    WsPackingComponent,
    WsPickingComponent,
    WsPutawayComponent,
    WsReceivingComponent,
    WsTagComponent,
    WsTransferComponent,
  ],
  styleUrl: './ws.scss',
  host: { '(pointerdown)': 'unlockAudio()' },
  template: `
    <div #root class="ws-terminal">
      @if (!fullscreen()) {
        <app-page-header
          [title]="'WMSSCAN.UI.term.title' | translate"
          [subtitle]="'WMSSCAN.UI.term.subtitle' | translate"
        ></app-page-header>
      }

      <div class="ws-sticky">
        <app-ws-banner [banner]="terminal.banner()"></app-ws-banner>

        <div
          class="ws-bar"
          role="toolbar"
          [attr.aria-label]="'WMSSCAN.UI.term.toolbar' | translate"
        >
          <app-ws-tag
            [value]="queue.online() ? 'online' : 'offline'"
            group="link"
            [color]="queue.online() ? 'green' : 'orange'"
            [icon]="queue.online() ? 'fa-solid fa-wifi' : 'fa-solid fa-plane'"
          ></app-ws-tag>
          <span class="ws-tag" role="status">
            <i class="fa-solid fa-cloud-arrow-up" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.term.pending' | translate: { count: queue.pending() } }}
          </span>
          @if (queue.conflicts() > 0) {
            <span class="ws-tag">
              <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
              {{ 'WMSSCAN.UI.term.conflicts' | translate: { count: queue.conflicts() } }}
            </span>
          }
          <button
            type="button"
            nz-button
            class="ws-touch"
            [nzLoading]="queue.syncing()"
            [disabled]="queue.pending() === 0"
            (click)="syncNow()"
          >
            <i class="fa-solid fa-rotate" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.term.syncNow' | translate }}
          </button>
          <span class="spacer"></span>
          <button
            type="button"
            nz-button
            class="ws-touch"
            [attr.aria-pressed]="sound.muted()"
            [attr.aria-label]="
              (sound.muted() ? 'WMSSCAN.UI.term.unmute' : 'WMSSCAN.UI.term.mute') | translate
            "
            (click)="sound.setMuted(!sound.muted())"
          >
            <i
              [class]="sound.muted() ? 'fa-solid fa-volume-xmark' : 'fa-solid fa-volume-high'"
              aria-hidden="true"
            ></i>
          </button>
          <button
            type="button"
            nz-button
            class="ws-touch"
            [attr.aria-pressed]="fullscreen()"
            [attr.aria-label]="
              (fullscreen() ? 'WMSSCAN.UI.term.exitFullscreen' : 'WMSSCAN.UI.term.fullscreen')
                | translate
            "
            (click)="toggleFullscreen()"
          >
            <i
              [class]="fullscreen() ? 'fa-solid fa-compress' : 'fa-solid fa-expand'"
              aria-hidden="true"
            ></i>
          </button>
          <button
            type="button"
            nz-button
            class="ws-touch"
            [attr.aria-label]="'WMSSCAN.UI.term.settings' | translate"
            (click)="drawerOpen.set(true)"
          >
            <i class="fa-solid fa-gear" aria-hidden="true"></i>
          </button>
        </div>

        <nz-segmented
          class="ws-modes"
          nzSize="large"
          [nzBlock]="true"
          [nzOptions]="workflowOptions()"
          [ngModel]="terminal.workflow()"
          (nzValueChange)="changeWorkflow($event)"
          [attr.aria-label]="'WMSSCAN.UI.term.workflow' | translate"
        ></nz-segmented>

        <form class="ws-entry" data-wedge-ignore (ngSubmit)="submitEntry()">
          <label for="ws-entry-input" class="ws-visually-hidden">{{
            'WMSSCAN.UI.term.entryLabel' | translate
          }}</label>
          <input
            id="ws-entry-input"
            name="entry"
            nz-input
            class="ws-touch"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            [(ngModel)]="entry"
            [placeholder]="'WMSSCAN.UI.term.entryPlaceholder' | translate"
          />
          <button
            type="submit"
            nz-button
            nzType="primary"
            class="ws-touch"
            [disabled]="entry().trim() === ''"
          >
            <i class="fa-solid fa-arrow-right-to-bracket" aria-hidden="true"></i>
            {{ 'WMSSCAN.UI.term.submit' | translate }}
          </button>
        </form>
      </div>

      @switch (terminal.workflow()) {
        @case ('lookup') {
          <app-ws-inspector></app-ws-inspector>
        }
        @case ('receiving') {
          <app-ws-receiving></app-ws-receiving>
        }
        @case ('putaway') {
          <app-ws-putaway></app-ws-putaway>
        }
        @case ('picking') {
          <app-ws-picking></app-ws-picking>
        }
        @case ('packing') {
          <app-ws-packing></app-ws-packing>
        }
        @case ('inventory_count') {
          <app-ws-count></app-ws-count>
        }
        @case ('transfer') {
          <app-ws-transfer></app-ws-transfer>
        }
      }
    </div>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="420"
      [nzTitle]="'WMSSCAN.UI.term.settings' | translate"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <h4>{{ 'WMSSCAN.UI.set.location' | translate }}</h4>
        <div class="field">
          <label for="ws-set-warehouse">{{ 'WMSSCAN.UI.set.warehouse' | translate }}</label>
          <nz-select
            nzId="ws-set-warehouse"
            nzSize="large"
            nzAllowClear
            [ngModel]="terminal.warehouseId()"
            (ngModelChange)="changeWarehouse($event)"
            [nzPlaceHolder]="'WMSSCAN.UI.set.selectWarehouse' | translate"
          >
            @for (option of terminal.warehouses(); track option.id) {
              <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
            }
          </nz-select>
        </div>

        <h4 style="margin-top: 24px">{{ 'WMSSCAN.UI.set.device' | translate }}</h4>
        <dl class="ws-facts">
          <div>
            <dt>{{ 'WMSSCAN.UI.set.deviceUid' | translate }}</dt>
            <dd class="mono">{{ terminal.deviceUid() }}</dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.set.registry' | translate }}</dt>
            <dd>
              <app-ws-tag
                [value]="terminal.isRegistered() ? 'registered' : 'unregistered'"
                group="registry"
                [color]="terminal.isRegistered() ? 'green' : 'default'"
              ></app-ws-tag>
            </dd>
          </div>
        </dl>
        <div class="form-grid" style="margin-top: 12px">
          <div class="field">
            <label for="ws-set-name">{{ 'WMSSCAN.UI.set.deviceName' | translate }}</label>
            <input id="ws-set-name" nz-input class="ws-touch" [(ngModel)]="registerName" />
          </div>
          <div class="field">
            <label for="ws-set-driver">{{ 'WMSSCAN.UI.set.driver' | translate }}</label>
            <nz-select nzId="ws-set-driver" nzSize="large" [(ngModel)]="registerDriver">
              @for (driver of drivers; track driver) {
                <nz-option [nzValue]="driver" [nzLabel]="driver | wsLabel: 'driver'"></nz-option>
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
            [nzLoading]="terminal.registering()"
            (click)="register()"
          >
            {{ 'WMSSCAN.UI.set.register' | translate }}
          </button>
          <button type="button" nz-button class="ws-touch" (click)="terminal.regenerateDeviceUid()">
            {{ 'WMSSCAN.UI.set.regenerate' | translate }}
          </button>
        </div>

        <h4 style="margin-top: 24px">{{ 'WMSSCAN.UI.set.wedge' | translate }}</h4>
        <p class="hint">{{ 'WMSSCAN.UI.set.wedgeHelp' | translate }}</p>
        <div class="form-grid">
          <div class="field">
            <label for="ws-wedge-prefix">{{ 'WMSSCAN.UI.set.prefix' | translate }}</label>
            <input
              id="ws-wedge-prefix"
              nz-input
              class="ws-touch"
              [ngModel]="wedge.config().prefix"
              (ngModelChange)="wedge.updateConfig({ prefix: $event ?? '' })"
            />
          </div>
          <div class="field">
            <label for="ws-wedge-suffix">{{ 'WMSSCAN.UI.set.suffix' | translate }}</label>
            <nz-select
              nzId="ws-wedge-suffix"
              nzSize="large"
              [ngModel]="wedge.config().suffix"
              (ngModelChange)="wedge.updateConfig({ suffix: $event })"
            >
              @for (suffix of suffixes; track suffix) {
                <nz-option [nzValue]="suffix" [nzLabel]="suffix | wsLabel: 'suffix'"></nz-option>
              }
            </nz-select>
          </div>
          <div class="field">
            <label for="ws-wedge-gap">{{ 'WMSSCAN.UI.set.interChar' | translate }}</label>
            <input
              id="ws-wedge-gap"
              nz-input
              class="ws-touch"
              type="number"
              min="5"
              max="500"
              [ngModel]="wedge.config().interCharMs"
              (ngModelChange)="wedge.updateConfig({ interCharMs: $event ?? 35 })"
            />
          </div>
          <div class="field">
            <label for="ws-wedge-min">{{ 'WMSSCAN.UI.set.minLength' | translate }}</label>
            <input
              id="ws-wedge-min"
              nz-input
              class="ws-touch"
              type="number"
              min="1"
              max="50"
              [ngModel]="wedge.config().minLength"
              (ngModelChange)="wedge.updateConfig({ minLength: $event ?? 4 })"
            />
          </div>
        </div>
        <div class="ws-actions">
          <button type="button" nz-button class="ws-touch" (click)="wedge.resetConfig()">
            {{ 'WMSSCAN.UI.set.resetWedge' | translate }}
          </button>
          @if (profileWedge()) {
            <button type="button" nz-button class="ws-touch" (click)="applyProfileWedge()">
              {{ 'WMSSCAN.UI.set.useProfile' | translate }}
            </button>
          }
        </div>

        <h4 style="margin-top: 24px">{{ 'WMSSCAN.UI.set.feedback' | translate }}</h4>
        <div class="field">
          <label for="ws-set-mute">{{ 'WMSSCAN.UI.set.mute' | translate }}</label>
          <nz-switch
            nzId="ws-set-mute"
            [ngModel]="sound.muted()"
            (ngModelChange)="sound.setMuted($event)"
          ></nz-switch>
        </div>
        @if (!sound.audioSupported || !sound.vibrationSupported) {
          <p class="hint">
            @if (!sound.audioSupported) {
              {{ 'WMSSCAN.UI.set.noAudio' | translate }}
            }
            @if (!sound.vibrationSupported) {
              {{ 'WMSSCAN.UI.set.noVibration' | translate }}
            }
          </p>
        }
        <div class="ws-actions">
          @for (signal of testSignals; track signal) {
            <button type="button" nz-button class="ws-touch" (click)="testFeedback(signal)">
              {{ signal | wsLabel: 'signal' }}
            </button>
          }
        </div>

        <h4 style="margin-top: 24px">{{ 'WMSSCAN.UI.set.queue' | translate }}</h4>
        <dl class="ws-facts">
          <div>
            <dt>{{ 'WMSSCAN.UI.set.queued' | translate }}</dt>
            <dd>{{ queue.pending() }}</dd>
          </div>
          <div>
            <dt>{{ 'WMSSCAN.UI.set.conflicts' | translate }}</dt>
            <dd>{{ queue.conflicts() }}</dd>
          </div>
          @if (queue.lastSync(); as last) {
            <div>
              <dt>{{ 'WMSSCAN.UI.set.lastSync' | translate }}</dt>
              <dd>
                {{
                  'WMSSCAN.UI.set.lastSyncResult'
                    | translate
                      : {
                          processed: last.processed,
                          duplicates: last.duplicates,
                          conflicts: last.conflicts + last.rejected,
                        }
                }}
              </dd>
            </div>
          }
          @if (queue.lastSync()?.autoResolved; as autoResolved) {
            <div>
              <dt>{{ 'WMSSCAN.UI.set.lastSyncAuto' | translate }}</dt>
              <dd>{{ autoResolved }}</dd>
            </div>
          }
          @if (queue.conflictPolicy(); as policy) {
            <div>
              <dt>{{ 'WMSSCAN.UI.set.policy' | translate }}</dt>
              <dd>{{ policy | wsLabel: 'policy' }}</dd>
            </div>
          }
          @if (queue.snapshot(); as snapshot) {
            <div>
              <dt>{{ 'WMSSCAN.UI.set.snapshot' | translate }}</dt>
              <dd>{{ snapshot.server_time }}</dd>
            </div>
          }
        </dl>
        <div class="ws-actions">
          <button type="button" nz-button class="ws-touch" (click)="pullSnapshot()">
            {{ 'WMSSCAN.UI.set.pull' | translate }}
          </button>
          <button
            type="button"
            nz-button
            class="ws-touch"
            [disabled]="queue.conflicts() === 0"
            (click)="queue.acknowledgeConflicts()"
          >
            {{ 'WMSSCAN.UI.set.ackConflicts' | translate }}
          </button>
        </div>
        @if (queue.rejected().length > 0) {
          <h5 style="margin-top: 16px">{{ 'WMSSCAN.UI.set.rejected' | translate }}</h5>
          <ul class="ws-feed">
            @for (event of queue.rejected(); track event.client_event_uuid) {
              <li>
                <span class="mono"
                  >{{ event.workflow | wsLabel: 'workflow' }} #{{ event.sequence_number }}</span
                >
                <button
                  type="button"
                  nz-button
                  nzSize="small"
                  (click)="queue.discardRejected(event.client_event_uuid)"
                >
                  {{ 'WMSSCAN.UI.set.discard' | translate }}
                </button>
              </li>
            }
          </ul>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class MobileScannerComponent implements OnInit {
  protected readonly terminal = inject(WsTerminalStore);
  protected readonly queue = inject(OfflineQueueService);
  protected readonly wedge = inject(KeyboardWedgeService);
  protected readonly sound = inject(ScanFeedbackService);
  private readonly i18n = inject(I18nService);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  protected readonly drivers = REGISTRABLE_DRIVERS;
  protected readonly suffixes = SUFFIXES;
  protected readonly testSignals = TEST_SIGNALS;

  protected readonly entry = signal('');
  protected readonly drawerOpen = signal(false);
  protected readonly fullscreen = signal(false);
  protected readonly registerName = signal('');
  protected readonly registerDriver = signal<WsDriver>('keyboard_wedge');

  protected readonly workflowOptions = computed(() =>
    WS_WORKFLOWS.map((workflow) => ({
      value: workflow,
      label: this.i18n.translate(`WMSSCAN.V.workflow_${workflow}`),
    })),
  );

  /** The keyboard wedge settings of the profile the registry gave this terminal (from the last snapshot), if it has any. */
  protected readonly profileWedge = computed(
    () => this.queue.snapshot()?.device?.profile?.wedge ?? null,
  );

  ngOnInit(): void {
    void this.terminal.loadWarehouses();
    this.destroyRef.onDestroy(this.wedge.attach());
    this.destroyRef.onDestroy(this.queue.startAutoSync());

    const onFullscreen = (): void => this.fullscreen.set(this.document.fullscreenElement !== null);
    this.document.addEventListener('fullscreenchange', onFullscreen);
    this.destroyRef.onDestroy(() =>
      this.document.removeEventListener('fullscreenchange', onFullscreen),
    );

    const heartbeat = setInterval(() => void this.heartbeat(), HEARTBEAT_MS);
    this.destroyRef.onDestroy(() => clearInterval(heartbeat));
    void this.heartbeat();

    if (this.queue.online()) {
      void this.queue.pull(this.terminal.deviceUid(), this.terminal.warehouseId());
    }
  }

  protected unlockAudio(): void {
    this.sound.unlock();
  }

  protected changeWorkflow(value: string | number): void {
    const workflow = WS_WORKFLOWS.find((candidate) => candidate === value);
    if (workflow !== undefined) {
      this.terminal.setWorkflow(workflow);
    }
  }

  protected changeWarehouse(id: string | null): void {
    this.terminal.setWarehouse(id);
    void this.queue.pull(this.terminal.deviceUid(), id);
  }

  /** Takes the wedge settings of the device profile as the settings of this terminal. */
  protected applyProfileWedge(): void {
    const profile = this.profileWedge();
    if (profile === null) {
      return;
    }
    const suffix = profile.suffix === 'Tab' ? 'Tab' : profile.suffix === 'Enter' ? 'Enter' : 'none';
    this.wedge.updateConfig({
      prefix: profile.prefix ?? '',
      suffix,
      interCharMs: profile.inter_char_ms ?? DEFAULT_WEDGE_CONFIG.interCharMs,
      minLength: profile.min_length ?? DEFAULT_WEDGE_CONFIG.minLength,
    });
  }

  protected submitEntry(): void {
    if (this.wedge.submitManual(this.entry())) {
      this.entry.set('');
    }
  }

  protected async syncNow(): Promise<void> {
    await this.queue.flush();
    await this.queue.pull(this.terminal.deviceUid(), this.terminal.warehouseId());
  }

  protected async pullSnapshot(): Promise<void> {
    const snapshot = await this.queue.pull(this.terminal.deviceUid(), this.terminal.warehouseId());
    if (snapshot === null) {
      this.terminal.showMessage('warning', 'WMSSCAN.UI.term.snapshotFailed');
    } else {
      this.terminal.showMessage('success', 'WMSSCAN.UI.term.snapshotLoaded');
    }
  }

  protected async register(): Promise<void> {
    await this.terminal.registerDevice(this.registerName(), this.registerDriver());
  }

  protected testFeedback(signal: WsSignal): void {
    this.sound.unlock();
    this.sound.play(CLIENT_CUES[signal]);
  }

  protected async toggleFullscreen(): Promise<void> {
    try {
      if (this.document.fullscreenElement === null) {
        await this.root().nativeElement.requestFullscreen();
      } else {
        await this.document.exitFullscreen();
      }
    } catch {
      this.terminal.showMessage('warning', 'WMSSCAN.UI.term.noFullscreen');
    }
  }

  private async heartbeat(): Promise<void> {
    if (!this.terminal.isRegistered() || !this.queue.online()) {
      return;
    }
    const navigatorWithBattery = this.document.defaultView?.navigator as
      (Navigator & { getBattery?: () => Promise<BatteryManager> }) | undefined;
    let battery: BatteryManager | null = null;
    try {
      battery = (await navigatorWithBattery?.getBattery?.()) ?? null;
    } catch {
      battery = null;
    }
    await this.terminal.sendHeartbeat({
      battery_level: battery === null ? null : Math.round(battery.level * 100),
      is_charging: battery?.charging ?? null,
      telemetry: { queued_events: this.queue.pending() },
    });
  }
}
