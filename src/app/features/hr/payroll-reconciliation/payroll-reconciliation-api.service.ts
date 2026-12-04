import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import { toHttpParams } from '../../../core/http/laravel-http.utils';
import {
  AnomalyFilters,
  Envelope,
  ExportFile,
  ExportRequest,
  LockPayload,
  LockResult,
  Reconciliation,
  ReconciliationMeta,
} from './payroll-reconciliation.models';
import { defaultExportFilename, filenameFromDisposition } from './payroll-reconciliation.utils';

/** HTTP access to `/api/v1/hr/payroll-reconciliation/{year}/{month}`: read, lock and export. */
@Service()
export class PayrollReconciliationApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/hr/payroll-reconciliation`;

  reconciliation(
    year: number,
    month: number,
    filters: AnomalyFilters,
  ): Observable<Envelope<Reconciliation, ReconciliationMeta>> {
    return this.http.get<Envelope<Reconciliation, ReconciliationMeta>>(`${this.base}/${year}/${month}`, {
      params: toHttpParams({
        severity: filters.severity,
        code: filters.code,
        employee_id: filters.employeeId,
        page: filters.page,
        per_page: filters.perPage,
      }),
    });
  }

  lock(year: number, month: number, payload: LockPayload): Observable<Envelope<LockResult>> {
    return this.http.post<Envelope<LockResult>>(`${this.base}/${year}/${month}/lock`, payload);
  }

  /** The file is not the envelope: the name comes from `Content-Disposition`, the certification flag from `X-Swissdec-Certified`. */
  export(year: number, month: number, request: ExportRequest): Observable<ExportFile> {
    return this.http
      .get(`${this.base}/${year}/${month}/export`, {
        params: toHttpParams({ format: request.format, jurisdiction: request.jurisdiction }),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((res: HttpResponse<Blob>) => ({
          blob: res.body ?? new Blob([]),
          filename:
            filenameFromDisposition(res.headers.get('Content-Disposition')) ??
            defaultExportFilename(request.format, year, month),
          certified: res.headers.get('X-Swissdec-Certified') === 'true',
        })),
      );
  }
}
