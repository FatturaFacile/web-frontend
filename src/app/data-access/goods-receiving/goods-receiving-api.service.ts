import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { handleErrorsLocally } from '@core/http/error-handling.context';
import { toHttpParams } from '@core/http/http-params.utils';
import {
  EffectiveTolerance,
  GoodsReceipt,
  GR_EMPTY_META,
  GrItemOption,
  GrLine,
  GrListQuery,
  GrLocationOption,
  GrLookupOption,
  GrPage,
  GrPageMeta,
  GrReceiptPayload,
  GrTrackingRow,
  PoLookupLine,
  PoLookupQuery,
  PoLookupResult,
  QcRule,
  QcRulePayload,
  QualityResolutionPayload,
  RaiseNcrPayload,
  ToleranceSetting,
  ToleranceSettingPayload,
  ToleranceSettingsData,
} from '@domain/goods-receiving/goods-receiving.models';
import { environment } from '@env';
import { map, Observable } from 'rxjs';

/** Standard API envelope. */
interface Envelope<T> {
  success?: boolean;
  message?: string;
  data: T;
  meta?: Partial<GrPageMeta>;
}

/** The business rules answer 403/404/409 with a stable code the screens translate themselves. */
const OWN_ERRORS = { context: handleErrorsLocally(403, 404, 409) };

/** Decimal strings are accepted as well as numbers: both end up as numbers. */
export function toNum(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

function toNumOrNull(value: unknown): number | null {
  return value === null || value === undefined || value === '' ? null : toNum(value);
}

function normalizeTracking(row: GrTrackingRow): GrTrackingRow {
  return { ...row, quantity: toNum(row.quantity) };
}

function normalizeLine(line: GrLine): GrLine {
  return {
    ...line,
    ordered_quantity: toNum(line.ordered_quantity),
    previously_received_quantity: toNum(line.previously_received_quantity),
    received_quantity: toNum(line.received_quantity),
    accepted_quantity: toNum(line.accepted_quantity),
    quarantined_quantity: toNum(line.quarantined_quantity),
    rejected_quantity: toNum(line.rejected_quantity),
    remaining_quantity: toNum(line.remaining_quantity),
    variance_pct: toNumOrNull(line.variance_pct),
    over_delivery_pct_applied: toNumOrNull(line.over_delivery_pct_applied),
    under_delivery_pct_applied: toNumOrNull(line.under_delivery_pct_applied),
    tracking_requirements: {
      lot_required: line.tracking_requirements?.lot_required ?? false,
      serial_required: line.tracking_requirements?.serial_required ?? false,
      expiry_required: line.tracking_requirements?.expiry_required ?? false,
    },
    tracking: (line.tracking ?? []).map(normalizeTracking),
  };
}

export function normalizeReceipt(receipt: GoodsReceipt): GoodsReceipt {
  return {
    ...receipt,
    lines_count: toNum(receipt.lines_count),
    package_count: toNumOrNull(receipt.package_count),
    tolerance_warnings: (receipt.tolerance_warnings ?? []).map((warning) => ({
      ...warning,
      variance_pct: toNum(warning.variance_pct),
      allowed_pct: toNum(warning.allowed_pct),
    })),
    lines: receipt.lines ? receipt.lines.map(normalizeLine) : undefined,
  };
}

function normalizeLookupLine(line: PoLookupLine): PoLookupLine {
  return {
    ...line,
    ordered_quantity: toNum(line.ordered_quantity),
    received_quantity: toNum(line.received_quantity),
    remaining_quantity: toNum(line.remaining_quantity),
    over_delivery_tolerance_pct: toNum(line.over_delivery_tolerance_pct),
    under_delivery_tolerance_pct: toNum(line.under_delivery_tolerance_pct),
    tracking_requirements: {
      lot_required: line.tracking_requirements?.lot_required ?? false,
      serial_required: line.tracking_requirements?.serial_required ?? false,
      expiry_required: line.tracking_requirements?.expiry_required ?? false,
    },
  };
}

function normalizeSetting<
  T extends Pick<ToleranceSetting, 'over_delivery_tolerance_pct' | 'under_delivery_tolerance_pct'>,
>(setting: T): T {
  return {
    ...setting,
    over_delivery_tolerance_pct: toNum(setting.over_delivery_tolerance_pct),
    under_delivery_tolerance_pct: toNum(setting.under_delivery_tolerance_pct),
  };
}

/** Typed HTTP gateway of the goods receipts, the incoming quality control and their settings (Mod 047). */
@Injectable({ providedIn: 'root' })
export class GoodsReceivingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/goods-receipts`;

  list(query: GrListQuery = {}): Observable<GrPage<GoodsReceipt>> {
    return this.http
      .get<Envelope<GoodsReceipt[]>>(this.base, { params: toHttpParams(query) })
      .pipe(
        map((body) => {
          const items = (body.data ?? []).map(normalizeReceipt);
          return {
            items,
            meta: {
              current_page: body.meta?.current_page ?? GR_EMPTY_META.current_page,
              per_page: body.meta?.per_page ?? GR_EMPTY_META.per_page,
              total: body.meta?.total ?? items.length,
              last_page: body.meta?.last_page ?? GR_EMPTY_META.last_page,
            },
          };
        }),
      );
  }

  get(id: string): Observable<GoodsReceipt> {
    return this.http
      .get<Envelope<GoodsReceipt>>(`${this.base}/${id}`, OWN_ERRORS)
      .pipe(map((body) => normalizeReceipt(body.data)));
  }

  create(payload: GrReceiptPayload): Observable<GoodsReceipt> {
    return this.http
      .post<Envelope<GoodsReceipt>>(this.base, payload)
      .pipe(map((body) => normalizeReceipt(body.data)));
  }

  update(id: string, payload: GrReceiptPayload): Observable<GoodsReceipt> {
    return this.http
      .put<Envelope<GoodsReceipt>>(`${this.base}/${id}`, payload, OWN_ERRORS)
      .pipe(map((body) => normalizeReceipt(body.data)));
  }

  remove(id: string): Observable<void> {
    return this.http.delete<unknown>(`${this.base}/${id}`, OWN_ERRORS).pipe(map(() => undefined));
  }

  /** Evaluates the tolerances and posts the stock; the resulting status says what happened. */
  post(id: string): Observable<GoodsReceipt> {
    return this.http
      .post<Envelope<GoodsReceipt>>(`${this.base}/${id}/post`, {}, OWN_ERRORS)
      .pipe(map((body) => normalizeReceipt(body.data)));
  }

  approveTolerance(id: string, notes: string): Observable<GoodsReceipt> {
    return this.http
      .post<Envelope<GoodsReceipt>>(`${this.base}/${id}/approve-tolerance`, { notes }, OWN_ERRORS)
      .pipe(map((body) => normalizeReceipt(body.data)));
  }

  rejectTolerance(id: string, notes: string): Observable<GoodsReceipt> {
    return this.http
      .post<Envelope<GoodsReceipt>>(`${this.base}/${id}/reject-tolerance`, { notes }, OWN_ERRORS)
      .pipe(map((body) => normalizeReceipt(body.data)));
  }

  cancel(id: string): Observable<GoodsReceipt> {
    return this.http
      .post<Envelope<GoodsReceipt>>(`${this.base}/${id}/cancel`, {}, OWN_ERRORS)
      .pipe(map((body) => normalizeReceipt(body.data)));
  }

  resolveQuality(
    id: string,
    lineId: string,
    payload: QualityResolutionPayload,
  ): Observable<GoodsReceipt> {
    return this.http
      .post<Envelope<GoodsReceipt>>(
        `${this.base}/${id}/lines/${lineId}/quality-resolution`,
        payload,
        OWN_ERRORS,
      )
      .pipe(map((body) => normalizeReceipt(body.data)));
  }

  /** Raises a supplier-defect Non-Conformity Report from a receipt line; the receipt comes back with the NCR on the line. */
  raiseNcr(id: string, lineId: string, payload: RaiseNcrPayload): Observable<GoodsReceipt> {
    return this.http
      .post<Envelope<GoodsReceipt>>(`${this.base}/${id}/lines/${lineId}/ncr`, payload, OWN_ERRORS)
      .pipe(map((body) => normalizeReceipt(body.data)));
  }

  /** The internal goods receipt voucher as a PDF (the authenticated client sends the credentials). */
  voucherPdf(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/${id}/voucher-pdf`, {
      responseType: 'blob',
      ...OWN_ERRORS,
    });
  }

  /** Open and partially received purchase orders matching a typed text or a scanned barcode (max 25). */
  poLookup(query: PoLookupQuery): Observable<PoLookupResult[]> {
    return this.http
      .get<Envelope<PoLookupResult[]>>(`${this.base}/po-lookup`, {
        params: toHttpParams(query),
        ...OWN_ERRORS,
      })
      .pipe(
        map((body) =>
          (body.data ?? []).map((order) => ({
            ...order,
            lines: (order.lines ?? []).map(normalizeLookupLine),
          })),
        ),
      );
  }

  /** The settings are the data; the company default in force comes in the meta block. */
  toleranceSettings(): Observable<ToleranceSettingsData> {
    return this.http
      .get<{ data: ToleranceSetting[]; meta?: { effective_tenant_default?: EffectiveTolerance | null } }>(
        `${this.base}/tolerance-settings`,
      )
      .pipe(
        map((body) => {
          const effective = body.meta?.effective_tenant_default;
          return {
            settings: (body.data ?? []).map(normalizeSetting),
            effective_tenant_default: effective ? normalizeSetting(effective) : null,
          };
        }),
      );
  }

  saveToleranceSetting(payload: ToleranceSettingPayload): Observable<ToleranceSetting> {
    return this.http
      .put<Envelope<ToleranceSetting>>(`${this.base}/tolerance-settings`, payload)
      .pipe(map((body) => normalizeSetting(body.data)));
  }

  deleteToleranceSetting(id: string): Observable<void> {
    return this.http
      .delete<unknown>(`${this.base}/tolerance-settings/${id}`)
      .pipe(map(() => undefined));
  }

  qcRules(): Observable<QcRule[]> {
    return this.http
      .get<Envelope<QcRule[]>>(`${this.base}/qc-rules`)
      .pipe(map((body) => body.data ?? []));
  }

  saveQcRule(payload: QcRulePayload): Observable<QcRule> {
    return this.http
      .put<Envelope<QcRule>>(`${this.base}/qc-rules`, payload)
      .pipe(map((body) => body.data));
  }

  deleteQcRule(id: string): Observable<void> {
    return this.http.delete<unknown>(`${this.base}/qc-rules/${id}`).pipe(map(() => undefined));
  }

  warehouses(): Observable<GrLookupOption[]> {
    return this.http
      .get<Envelope<GrLookupOption[]>>(`${this.base}/lookups/warehouses`)
      .pipe(map((body) => body.data ?? []));
  }

  locations(warehouseId: string): Observable<GrLocationOption[]> {
    return this.http
      .get<Envelope<GrLocationOption[]>>(`${this.base}/lookups/locations`, {
        params: toHttpParams({ warehouse_id: warehouseId }),
      })
      .pipe(map((body) => body.data ?? []));
  }

  suppliers(q = ''): Observable<GrLookupOption[]> {
    return this.http
      .get<Envelope<GrLookupOption[]>>(`${this.base}/lookups/suppliers`, {
        params: toHttpParams({ q }),
      })
      .pipe(map((body) => body.data ?? []));
  }

  items(q = ''): Observable<GrItemOption[]> {
    return this.http
      .get<Envelope<GrItemOption[]>>(`${this.base}/lookups/items`, { params: toHttpParams({ q }) })
      .pipe(map((body) => body.data ?? []));
  }
}
