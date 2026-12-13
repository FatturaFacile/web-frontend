import { computed, inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TimesheetsApiService } from './timesheets-api.service';
import { ActiveTimer, StartTimerPayload, TimesheetOptions } from './timesheets.models';
import { elapsedSeconds, formatClock } from './timesheets.utils';

/**
 * The running project timer of the person (Mod 080), shared by the header widget and the pages. The server counts the
 * time; the store keeps what the server answered and when, and the `now` signal (driven by the widget) makes the
 * clock tick between two answers.
 */
@Service()
export class ActiveTimerStore {
  private readonly api = inject(TimesheetsApiService);
  private receivedAt = Date.now();

  readonly timer = signal<ActiveTimer | null>(null);
  readonly options = signal<TimesheetOptions | null>(null);
  readonly now = signal(Date.now());
  readonly busy = signal(false);
  /** False once the API refused the timer (no access to the projects module). */
  readonly available = signal(true);
  readonly error = signal(false);

  readonly running = computed(() => {
    const timer = this.timer();

    return timer !== null && !timer.is_paused;
  });

  readonly seconds = computed(() => {
    const timer = this.timer();

    return timer === null ? 0 : elapsedSeconds(timer, this.receivedAt, this.now());
  });

  readonly clock = computed(() => formatClock(this.seconds()));

  tick(nowMs: number = Date.now()): void {
    this.now.set(nowMs);
  }

  async refresh(): Promise<void> {
    try {
      this.setTimer((await firstValueFrom(this.api.timer())).data);
      this.error.set(false);
    } catch (error) {
      this.handle(error);
    }
  }

  async loadOptions(): Promise<void> {
    if (this.options() !== null) {
      return;
    }

    try {
      this.options.set((await firstValueFrom(this.api.options())).data);
    } catch (error) {
      this.handle(error);
    }
  }

  async start(payload: StartTimerPayload): Promise<boolean> {
    return this.run(async () =>
      this.setTimer((await firstValueFrom(this.api.startTimer(payload))).data),
    );
  }

  async pause(): Promise<boolean> {
    return this.run(async () => this.setTimer((await firstValueFrom(this.api.pauseTimer())).data));
  }

  async resume(): Promise<boolean> {
    return this.run(async () => this.setTimer((await firstValueFrom(this.api.resumeTimer())).data));
  }

  async stop(description?: string | null): Promise<boolean> {
    return this.run(async () => {
      await firstValueFrom(this.api.stopTimer(description));
      this.setTimer(null);
    });
  }

  async discard(): Promise<boolean> {
    return this.run(async () => {
      await firstValueFrom(this.api.discardTimer());
      this.setTimer(null);
    });
  }

  private setTimer(timer: ActiveTimer | null): void {
    const valid =
      timer && typeof timer === 'object' && !Array.isArray(timer) && typeof timer.id === 'string'
        ? timer
        : null;
    this.receivedAt = Date.now();
    this.now.set(this.receivedAt);
    this.timer.set(valid);
  }

  private async run(action: () => Promise<void>): Promise<boolean> {
    this.busy.set(true);
    this.error.set(false);

    try {
      await action();

      return true;
    } catch (error) {
      this.handle(error);

      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private handle(error: unknown): void {
    const status = (error as { status?: number }).status;

    if (status === 403 || status === 404) {
      this.available.set(false);

      return;
    }

    this.error.set(true);
  }
}
