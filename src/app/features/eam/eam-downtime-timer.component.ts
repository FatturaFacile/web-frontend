import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  Service,
  signal,
} from '@angular/core';
import { downtimeSeconds, formatClock } from './eam.util';

/** One shared one-second clock: every running timer of the screen reads it, so a long list does not start a timer per row. */
@Service()
export class EamClockService {
  readonly now = signal(new Date());

  constructor() {
    const handle = setInterval(() => this.now.set(new Date()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(handle));
  }
}

/** The downtime of a stopped machine as a live `HH:MM:SS` clock; once the machine restarted it shows the final value. */
@Component({
  selector: 'app-eam-downtime-timer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span
    class="downtime-timer"
    [class.running]="running()"
    [attr.data-test]="'downtime-timer'"
    >{{ text() }}</span
  >`,
  styles: [
    '.downtime-timer { font-variant-numeric: tabular-nums; font-weight: 600; } .running { color: var(--ant-error-color, #ff4d4f); }',
  ],
})
export class EamDowntimeTimerComponent {
  private readonly clock = inject(EamClockService);

  readonly stoppedAt = input<string | null>(null);
  readonly restartedAt = input<string | null>(null);
  /** Final downtime reported by the API once the machine restarted. */
  readonly finalMinutes = input<number | null>(null);

  protected readonly running = computed(
    () => this.stoppedAt() !== null && this.restartedAt() === null,
  );
  protected readonly text = computed(() =>
    formatClock(
      downtimeSeconds(
        {
          machine_stopped_at: this.stoppedAt(),
          machine_restarted_at: this.restartedAt(),
          actual_downtime_minutes: this.finalMinutes(),
        },
        this.clock.now(),
      ),
    ),
  );
}
