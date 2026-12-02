import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { catchError, map, Observable, of, throwError } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import { HANDLED_ERROR_STATUSES } from '../interceptors/error.interceptor';
import { StockLotDto } from '../models/lot-traceability.models';
import {
  QuarantineLotPayload,
  ShelfLifeAllocation,
  ShelfLifeAllocationRequest,
  ShelfLifeConfirmOutcome,
  ShelfLifeConfirmPayload,
  ShelfLifeDashboard,
  ShelfLifeDashboardFilters,
  ShelfLifeList,
  ShelfLifeOverrideLog,
  ShelfLifeOverrideLogFilters,
  ShelfLifePickLine,
  ShelfLifePickList,
  ShelfLifeProblem,
  ShelfLifeRule,
  ShelfLifeRuleFilters,
  ShelfLifeRulePayload,
  ShelfLifeSweepResult,
} from '../models/shelf-life.models';

/** The confirmation screens render 409 (confirmation required) and 403 (override refused) themselves; 422 passes through already. */
const handledConfirmErrors = () => new HttpContext().set(HANDLED_ERROR_STATUSES, [403, 409]);

/** The manager-only writes answer 403 for everyone else: the screens show their own translated message. */
const handledForbidden = () => new HttpContext().set(HANDLED_ERROR_STATUSES, [403]);

function problemOf(error: HttpErrorResponse): ShelfLifeProblem | null {
  const body: unknown = error.error;
  return body !== null && typeof body === 'object' ? (body as ShelfLifeProblem) : null;
}

/**
 * Turns a refused pick confirmation into the outcome the screens act on. A 422 is a hard block only when the body
 * carries the shelf-life code; any other 422 is a plain validation failure with field errors.
 */
export function classifyConfirmError(error: HttpErrorResponse): ShelfLifeConfirmOutcome | null {
  const problem = problemOf(error);

  if (error.status === 403) {
    return { kind: 'not_authorized', problem };
  }
  if (error.status === 409 && problem?.code === 'shelf_life.confirmation_required') {
    return { kind: 'confirmation_required', problem };
  }
  if (error.status === 422 && problem?.code === 'shelf_life.hard_block') {
    return { kind: 'hard_block', problem };
  }
  if (error.status === 422) {
    const errors = (problem as { errors?: Record<string, string[]> } | null)?.errors ?? {};
    return { kind: 'invalid', errors };
  }
  return null;
}

/** Mod 054: shelf-life dashboard, customer rules, FEFO / FIFO allocation, pick confirmation and the override log. */
@Service()
export class ShelfLifeApiService {
  private readonly http = inject(HttpClient);
  private readonly inventory = `${environment.apiBaseUrl}/inventory`;
  private readonly sales = `${environment.apiBaseUrl}/sales`;
  private readonly picking = `${environment.apiBaseUrl}/warehouse/picking`;

  // --- Dashboard and lots ---

  getDashboard(filters: ShelfLifeDashboardFilters = {}): Observable<ShelfLifeDashboard> {
    return this.http.get<ShelfLifeDashboard>(`${this.inventory}/shelf-life/dashboard`, {
      params: toHttpParams(filters),
    });
  }

  /** Moves the stock of a lot to the warehouse quarantine location and releases the open reservations. */
  quarantineLot(id: string, reason: string): Observable<StockLotDto> {
    const payload: QuarantineLotPayload = { reason, compliance_status: 'quarantine', move_stock: true };
    return this.http.post<StockLotDto>(`${this.inventory}/lots/${id}/quarantine`, payload, {
      context: handledForbidden(),
    });
  }

  getLot(id: string): Observable<StockLotDto> {
    return this.http.get<StockLotDto>(`${this.inventory}/lots/${id}`);
  }

  /** Managers only. */
  runQuarantineCheck(asOfDate?: string): Observable<ShelfLifeSweepResult> {
    return this.http.post<ShelfLifeSweepResult>(
      `${this.inventory}/shelf-life/run-quarantine-check`,
      asOfDate ? { as_of_date: asOfDate } : {},
      { context: handledForbidden() },
    );
  }

  // --- Customer rules ---

  listRules(filters: ShelfLifeRuleFilters = {}): Observable<ShelfLifeList<ShelfLifeRule>> {
    return this.http.get<ShelfLifeList<ShelfLifeRule>>(`${this.sales}/shelf-life-rules`, {
      params: toHttpParams({ ...filters, is_active: booleanParam(filters.is_active) }),
    });
  }

  saveRule(payload: ShelfLifeRulePayload, id?: string): Observable<ShelfLifeRule> {
    return id
      ? this.http.put<ShelfLifeRule>(`${this.sales}/shelf-life-rules/${id}`, payload, {
          context: handledForbidden(),
        })
      : this.http.post<ShelfLifeRule>(`${this.sales}/shelf-life-rules`, payload, {
          context: handledForbidden(),
        });
  }

  deleteRule(id: string): Observable<void> {
    return this.http.delete<void>(`${this.sales}/shelf-life-rules/${id}`, {
      context: handledForbidden(),
    });
  }

  // --- Allocation and picking ---

  allocate(request: ShelfLifeAllocationRequest): Observable<ShelfLifeAllocation> {
    return this.http.post<ShelfLifeAllocation>(`${this.picking}/allocate-fefo`, request);
  }

  /** A pick list with its lines; the answer is bare or wrapped in `data` depending on the resource. */
  getPickList(id: string): Observable<ShelfLifePickList> {
    return this.http
      .get<ShelfLifePickList | { data: ShelfLifePickList }>(`${this.inventory}/pick-lists/${id}`)
      .pipe(map((body) => ('data' in body ? body.data : body)));
  }

  /**
   * Confirms a pick. A refusal that the operator can act on (hard block, confirmation required, override not authorized,
   * field errors) comes back as an outcome instead of an error, so the screen can show the override form.
   */
  confirmPick(
    pickListId: string,
    lineId: string,
    payload: ShelfLifeConfirmPayload,
  ): Observable<ShelfLifeConfirmOutcome> {
    return this.http
      .post<ShelfLifePickLine>(`${this.picking}/${pickListId}/lines/${lineId}/confirm`, payload, {
        context: handledConfirmErrors(),
      })
      .pipe(
        map((line): ShelfLifeConfirmOutcome => ({ kind: 'confirmed', line, withOverride: !!payload.override })),
        catchError((error: unknown) => {
          const outcome = error instanceof HttpErrorResponse ? classifyConfirmError(error) : null;
          return outcome ? of(outcome) : throwError(() => error);
        }),
      );
  }

  // --- Override audit log ---

  listOverrideLogs(
    filters: ShelfLifeOverrideLogFilters = {},
  ): Observable<ShelfLifeList<ShelfLifeOverrideLog>> {
    return this.http.get<ShelfLifeList<ShelfLifeOverrideLog>>(`${this.inventory}/shelf-life/override-logs`, {
      params: toHttpParams(filters),
    });
  }
}

function booleanParam(value: boolean | null | undefined): number | undefined {
  return value === null || value === undefined ? undefined : value ? 1 : 0;
}
