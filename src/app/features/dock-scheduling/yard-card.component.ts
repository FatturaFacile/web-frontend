import { Component, computed, input, output } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DockYardCard } from '@core';
import { TranslatePipe } from '@shared';
import {
  DEFAULT_GRACE_MINUTES,
  durationLabel,
  gracePercent,
  progressStatus,
  severityColor,
  statusColor,
  timeOf,
} from './dock-scheduling.util';

/** The column a card is shown in; the waiting and at-dock cards carry the grace period bar. */
export type YardCardKind = 'waiting' | 'dock' | 'expected' | 'late';

/**
 * A truck of the yard board: plate, carrier, dock and bay, the progress bar of the 90 minute free time (green below 60 minutes, amber from 60,
 * red from 85), the badge of a carrier that arrived out of its window and the gatehouse actions of the current step.
 */
@Component({
  selector: 'app-yard-card',
  imports: [NzButtonModule, NzProgressModule, NzTagModule, TranslatePipe],
  styleUrl: './dock-scheduling.scss',
  template: `
    @let c = card();
    <article class="yard-card" data-test="yard-card" [class]="'sev-' + c.severity">
      <div>
        <span class="plate">{{ c.tractor_plate ?? c.booking_reference }}</span>
        <nz-tag [nzColor]="statusColor(c.status)">
          {{ 'DOCK_SCHEDULING.UI.STATUS.' + c.status | translate }}
        </nz-tag>
      </div>
      <div class="meta">
        {{ c.carrier_company_name ?? '' }}
        @if (c.driver_name) {
          · {{ c.driver_name }}
        }
        @if (c.trailer_plate) {
          · {{ c.trailer_plate }}
        }
      </div>
      <div class="meta">
        @if (c.dock) {
          {{ 'DOCK_SCHEDULING.UI.dock' | translate }}: {{ c.dock.code }} ·
        }
        @if (c.waiting_bay) {
          {{ 'DOCK_SCHEDULING.UI.waiting_bay' | translate }}: {{ c.waiting_bay }} ·
        }
        {{ 'DOCK_SCHEDULING.UI.slot' | translate }}: {{ time(c.scheduled_start_at) }}–{{
          time(c.scheduled_end_at)
        }}
      </div>
      @if (showsGrace()) {
        <nz-progress
          nzSize="small"
          data-test="grace-progress"
          [nzPercent]="percent()"
          [nzStatus]="progress(c.severity)"
          [nzStrokeColor]="color(c.severity)"
          [nzFormat]="noFormat"
        ></nz-progress>
        <div class="meta" data-test="grace-text">
          {{ 'DOCK_SCHEDULING.UI.elapsed' | translate: { time: duration(c.elapsed_minutes) } }} ·
          @if (c.remaining_grace_minutes >= 0) {
            {{
              'DOCK_SCHEDULING.UI.grace_remaining'
                | translate: { time: duration(c.remaining_grace_minutes) }
            }}
          } @else {
            {{
              'DOCK_SCHEDULING.UI.grace_exceeded'
                | translate: { time: duration(-c.remaining_grace_minutes) }
            }}
          }
        </div>
      }
      @if (c.is_carrier_out_of_window) {
        <nz-tag nzColor="blue" data-test="late-badge">
          {{
            'DOCK_SCHEDULING.UI.carrier_late_excluded'
              | translate: { minutes: c.carrier_delay_minutes }
          }}
        </nz-tag>
      }
      <div class="card-actions">
        @if (kind() === 'waiting') {
          <button
            nz-button
            nzType="primary"
            nzSize="small"
            type="button"
            data-test="call"
            [disabled]="busy()"
            (click)="call.emit(c)"
          >
            {{ 'DOCK_SCHEDULING.UI.call_to_dock' | translate }}
          </button>
        }
        @if (c.status === 'called_to_dock') {
          <button
            nz-button
            nzType="primary"
            nzSize="small"
            type="button"
            data-test="start"
            [disabled]="busy()"
            (click)="start.emit(c)"
          >
            {{ 'DOCK_SCHEDULING.UI.start_operations' | translate }}
          </button>
        }
        @if (c.status === 'loading_unloading') {
          <button
            nz-button
            nzType="primary"
            nzSize="small"
            type="button"
            data-test="finish"
            [disabled]="busy()"
            (click)="finish.emit(c)"
          >
            {{ 'DOCK_SCHEDULING.UI.finish_operations' | translate }}
          </button>
        }
        @if (c.status === 'completed') {
          <button
            nz-button
            nzSize="small"
            type="button"
            data-test="exit"
            [disabled]="busy()"
            (click)="exit.emit(c)"
          >
            {{ 'DOCK_SCHEDULING.UI.confirm_gate_exit' | translate }}
          </button>
        }
        @if (showsGrace()) {
          <button
            nz-button
            nzType="link"
            nzSize="small"
            type="button"
            data-test="force-majeure"
            [disabled]="busy()"
            (click)="forceMajeure.emit(c)"
          >
            {{ 'DOCK_SCHEDULING.UI.LIABILITY.force_majeure' | translate }}
          </button>
        }
      </div>
    </article>
  `,
})
export class YardCardComponent {
  readonly card = input.required<DockYardCard>();
  readonly kind = input<YardCardKind>('waiting');
  readonly gracePeriod = input(DEFAULT_GRACE_MINUTES);
  readonly busy = input(false);

  readonly call = output<DockYardCard>();
  readonly start = output<DockYardCard>();
  readonly finish = output<DockYardCard>();
  readonly exit = output<DockYardCard>();
  readonly forceMajeure = output<DockYardCard>();

  protected readonly statusColor = statusColor;
  protected readonly progress = progressStatus;
  protected readonly color = severityColor;
  protected readonly noFormat = (): string => '';

  protected readonly showsGrace = computed(
    () => this.kind() === 'waiting' || this.kind() === 'dock',
  );
  protected readonly percent = computed(() =>
    gracePercent(this.card().elapsed_minutes, this.gracePeriod()),
  );

  protected time(iso: string | null): string {
    return timeOf(iso);
  }

  protected duration(minutes: number): string {
    return durationLabel(minutes);
  }
}
