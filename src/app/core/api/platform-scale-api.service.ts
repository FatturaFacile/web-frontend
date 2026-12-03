import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import type { ApiResponse } from '../models/api.models';
import type {
  BackgroundTask,
  BackgroundTaskList,
  BackgroundTaskListMeta,
  BackgroundTaskStatus,
  PlatformDataPage,
  PlatformDataQuery,
  PlatformDataSources,
  PlatformExportRequest,
  PlatformLimits,
  PlatformRow,
} from '../models/platform-scale.model';
import { toHttpParams } from '../http/laravel-http.utils';

interface TaskListEnvelope extends ApiResponse<BackgroundTask[]> {
  meta: BackgroundTaskListMeta;
}

interface DataPageEnvelope extends ApiResponse<PlatformRow[]> {
  meta: PlatformDataPage['meta'];
}

/** Background tasks (task center), server side datasets, exports and imports, and plan limits (Mod 264). */
@Service()
export class PlatformScaleApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/platform`;

  listTasks(
    params: { status?: BackgroundTaskStatus; cursor?: string | null; per_page?: number } = {},
  ): Observable<BackgroundTaskList> {
    return this.http
      .get<TaskListEnvelope>(`${this.base}/tasks`, { params: toHttpParams(params) })
      .pipe(map((res) => ({ items: res.data, meta: res.meta })));
  }

  getTask(id: string): Observable<BackgroundTask> {
    return this.http
      .get<ApiResponse<BackgroundTask>>(`${this.base}/tasks/${id}`)
      .pipe(map((res) => res.data));
  }

  cancelTask(id: string): Observable<BackgroundTask> {
    return this.http
      .post<ApiResponse<BackgroundTask>>(`${this.base}/tasks/${id}/cancel`, {})
      .pipe(map((res) => res.data));
  }

  startExport(request: PlatformExportRequest, idempotencyKey?: string): Observable<BackgroundTask> {
    return this.http
      .post<ApiResponse<BackgroundTask>>(`${this.base}/exports`, request, {
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
      })
      .pipe(map((res) => res.data));
  }

  startImport(target: 'contacts' | 'products', file: File): Observable<BackgroundTask> {
    const body = new FormData();
    body.set('target', target);
    body.set('file', file, file.name);

    return this.http
      .post<ApiResponse<BackgroundTask>>(`${this.base}/imports`, body)
      .pipe(map((res) => res.data));
  }

  getDataSources(): Observable<PlatformDataSources> {
    return this.http
      .get<ApiResponse<PlatformDataSources>>(`${this.base}/data-sources`)
      .pipe(map((res) => res.data));
  }

  getData(resource: string, query: PlatformDataQuery): Observable<PlatformDataPage> {
    const { total, ...rest } = query;
    // `total=false` skips the COUNT of a very large table; the default keeps the total of the page numbers.
    const params = toHttpParams(total === false ? { ...rest, total: 0 } : rest);

    return this.http
      .get<DataPageEnvelope>(`${this.base}/data/${encodeURIComponent(resource)}`, { params })
      .pipe(map((res) => ({ items: res.data, meta: res.meta })));
  }

  getLimits(): Observable<PlatformLimits> {
    return this.http
      .get<ApiResponse<PlatformLimits>>(`${this.base}/limits`)
      .pipe(map((res) => res.data));
  }

  /** Relative API path of the artifact of a task (downloaded by StreamDownloadService). */
  artifactPath(taskId: string): string {
    return `/platform/tasks/${taskId}/download`;
  }

  errorReportPath(taskId: string): string {
    return `/platform/tasks/${taskId}/errors`;
  }

  streamPath(resource: string): string {
    return `/platform/data/${encodeURIComponent(resource)}/stream`;
  }
}
