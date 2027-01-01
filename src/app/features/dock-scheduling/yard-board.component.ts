import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { DOCK_CALL_CHANNELS, DockCallChannel, DockYardCard, LoadingDock } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { YardBoardStore } from './dock-scheduling.stores';
import { YardCardComponent } from './yard-card.component';
import { DockProblem, timeOf } from './dock-scheduling.util';

/** Refresh period of the board in milliseconds. */
export const YARD_POLL_MS = 15_000;

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/**
 * Live yard and gatehouse board: trucks waiting at the gate, at a dock, expected and late. Each truck shows how much of the 90 minute free time
 * of D.Lgs. 286/2005 it has used (green below 60, amber from 60, red from 85) and the gatehouse calls, starts, finishes and releases it.
 */
@Component({
  selector: 'app-yard-board',
  imports: [
    FormsModule,
    RouterLink,
    YardCardComponent,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [YardBoardStore],
  styleUrl: './dock-scheduling.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.DOCK_YARD' | translate"
      [subtitle]="'DOCK_SCHEDULING.UI.yard_hint' | translate: { minutes: store.gracePeriod() }"
    >
      <a
        nz-button
        header-actions
        data-test="open-display"
        routerLink="/dock-scheduling/yard-display"
        target="_blank"
      >
        {{ 'DOCK_SCHEDULING.UI.open_display' | translate }}
      </a>
      <button nz-button type="button" header-actions data-test="refresh" (click)="store.load()">
        {{ 'DOCK_SCHEDULING.UI.refresh' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as problem) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="problem.detail ?? ('DOCK_SCHEDULING.UI.load_error' | translate)"
      ></nz-alert>
    }

    @if (store.board(); as board) {
      <div class="kpi-grid" data-test="kpis">
        <nz-card nzSize="small">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_waiting' | translate"
            [nzValue]="board.kpis.waiting_count"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_at_dock' | translate"
            [nzValue]="board.kpis.at_dock_count"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_expected' | translate"
            [nzValue]="board.kpis.expected_today"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small" [class.warn]="board.kpis.late_arrivals > 0">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_late' | translate"
            [nzValue]="board.kpis.late_arrivals"
          ></nz-statistic>
        </nz-card>
        <nz-card nzSize="small" [class.danger]="board.kpis.over_grace_count > 0">
          <nz-statistic
            [nzTitle]="'DOCK_SCHEDULING.UI.kpi_over_grace' | translate"
            [nzValue]="board.kpis.over_grace_count"
          ></nz-statistic>
        </nz-card>
      </div>
      <p class="polling" data-test="polling">
        {{ 'DOCK_SCHEDULING.UI.auto_refresh' | translate: { seconds: pollSeconds } }} ·
        {{ 'DOCK_SCHEDULING.UI.updated_at' | translate: { time: time(board.server_time) } }}
      </p>
    }

    <nz-spin [nzSpinning]="store.loading() && !store.board()">
      <div class="yard-columns" data-test="columns">
        <section class="yard-column" data-test="col-waiting">
          <h3>
            {{ 'DOCK_SCHEDULING.UI.col_waiting' | translate }}
            <nz-badge
              [nzCount]="store.waiting().length"
              [nzShowZero]="true"
              nzStandalone
            ></nz-badge>
          </h3>
          @for (card of store.waiting(); track card.appointment_id) {
            <app-yard-card
              [card]="card"
              kind="waiting"
              [gracePeriod]="store.gracePeriod()"
              [busy]="store.busyId() === card.appointment_id"
              (call)="openCall($event)"
              (start)="start($event)"
              (finish)="finish($event)"
              (exit)="exit($event)"
              (forceMajeure)="openForceMajeure($event)"
            />
          }
        </section>
        <section class="yard-column" data-test="col-at-dock">
          <h3>
            {{ 'DOCK_SCHEDULING.UI.col_at_dock' | translate }}
            <nz-badge [nzCount]="store.atDock().length" [nzShowZero]="true" nzStandalone></nz-badge>
          </h3>
          @for (card of store.atDock(); track card.appointment_id) {
            <app-yard-card
              [card]="card"
              kind="dock"
              [gracePeriod]="store.gracePeriod()"
              [busy]="store.busyId() === card.appointment_id"
              (call)="openCall($event)"
              (start)="start($event)"
              (finish)="finish($event)"
              (exit)="exit($event)"
              (forceMajeure)="openForceMajeure($event)"
            />
          }
        </section>
        <section class="yard-column" data-test="col-expected">
          <h3>
            {{ 'DOCK_SCHEDULING.UI.col_expected' | translate }}
            <nz-badge
              [nzCount]="store.expected().length"
              [nzShowZero]="true"
              nzStandalone
            ></nz-badge>
          </h3>
          @for (card of store.expected(); track card.appointment_id) {
            <app-yard-card
              [card]="card"
              kind="expected"
              [gracePeriod]="store.gracePeriod()"
              [busy]="store.busyId() === card.appointment_id"
              (call)="openCall($event)"
              (start)="start($event)"
              (finish)="finish($event)"
              (exit)="exit($event)"
              (forceMajeure)="openForceMajeure($event)"
            />
          }
        </section>
        <section class="yard-column" data-test="col-late">
          <h3>
            {{ 'DOCK_SCHEDULING.UI.col_late' | translate }}
            <nz-badge [nzCount]="store.late().length" [nzShowZero]="true" nzStandalone></nz-badge>
          </h3>
          @for (card of store.late(); track card.appointment_id) {
            <app-yard-card
              [card]="card"
              kind="late"
              [gracePeriod]="store.gracePeriod()"
              [busy]="store.busyId() === card.appointment_id"
              (call)="openCall($event)"
              (start)="start($event)"
              (finish)="finish($event)"
              (exit)="exit($event)"
              (forceMajeure)="openForceMajeure($event)"
            />
          }
        </section>
      </div>
    </nz-spin>

    <nz-modal
      [nzVisible]="excused() !== null"
      [nzTitle]="'DOCK_SCHEDULING.UI.LIABILITY.force_majeure' | translate"
      [nzOkText]="'DOCK_SCHEDULING.UI.save' | translate"
      [nzCancelText]="'DOCK_SCHEDULING.UI.cancel' | translate"
      [nzOkDisabled]="!reason().trim()"
      (nzOnOk)="confirmForceMajeure()"
      (nzOnCancel)="excused.set(null)"
    >
      <ng-container *nzModalContent>
        @if (excused(); as card) {
          <p>
            <strong>{{ card.tractor_plate ?? card.booking_reference }}</strong>
            {{ card.carrier_company_name ?? '' }}
          </p>
        }
        <label class="field">
          <span>{{ 'RES.F.reason' | translate }}</span>
          <textarea
            nz-input
            rows="3"
            maxlength="500"
            data-test="force-majeure-reason"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="calling() !== null"
      [nzTitle]="'DOCK_SCHEDULING.UI.call_to_dock' | translate"
      [nzOkText]="'DOCK_SCHEDULING.UI.send_call' | translate"
      [nzCancelText]="'DOCK_SCHEDULING.UI.cancel' | translate"
      [nzOkLoading]="callBusy()"
      [nzOkDisabled]="callDockId() === null"
      (nzOnOk)="confirmCall()"
      (nzOnCancel)="calling.set(null)"
    >
      <ng-container *nzModalContent>
        @if (callError(); as problem) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            data-test="call-error"
            [nzMessage]="problem.detail ?? ('DOCK_SCHEDULING.UI.save_error' | translate)"
          ></nz-alert>
        }
        @if (calling(); as card) {
          <p>
            <strong>{{ card.tractor_plate ?? card.booking_reference }}</strong>
            {{ card.carrier_company_name ?? '' }}
          </p>
        }
        <label class="field">
          <span>{{ 'DOCK_SCHEDULING.UI.dock' | translate }}</span>
          <nz-select
            data-test="call-dock"
            [ngModel]="callDockId()"
            (ngModelChange)="callDockId.set($event)"
          >
            @for (dock of docks(); track dock.id) {
              <nz-option [nzValue]="dock.id" [nzLabel]="dock.code + ' · ' + dock.name"></nz-option>
            }
          </nz-select>
        </label>
        <div class="field">
          <span>{{ 'DOCK_SCHEDULING.UI.channels' | translate }}</span>
          @for (channel of channels; track channel) {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              nz-checkbox
              [ngModel]="callChannels().includes(channel)"
              (ngModelChange)="toggleChannel(channel, $event)"
              [attr.data-test]="'channel-' + channel"
            >
              {{ 'DOCK_SCHEDULING.UI.CHANNEL.' + channel | translate }}
            </label>
          }
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class YardBoardComponent implements OnInit {
  protected readonly store = inject(YardBoardStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly channels = DOCK_CALL_CHANNELS;
  protected readonly pollSeconds = YARD_POLL_MS / 1000;
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly calling = signal<DockYardCard | null>(null);
  protected readonly docks = signal<LoadingDock[]>([]);
  protected readonly callDockId = signal<string | null>(null);
  protected readonly callChannels = signal<DockCallChannel[]>(['display']);
  protected readonly callBusy = signal(false);
  protected readonly callError = signal<DockProblem | null>(null);
  protected readonly excused = signal<DockYardCard | null>(null);
  protected readonly reason = signal('');

  ngOnInit(): void {
    void this.store.load();
    const handle = setInterval(() => void this.store.load(true), YARD_POLL_MS);
    this.destroyRef.onDestroy(() => clearInterval(handle));
  }

  protected time(iso: string | null): string {
    return timeOf(iso);
  }

  protected async openCall(card: DockYardCard): Promise<void> {
    this.callError.set(null);
    this.callDockId.set(card.dock?.id ?? null);
    this.calling.set(card);
    if (this.docks().length === 0) {
      const outcome = await this.store.docks();
      this.docks.set(outcome.value ?? []);
    }
  }

  protected toggleChannel(channel: DockCallChannel, checked: boolean): void {
    this.callChannels.update((current) =>
      checked
        ? [...current.filter((item) => item !== channel), channel]
        : current.filter((item) => item !== channel),
    );
  }

  protected async confirmCall(): Promise<void> {
    const card = this.calling();
    const dockId = this.callDockId();
    if (card === null || dockId === null) {
      return;
    }
    this.callBusy.set(true);
    this.callError.set(null);
    const outcome = await this.store.callToDock(card.appointment_id, {
      dock_id: dockId,
      channels: this.callChannels(),
    });
    this.callBusy.set(false);
    if (outcome.ok) {
      this.calling.set(null);
      this.notify(true, 'DOCK_SCHEDULING.UI.call_sent', null);
    } else {
      this.callError.set(outcome.problem);
    }
  }

  protected async start(card: DockYardCard): Promise<void> {
    this.report(
      await this.store.startOperations(card.appointment_id),
      'DOCK_SCHEDULING.UI.operations_started',
    );
  }

  protected async finish(card: DockYardCard): Promise<void> {
    this.report(
      await this.store.completeOperations(card.appointment_id),
      'DOCK_SCHEDULING.UI.operations_finished',
    );
  }

  protected async exit(card: DockYardCard): Promise<void> {
    this.report(
      await this.store.gateExit(card.appointment_id),
      'DOCK_SCHEDULING.UI.gate_exit_confirmed',
    );
  }

  protected openForceMajeure(card: DockYardCard): void {
    this.reason.set('');
    this.excused.set(card);
  }

  protected async confirmForceMajeure(): Promise<void> {
    const card = this.excused();
    const reason = this.reason().trim();
    if (card === null || reason === '') {
      return;
    }
    this.excused.set(null);
    this.report(
      await this.store.forceMajeure(card.appointment_id, reason),
      'DOCK_SCHEDULING.UI.saved',
    );
  }

  private report(outcome: { ok: boolean; problem: DockProblem | null }, successKey: string): void {
    this.notify(
      outcome.ok,
      outcome.ok ? successKey : 'DOCK_SCHEDULING.UI.save_error',
      outcome.problem?.detail ?? null,
    );
  }

  private notify(ok: boolean, key: string, text: string | null): void {
    this.feedback.set({ type: ok ? 'success' : 'error', key, text });
  }
}
