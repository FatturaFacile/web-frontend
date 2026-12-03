import { computed, inject, Service, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { PayrollReconciliationApiService } from './payroll-reconciliation-api.service';
import {
  AnomalyFilters,
  AnomalyPageMeta,
  Envelope,
  ExportFile,
  ExportFormat,
  ExportJurisdiction,
  LockPayload,
  LockResult,
  Reconciliation,
  ReconciliationMeta,
} from './payroll-reconciliation.models';
import { defaultJurisdiction, DEFAULT_PER_PAGE, previousMonth } from './payroll-reconciliation.utils';

/** The four steps of the wizard, in order. */
export const WIZARD_STEPS = ['period', 'anomalies', 'lock', 'export'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

const EMPTY_META: AnomalyPageMeta = { current_page: 1, per_page: DEFAULT_PER_PAGE, total: 0, last_page: 1 };

const DEFAULT_FILTERS: AnomalyFilters = {
  severity: null,
  code: null,
  employeeId: null,
  page: 1,
  perPage: DEFAULT_PER_PAGE,
};

/**
 * Signal state of the monthly payroll reconciliation wizard: the chosen month, the reconciliation read from the API
 * (summary, per-employee hours, one page of anomalies), the anomaly filters, the lock outcome and the export choice.
 * Every action returns the observable already wired to the signals; the component subscribes and reports to the user.
 */
@Service()
export class PayrollReconciliationStore {
  private readonly api = inject(PayrollReconciliationApiService);

  readonly year = signal(previousMonth().year);
  readonly month = signal(previousMonth().month);
  readonly step = signal<WizardStep>('period');

  readonly data = signal<Reconciliation | null>(null);
  readonly anomalyMeta = signal<AnomalyPageMeta>(EMPTY_META);
  readonly filters = signal<AnomalyFilters>(DEFAULT_FILTERS);
  readonly loading = signal(false);
  readonly failed = signal(false);

  readonly locking = signal(false);
  readonly lockResult = signal<LockResult | null>(null);

  readonly exporting = signal(false);
  readonly format = signal<ExportFormat>('lul_csv');
  readonly jurisdiction = signal<ExportJurisdiction>(defaultJurisdiction('lul_csv'));
  readonly lastExport = signal<ExportFile | null>(null);

  readonly summary = computed(() => this.data()?.summary ?? null);
  readonly employees = computed(() => this.data()?.employees ?? []);
  readonly anomalies = computed(() => this.data()?.anomalies ?? []);
  readonly totals = computed(() => this.data()?.totals ?? null);
  readonly hasBlocking = computed(() => (this.summary()?.blocking_anomalies ?? 0) > 0);
  readonly locked = computed(() => this.summary()?.locked === true || this.lockResult() !== null);
  /** The lock the user can apply: the month is not locked yet (blocking anomalies need an acknowledged override). */
  readonly lockable = computed(() => this.data() !== null && !this.locked());
  readonly stepIndex = computed(() => WIZARD_STEPS.indexOf(this.step()));
  /** The export reads the lock snapshot, so it needs a locked month. */
  readonly exportable = computed(() => this.locked());

  setPeriod(year: number, month: number): void {
    if (year === this.year() && month === this.month()) {
      return;
    }

    this.year.set(year);
    this.month.set(month);
    this.data.set(null);
    this.lockResult.set(null);
    this.lastExport.set(null);
    this.filters.set(DEFAULT_FILTERS);
    this.anomalyMeta.set(EMPTY_META);
  }

  goTo(step: WizardStep): void {
    this.step.set(step);
  }

  next(): void {
    this.step.set(WIZARD_STEPS[Math.min(this.stepIndex() + 1, WIZARD_STEPS.length - 1)]);
  }

  back(): void {
    this.step.set(WIZARD_STEPS[Math.max(this.stepIndex() - 1, 0)]);
  }

  /** Changes a filter and goes back to the first page; the caller reloads. */
  setFilters(patch: Partial<Pick<AnomalyFilters, 'severity' | 'code' | 'employeeId'>>): void {
    this.filters.update((current) => ({ ...current, ...patch, page: 1 }));
  }

  setPage(page: number): void {
    this.filters.update((current) => ({ ...current, page }));
  }

  setPerPage(perPage: number): void {
    this.filters.update((current) => ({ ...current, perPage, page: 1 }));
  }

  setFormat(format: ExportFormat): void {
    this.format.set(format);
    this.jurisdiction.set(defaultJurisdiction(format));
  }

  setJurisdiction(jurisdiction: ExportJurisdiction): void {
    this.jurisdiction.set(jurisdiction);
  }

  load(): Observable<Envelope<Reconciliation, ReconciliationMeta>> {
    this.loading.set(true);
    this.failed.set(false);

    return this.api.reconciliation(this.year(), this.month(), this.filters()).pipe(
      tap({
        next: (res) => {
          this.data.set(res.data);
          this.anomalyMeta.set(res.meta?.anomalies ?? EMPTY_META);
        },
        error: () => this.failed.set(true),
      }),
      finalize(() => this.loading.set(false)),
    );
  }

  /** Locks the month; on success the month reads as locked and the wizard moves on to the export. */
  lock(payload: LockPayload): Observable<Envelope<LockResult>> {
    this.locking.set(true);

    return this.api.lock(this.year(), this.month(), payload).pipe(
      tap((res) => {
        this.lockResult.set(res.data);
        this.data.update((current) =>
          current
            ? {
                ...current,
                closing_status: 'closed',
                summary: { ...current.summary, locked: true, can_lock: false },
              }
            : current,
        );
      }),
      finalize(() => this.locking.set(false)),
    );
  }

  export(): Observable<ExportFile> {
    this.exporting.set(true);

    return this.api
      .export(this.year(), this.month(), { format: this.format(), jurisdiction: this.jurisdiction() })
      .pipe(
        tap((file) => this.lastExport.set(file)),
        finalize(() => this.exporting.set(false)),
      );
  }
}
