import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Service, signal } from '@angular/core';
import { TranslateService } from '@core';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { catchError, finalize, map, Observable, of, switchMap, tap } from 'rxjs';
import { errorDetail } from '../mrp/mrp.utils';
import { MpsApiService } from './mps-api.service';
import {
  MpsBucket,
  MpsCellEdit,
  MpsCellResult,
  MpsDraft,
  MpsFilters,
  MpsForecastSource,
  MpsHorizon,
  MpsHorizonPayload,
  MpsImportResult,
  MpsMatrix,
  MpsRecalculationSummary,
  MpsReleaseResult,
  MpsSchedule,
  MpsSchedulePayload,
  MpsValidation,
} from './mps.models';
import { cellPolicy } from './mps.utils';

const DEFAULT_FILTERS: MpsFilters = { warehouseId: null, search: '' };

/**
 * Signal state of the MPS workspace (Mod 062): the horizons and the selected one, the matrix with its filters, the RCCP series,
 * the cell being edited (the draft) and the busy flags of the import, the recalculation and the release. Every action returns a
 * cold observable wired to the signals that never errors: a failure is reported as a notification and the observable emits
 * `null`, so a component only subscribes.
 */
@Service()
export class MpsStore {
  private readonly api = inject(MpsApiService);
  private readonly notification = inject(NzNotificationService);
  private readonly i18n = inject(TranslateService);

  readonly horizons = signal<MpsHorizon[]>([]);
  readonly horizonsLoading = signal(false);
  readonly selectedHorizonId = signal<string | null>(null);
  readonly matrix = signal<MpsMatrix | null>(null);
  readonly matrixLoading = signal(false);
  readonly filters = signal<MpsFilters>(DEFAULT_FILTERS);

  readonly saving = signal(false);
  readonly importing = signal(false);
  readonly recalculating = signal(false);
  readonly releasing = signal(false);
  readonly savingCell = signal(false);

  /** The cell edit in progress; set while the planner types, cleared on commit or cancel. */
  readonly draft = signal<MpsDraft | null>(null);
  readonly validation = signal<MpsValidation | null>(null);
  readonly validating = signal(false);

  readonly horizon = computed<MpsHorizon | null>(
    () =>
      this.matrix()?.horizon ??
      this.horizons().find((h) => h.id === this.selectedHorizonId()) ??
      null,
  );
  readonly columns = computed(() => this.matrix()?.columns ?? []);
  readonly rows = computed(() => this.matrix()?.rows ?? []);
  readonly rccp = computed(() => this.matrix()?.rccp ?? null);
  readonly dirty = computed(() => this.draft() !== null);
  readonly busy = computed(
    () =>
      this.matrixLoading() ||
      this.importing() ||
      this.recalculating() ||
      this.releasing() ||
      this.savingCell(),
  );
  readonly warehouses = computed(() => {
    const seen = new Map<string, string>();

    for (const row of this.rows()) {
      if (row.schedule.warehouse_id !== null) {
        seen.set(
          row.schedule.warehouse_id,
          row.schedule.warehouse_name ?? row.schedule.warehouse_id,
        );
      }
    }

    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  });
  /** Buckets of the plan with a negative projected balance (a shortage the plan does not cover). */
  readonly shortageCount = computed(() =>
    this.rows().reduce(
      (sum, row) =>
        sum + row.cells.filter((cell) => cell.projected_available_balance_pab < 0).length,
      0,
    ),
  );
  readonly overloadedCount = computed(() => this.rccp()?.overloaded_buckets ?? 0);
  readonly frozenCount = computed(
    () => this.columns().filter((column) => column.time_fence_zone === 'Frozen').length,
  );

  private guard<T>(source: Observable<T>, titleKey: string): Observable<T | null> {
    return source.pipe(
      catchError((error: unknown) => {
        const forbidden = error instanceof HttpErrorResponse && error.status === 403;
        const description = forbidden
          ? this.i18n.instant('MPS.ERR_FORBIDDEN')
          : (errorDetail(error) ?? '');

        this.notification.error(this.i18n.instant(titleKey), description);

        return of(null);
      }),
    );
  }

  loadHorizons(): Observable<MpsHorizon[] | null> {
    this.horizonsLoading.set(true);

    return this.guard(
      this.api.horizons().pipe(
        map((res) => res.data),
        tap((horizons) => this.horizons.set(horizons)),
      ),
      'MPS.ERR_LOAD_HORIZONS',
    ).pipe(finalize(() => this.horizonsLoading.set(false)));
  }

  /** Makes a horizon the current one; the matrix is dropped until `loadMatrix` brings the new one. */
  selectHorizon(horizonId: string | null): void {
    this.selectedHorizonId.set(horizonId);
    this.matrix.set(null);
    this.draft.set(null);
    this.validation.set(null);
    this.filters.set(DEFAULT_FILTERS);
  }

  setFilters(patch: Partial<MpsFilters>): void {
    this.filters.update((current) => ({ ...current, ...patch }));
  }

  loadMatrix(): Observable<MpsMatrix | null> {
    const horizonId = this.selectedHorizonId();

    if (horizonId === null) {
      return of(null);
    }

    this.matrixLoading.set(true);

    return this.guard(
      this.api.matrix(horizonId, this.filters()).pipe(
        map((res) => res.data),
        tap((matrix) => this.matrix.set(matrix)),
      ),
      'MPS.ERR_LOAD_MATRIX',
    ).pipe(finalize(() => this.matrixLoading.set(false)));
  }

  /** Creates (`id` null) or updates a horizon; the horizon list and the matrix follow. */
  saveHorizon(payload: MpsHorizonPayload, id: string | null): Observable<MpsHorizon | null> {
    this.saving.set(true);

    return this.guard(
      this.api.saveHorizon(payload, id).pipe(
        map((res) => res.data),
        tap((horizon) => {
          this.notification.success(this.i18n.instant('MPS.MSG_SAVED'), horizon.code);
          this.horizons.update((list) =>
            id === null ? [horizon, ...list] : list.map((h) => (h.id === horizon.id ? horizon : h)),
          );
          this.selectedHorizonId.set(horizon.id);
        }),
        switchMap((horizon) => this.loadMatrix().pipe(map(() => horizon))),
      ),
      'MPS.ERR_SAVE_HORIZON',
    ).pipe(finalize(() => this.saving.set(false)));
  }

  saveSchedule(payload: MpsSchedulePayload, id: string | null): Observable<MpsSchedule | null> {
    const horizonId = this.selectedHorizonId();

    if (horizonId === null) {
      return of(null);
    }

    this.saving.set(true);

    return this.guard(
      this.api.saveSchedule(payload, horizonId, id).pipe(
        map((res) => res.data),
        tap(() => this.notification.success(this.i18n.instant('MPS.MSG_ITEM_SAVED'), '')),
        switchMap((schedule) => this.loadMatrix().pipe(map(() => schedule))),
      ),
      'MPS.ERR_SAVE_ITEM',
    ).pipe(finalize(() => this.saving.set(false)));
  }

  removeSchedule(id: string): Observable<boolean> {
    this.saving.set(true);

    return this.guard(
      this.api.deleteSchedule(id).pipe(
        tap(() => this.notification.success(this.i18n.instant('MPS.MSG_ITEM_REMOVED'), '')),
        switchMap(() => this.loadMatrix()),
        map(() => true),
      ),
      'MPS.ERR_REMOVE_ITEM',
    ).pipe(
      map((done) => done === true),
      finalize(() => this.saving.set(false)),
    );
  }

  importDemand(source: MpsForecastSource): Observable<MpsImportResult | null> {
    const horizonId = this.selectedHorizonId();

    if (horizonId === null) {
      return of(null);
    }

    this.importing.set(true);

    return this.guard(
      this.api.importDemand(horizonId, source).pipe(
        map((res) => res.data),
        tap((result) =>
          this.notification.success(
            this.i18n.instant('MPS.MSG_IMPORTED'),
            this.i18n.instant('MPS.MSG_IMPORTED_DETAIL', {
              forecast: result.import.forecast_buckets,
              orders: result.import.order_buckets,
              frozen: result.import.skipped_frozen_buckets,
            }),
          ),
        ),
        switchMap((result) => this.loadMatrix().pipe(map(() => result))),
      ),
      'MPS.ERR_IMPORT',
    ).pipe(finalize(() => this.importing.set(false)));
  }

  recalculate(): Observable<MpsRecalculationSummary | null> {
    const horizonId = this.selectedHorizonId();

    if (horizonId === null) {
      return of(null);
    }

    this.recalculating.set(true);

    return this.guard(
      this.api.recalculate(horizonId).pipe(
        map((res) => res.data),
        tap((summary) =>
          this.notification.success(
            this.i18n.instant('MPS.MSG_RECALCULATED'),
            this.i18n.instant('MPS.MSG_RECALCULATED_DETAIL', {
              shortages: summary.negative_pab_buckets,
              overloads: summary.overloaded_buckets,
            }),
          ),
        ),
        switchMap((summary) => this.loadMatrix().pipe(map(() => summary))),
      ),
      'MPS.ERR_RECALCULATE',
    ).pipe(finalize(() => this.recalculating.set(false)));
  }

  /** The pre-release summary: negative PAB, RCCP overloads and what would be released. */
  loadValidation(): Observable<MpsValidation | null> {
    const horizonId = this.selectedHorizonId();

    if (horizonId === null) {
      return of(null);
    }

    this.validating.set(true);

    return this.guard(
      this.api.validation(horizonId).pipe(
        map((res) => res.data),
        tap((validation) => this.validation.set(validation)),
      ),
      'MPS.ERR_VALIDATE',
    ).pipe(finalize(() => this.validating.set(false)));
  }

  release(acknowledgeWarnings: boolean): Observable<MpsReleaseResult | null> {
    const horizonId = this.selectedHorizonId();

    if (horizonId === null) {
      return of(null);
    }

    this.releasing.set(true);

    return this.guard(
      this.api.release(horizonId, acknowledgeWarnings).pipe(
        map((res) => res.data),
        tap((result) =>
          this.notification.success(
            this.i18n.instant('MPS.MSG_RELEASED'),
            this.i18n.instant('MPS.MSG_RELEASED_DETAIL', {
              buckets: result.released_buckets,
              quantity: result.released_quantity,
            }),
          ),
        ),
        switchMap((result) => this.loadMatrix().pipe(map(() => result))),
      ),
      'MPS.ERR_RELEASE',
    ).pipe(finalize(() => this.releasing.set(false)));
  }

  startDraft(draft: MpsDraft): void {
    this.draft.set(draft);
  }

  cancelDraft(): void {
    this.draft.set(null);
  }

  /**
   * Saves one cell. A frozen, locked or released bucket goes through the management override (the caller supplies the note);
   * a slushy bucket's capacity and material warning is shown as a notification. The matrix and the RCCP series are reloaded
   * so every PAB, ATP and load reflects the edit.
   */
  updateCell(bucket: MpsBucket, edit: MpsCellEdit): Observable<MpsCellResult | null> {
    this.savingCell.set(true);
    // Locking or unlocking a bucket that is only locked by hand is the planner's own decision; a frozen or released bucket needs the override.
    const manualLockOnly =
      edit.field === 'is_manually_locked' &&
      bucket.time_fence_zone !== 'Frozen' &&
      bucket.released_at === null;
    const override = cellPolicy(bucket) === 'override' && !manualLockOnly;

    return this.guard(
      this.api.updateCell(bucket.id, edit, override).pipe(
        map((res) => res.data),
        tap((result) => {
          if (this.draft()?.bucketId === bucket.id) {
            this.draft.set(null);
          }
          for (const warning of result.warnings) {
            this.notification.warning(this.i18n.instant(warningKey(warning)), '');
          }
        }),
        switchMap((result) => this.loadMatrix().pipe(map(() => result))),
      ),
      'MPS.ERR_SAVE_CELL',
    ).pipe(finalize(() => this.savingCell.set(false)));
  }
}

/** Translation key of a governance warning code returned by the server. */
export function warningKey(code: string): string {
  return code === 'slushy_zone_capacity_check' ? 'MPS.WARN_SLUSHY' : 'MPS.WARN_OVERRIDE';
}
