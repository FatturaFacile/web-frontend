import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { IotBoardMachine, IotReasonCode, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { DispatchDrawerComponent } from './dispatch-drawer.component';
import { reportOutcome } from './iot-andon.notify';
import { IotStore } from './iot-andon.store';
import { BOARD_REFRESH_SECONDS, formatDuration, statusColors } from './iot-andon.util';
import { OeeGaugeComponent } from './oee-gauge.component';

interface StopTarget { stopId: string; machine: IotBoardMachine }

/**
 * Live shop-floor Andon board (Mod 163): one high-contrast tile per machine with the OEE gauges, work order, part program, counters and energy;
 * kiosk (fullscreen) mode for the TV; banner and one-click dialog for the stops that wait for an operator reason; recipe dispatch drawer.
 */
@Component({
  selector: 'app-andon-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DispatchDrawerComponent,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzModalModule,
    NzSpinModule,
    NzTagModule,
    OeeGaugeComponent,
    TranslatePipe,
  ],
  template: `
    <div #root class="board" [class.kiosk]="fullscreen()">
      <div class="toolbar">
        @if (store.board(); as board) {
          @for (status of statuses(); track status) {
            <span class="chip" [style.background]="colors(status)[0]" [style.color]="colors(status)[1]" [attr.data-summary]="status">
              {{ 'iot.enum.status.' + status | translate }}: {{ board.summary[status] }}
            </span>
          }
        }
        <span class="spacer"></span>
        <button nz-button type="button" data-test="refresh" (click)="refresh()">
          {{ 'iot.action.refresh' | translate }}
        </button>
        <button nz-button nzType="primary" type="button" data-test="kiosk" (click)="toggleFullscreen()">
          {{ (fullscreen() ? 'iot.action.exitKiosk' : 'iot.action.kiosk') | translate }}
        </button>
      </div>

      @if (store.error(); as key) {
        <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()"></nz-alert>
      }

      @if (awaiting().length > 0) {
        <nz-alert
          class="stop-banner"
          nzType="error"
          nzShowIcon
          data-test="stop-banner"
          [nzMessage]="'iot.board.stopBanner' | translate"
          [nzDescription]="bannerTpl"
        ></nz-alert>
        <ng-template #bannerTpl>
          @for (machine of awaiting(); track machine.gateway_id) {
            <div class="banner-row">
              <strong>{{ machine.gateway_name }}</strong>
              — {{ 'iot.enum.stopCategory.' + machine.open_stop!.stop_category | translate }}
              ({{ duration(machine.open_stop!.duration_seconds) }})
              <button nz-button nzSize="small" nzDanger type="button" data-test="assign-reason" (click)="openReason(machine)">
                {{ 'iot.action.assignReason' | translate }}
              </button>
            </div>
          }
        </ng-template>
      }

      <nz-spin [nzSpinning]="store.boardLoading()">
        @if ((store.board()?.machines ?? []).length === 0 && !store.boardLoading()) {
          <nz-empty [nzNotFoundContent]="'iot.board.empty' | translate"></nz-empty>
        }
        <div class="grid">
          @for (machine of store.board()?.machines ?? []; track machine.gateway_id) {
            <section
              class="tile"
              [attr.data-machine]="machine.gateway_id"
              [attr.data-status]="machine.display_status"
              [style.border-color]="colors(machine.display_status)[0]"
            >
              <header [style.background]="colors(machine.display_status)[0]" [style.color]="colors(machine.display_status)[1]">
                <span class="name">{{ machine.gateway_name }}</span>
                <span class="state">{{ 'iot.enum.status.' + machine.display_status | translate }}</span>
              </header>
              <div class="body">
                <div class="meta">
                  <span>{{ machine.work_center_name }}</span>
                  <nz-tag>{{ 'iot.enum.protocol.' + machine.protocol_type | translate }}</nz-tag>
                  @if (machine.work_order; as order) {
                    <nz-tag nzColor="blue" data-test="work-order">{{ order.order_number }}</nz-tag>
                  }
                  @if (machine.part_program_code; as program) {
                    <nz-tag nzColor="purple">{{ 'iot.field.partProgram' | translate }}: {{ program }}</nz-tag>
                  }
                  @if (machine.alarm_code; as alarm) {
                    <nz-tag nzColor="red">{{ 'iot.field.alarm' | translate }}: {{ alarm }}</nz-tag>
                  }
                </div>
                <div class="gauges">
                  <app-oee-gauge [value]="machine.oee.total" [label]="'iot.metric.oee' | translate" [size]="120"></app-oee-gauge>
                  <app-oee-gauge [value]="machine.oee.availability" [label]="'iot.metric.availability' | translate"></app-oee-gauge>
                  <app-oee-gauge [value]="machine.oee.performance" [label]="'iot.metric.performance' | translate"></app-oee-gauge>
                  <app-oee-gauge [value]="machine.oee.quality" [label]="'iot.metric.quality' | translate"></app-oee-gauge>
                </div>
                <dl class="figures">
                  <div>
                    <dt>{{ 'iot.metric.goodParts' | translate }}</dt>
                    <dd data-test="good">{{ machine.good_parts }}</dd>
                  </div>
                  <div>
                    <dt>{{ 'iot.metric.scrapParts' | translate }}</dt>
                    <dd data-test="scrap">{{ machine.scrap_parts }}</dd>
                  </div>
                  <div>
                    <dt>{{ 'iot.metric.power' | translate }}</dt>
                    <dd>{{ machine.instant_power_kw ?? '–' }}</dd>
                  </div>
                  <div>
                    <dt>{{ 'iot.metric.kwhPerUnit' | translate }}</dt>
                    <dd>{{ machine.kwh_per_unit ?? '–' }}</dd>
                  </div>
                </dl>
                @if (machine.open_stop; as stop) {
                  <div class="stop">
                    {{ 'iot.enum.stopCategory.' + stop.stop_category | translate }} · {{ duration(stop.duration_seconds) }}
                    @if (stop.is_micro_stop) {
                      <nz-tag>{{ 'iot.board.microStop' | translate }}</nz-tag>
                    }
                  </div>
                }
                <div class="actions">
                  <button nz-button nzSize="small" type="button" data-test="open-dispatch" (click)="openDispatch(machine)">
                    {{ 'iot.action.dispatchRecipe' | translate }}
                  </button>
                </div>
              </div>
            </section>
          }
        </div>
      </nz-spin>
    </div>

    <nz-modal
      [nzVisible]="stopTarget() !== null"
      [nzTitle]="'iot.board.reasonTitle' | translate"
      [nzFooter]="null"
      (nzOnCancel)="stopTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'iot.board.reasonHint' | translate }}</p>
        <div class="reasons">
          @for (code of reasonCodes(); track code) {
            <button
              nz-button
              nzSize="large"
              type="button"
              [attr.data-reason]="code"
              [nzLoading]="store.saving()"
              (click)="assign(code)"
            >
              {{ 'iot.enum.reason.' + code | translate }}
            </button>
          }
        </div>
      </ng-container>
    </nz-modal>

    <app-dispatch-drawer [machine]="dispatchTarget()" (closed)="dispatchTarget.set(null)"></app-dispatch-drawer>
  `,
  styles: `
    .board.kiosk {
      background: #141414;
      color: #fff;
      padding: 16px;
      min-height: 100vh;
      overflow: auto;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-bottom: 12px;
    }
    .spacer {
      flex: 1;
    }
    .chip {
      padding: 4px 12px;
      border-radius: 4px;
      font-weight: 700;
    }
    .stop-banner {
      margin-bottom: 12px;
    }
    .banner-row {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-top: 4px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
      gap: 16px;
    }
    .tile {
      border: 3px solid;
      border-radius: 8px;
      overflow: hidden;
      background: #fff;
      color: #141414;
    }
    .tile header {
      display: flex;
      justify-content: space-between;
      padding: 8px 12px;
      font-size: 18px;
      font-weight: 700;
    }
    .body {
      padding: 12px;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
    }
    .gauges {
      display: flex;
      gap: 8px;
      align-items: flex-end;
      justify-content: space-around;
      margin: 12px 0;
    }
    .figures {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin: 0;
      text-align: center;
    }
    .figures dt {
      font-size: 11px;
      text-transform: uppercase;
      opacity: 0.7;
    }
    .figures dd {
      margin: 0;
      font-size: 22px;
      font-weight: 700;
    }
    .stop {
      margin-top: 8px;
      font-weight: 600;
      color: #cf1322;
    }
    .actions {
      margin-top: 8px;
      text-align: right;
    }
    .reasons {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }
  `,
})
export class AndonBoardComponent implements OnInit {
  protected readonly store = inject(IotStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  protected readonly fullscreen = signal(false);
  protected readonly stopTarget = signal<StopTarget | null>(null);
  protected readonly dispatchTarget = signal<IotBoardMachine | null>(null);

  protected readonly statuses = computed(
    () => this.store.dictionary()?.display_statuses ?? ['RUNNING_PRODUCTION', 'SETUP', 'IDLE_STARVED', 'UNPLANNED_BREAKDOWN', 'PLANNED_MAINTENANCE', 'OFFLINE'] as const,
  );
  protected readonly reasonCodes = computed<readonly IotReasonCode[]>(
    () => this.store.dictionary()?.reason_codes ?? [],
  );
  protected readonly awaiting = computed(() =>
    (this.store.board()?.machines ?? []).filter((m) => m.open_stop?.requires_operator_reason === true),
  );

  protected readonly colors = statusColors;
  protected readonly duration = formatDuration;

  ngOnInit(): void {
    void this.store.loadBoard();

    const timer = setInterval(() => void this.store.loadBoard(true), BOARD_REFRESH_SECONDS * 1000);
    const onChange = (): void => this.fullscreen.set(this.document.fullscreenElement !== null);
    this.document.addEventListener('fullscreenchange', onChange);
    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      this.document.removeEventListener('fullscreenchange', onChange);
    });
  }

  protected refresh(): void {
    void this.store.loadBoard();
  }

  protected async toggleFullscreen(): Promise<void> {
    if (this.document.fullscreenElement !== null) {
      await this.document.exitFullscreen();
      return;
    }
    await this.root().nativeElement.requestFullscreen?.();
  }

  protected openReason(machine: IotBoardMachine): void {
    if (machine.open_stop) {
      this.stopTarget.set({ stopId: machine.open_stop.id, machine });
    }
  }

  protected async assign(code: string): Promise<void> {
    const target = this.stopTarget();
    if (target === null) {
      return;
    }
    const outcome = await this.store.assignReason(target.stopId, code);
    if (reportOutcome(this.message, this.translate, outcome, 'iot.message.reasonSaved')) {
      this.stopTarget.set(null);
    }
  }

  protected openDispatch(machine: IotBoardMachine): void {
    this.dispatchTarget.set(machine);
  }
}
