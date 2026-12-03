import { computed, inject, Service, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { HcmDashboardApiService } from './hcm-dashboard-api.service';
import { Envelope, HcmDashboard } from './hcm-dashboard.models';
import { DEFAULT_WINDOW_DAYS } from './hcm-dashboard.utils';

/**
 * Signal state of the HCM dashboard: the report of the API, the expiry window the user picked and the loading and error
 * flags. `load()` returns the observable already wired to the signals, so the component only subscribes.
 */
@Service()
export class HcmDashboardStore {
  private readonly api = inject(HcmDashboardApiService);

  readonly data = signal<HcmDashboard | null>(null);
  readonly days = signal(DEFAULT_WINDOW_DAYS);
  readonly loading = signal(false);
  readonly failed = signal(false);

  readonly headcount = computed(() => this.data()?.headcount ?? null);
  readonly pendingLeave = computed(() => this.data()?.pending_leave_approvals ?? null);
  readonly payroll = computed(() => this.data()?.payroll_readiness ?? null);

  /** `true` when the report loaded and nobody is employed yet: the page shows the empty state. */
  readonly empty = computed(() => {
    const headcount = this.headcount();

    return headcount !== null && headcount.total === 0;
  });

  setDays(days: number): void {
    this.days.set(days);
  }

  load(): Observable<Envelope<HcmDashboard>> {
    this.loading.set(true);
    this.failed.set(false);

    return this.api.dashboard({ days: this.days() }).pipe(
      tap({
        next: (res) => this.data.set(res.data),
        error: () => this.failed.set(true),
      }),
      finalize(() => this.loading.set(false)),
    );
  }
}
